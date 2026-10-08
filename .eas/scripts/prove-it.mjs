#!/usr/bin/env node
// Every GitHub read and write for the prove-it workflow.
//
// The agent (Claude Code, following prompts/prove-it.md) never sees a GitHub
// token. It reads the pull request from files this script writes, and this
// script posts what it leaves behind. The only writes are two PR comments.
//
// Needs GH_TOKEN and GITHUB_REPO from the job's EAS environment.
//
//   node .eas/scripts/prove-it.mjs <command> [args...]
//
//   gate    <pr> <workflow-url> <comment|dispatch>
//                                 who asked, and may they? JSON {go, request, by}
//   context <pr> <dir>            write pr.json, files.json, pr.diff
//   comment <pr> <body-file>      post a comment, print its URL

import fs from 'node:fs';
import path from 'node:path';

const { GH_TOKEN, GITHUB_REPO } = process.env;
const COMMAND = '/prove-it';
// Comment authors who can spend simulator and build minutes. Anyone can
// comment on a public PR; only these get a run.
const TRUSTED = new Set(['OWNER', 'MEMBER', 'COLLABORATOR']);

function fail(message) {
  console.error(message);
  process.exit(1);
}

async function gh(route, { method = 'GET', body, accept } = {}) {
  if (!GH_TOKEN || !GITHUB_REPO) fail('GH_TOKEN and GITHUB_REPO must be set.');
  const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}${route}`, {
    method,
    headers: {
      authorization: `Bearer ${GH_TOKEN}`,
      accept: accept ?? 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${method} ${route}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return accept ? res.text() : res.json();
}

async function all(route) {
  const items = [];
  for (let page = 1; ; page++) {
    const batch = await gh(`${route}${route.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
    items.push(...batch);
    if (batch.length < 100) return items;
  }
}

const commands = {
  // The trigger only says *a* comment starting with /prove-it was created. The
  // newest such comment is the one that fired this run; its author decides
  // whether it proceeds, and anything after the command is extra direction.
  async gate(pr, workflowUrl, mode) {
    if (!/^\d+$/.test(pr ?? '')) return print({ go: false, reason: `not a PR number: ${pr}` });
    const ack = () => gh(`/issues/${pr}/comments`, {
      method: 'POST',
      body: { body: `Prove it running: ${workflowUrl}` },
    });
    // A manual run was started by someone who can run this project's
    // workflows; there is no comment to check.
    if (mode === 'dispatch') {
      const request = process.env.REQUEST === 'none' ? '' : (process.env.REQUEST ?? '');
      await ack();
      return print({ go: true, by: 'a manual run', request });
    }
    const comments = await all(`/issues/${pr}/comments`);
    const asked = comments.filter((c) => c.body.trimStart().startsWith(COMMAND)).at(-1);
    if (!asked) return print({ go: false, reason: 'no /prove-it comment found' });
    const by = asked.user.login;
    if (!TRUSTED.has(asked.author_association)) {
      return print({ go: false, by, reason: `${by} is ${asked.author_association}, not a collaborator` });
    }
    const request = asked.body.trimStart().slice(COMMAND.length).trim();
    await ack();
    print({ go: true, by: `@${by}`, request });
  },

  async context(pr, dir) {
    fs.mkdirSync(dir, { recursive: true });
    const p = await gh(`/pulls/${pr}`);
    const write = (name, data) => fs.writeFileSync(path.join(dir, name), data);
    write('pr.json', JSON.stringify({
      number: p.number,
      title: p.title,
      body: p.body ?? '',
      author: p.user.login,
      draft: p.draft,
      base: p.base.ref,
      head: p.head.ref,
      head_sha: p.head.sha,
      commits: p.commits,
      changed_files: p.changed_files,
      additions: p.additions,
      deletions: p.deletions,
      url: p.html_url,
    }, null, 2));
    const files = await all(`/pulls/${pr}/files`);
    write('files.json', JSON.stringify(
      files.map(({ filename, status, additions, deletions, patch }) => ({ filename, status, additions, deletions, patch })),
      null, 2,
    ));
    // The whole diff is a convenience. GitHub refuses it for very large PRs,
    // and files.json carries every patch anyway.
    try {
      write('pr.diff', await gh(`/pulls/${pr}`, { accept: 'application/vnd.github.diff' }));
    } catch {
      write('pr.diff', '');
    }
    console.log(`PR #${p.number}: ${files.length} files, +${p.additions} -${p.deletions}`);
  },

  async comment(pr, file) {
    const body = fs.readFileSync(file, 'utf8');
    const c = await gh(`/issues/${pr}/comments`, { method: 'POST', body: { body } });
    console.log(c.html_url);
  },
};

function print(value) {
  console.log(JSON.stringify(value));
}

const [name, ...args] = process.argv.slice(2);
if (!commands[name]) fail(`Unknown command: ${name ?? '(none)'}`);
await commands[name](...args).catch((error) => fail(error.message));
