#!/usr/bin/env node
// Every GitHub read and write for the prove-it workflow.
//
// The agent (Claude Code, following prompts/prove-it.md) never sees a GitHub
// token. It reads the pull request from files this script writes, and this
// script reads it. It writes nothing to GitHub: the workflow's github-comment
// jobs post as the Expo bot.
//
// Needs GH_TOKEN and GITHUB_REPO from the job's EAS environment.
//
//   node .eas/scripts/prove-it.mjs <command> [args...]
//
//   gate    <pr> <comment|dispatch> [command]
//                                 who asked, and may they? JSON {go, request, by}.
//                                 command defaults to /prove-it; /preview uses it too.
//                                 comment mode reads COMMENT_ID, the comment that fired the run.
//   context <pr> <dir>            write pr.json, files.json, pr.diff

import fs from 'node:fs';
import path from 'node:path';

const { GH_TOKEN, GITHUB_REPO } = process.env;
// Only the repository owner may start a run from a comment. Anyone can
// comment on a public PR, and these runs hold the production credentials.
// OWNER is the account that owns the repo, so a fork of this example works
// for its own owner, and a move to an organization fails closed.
// @ref LLP 0003#owner-only — the one person who may start these runs
const TRUSTED = new Set(['OWNER']);

function fail(message) {
  console.error(message);
  process.exit(1);
}

async function gh(route, { accept } = {}) {
  if (!GH_TOKEN || !GITHUB_REPO) fail('GH_TOKEN and GITHUB_REPO must be set.');
  const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}${route}`, {
    headers: {
      authorization: `Bearer ${GH_TOKEN}`,
      accept: accept ?? 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
    },
  });
  if (!res.ok) throw new Error(`GET ${route}: ${res.status} ${(await res.text()).slice(0, 300)}`);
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
  // Only the comment that fired this run counts: its author decides whether
  // it proceeds, and anything after the command is extra direction. An older
  // owner comment must not stand in for a stranger's deleted one.
  // @ref LLP 0003#owner-only — the triggering comment, read by its id
  async gate(pr, mode, command = '/prove-it') {
    if (!/^\d+$/.test(pr ?? '')) return print({ go: false, reason: `not a PR number: ${pr}` });
    // A manual run was started by someone who can run this project's
    // workflows; there is no comment to check.
    if (mode === 'dispatch') {
      const request = process.env.REQUEST === 'none' ? '' : (process.env.REQUEST ?? '');
      return print({ go: true, by: 'a manual run', request });
    }
    const id = process.env.COMMENT_ID ?? '';
    if (!/^\d+$/.test(id)) return print({ go: false, reason: `no triggering comment id: ${id || 'empty'}` });
    let asked;
    try {
      asked = await gh(`/issues/comments/${id}`);
    } catch (error) {
      return print({ go: false, reason: `comment ${id} not readable: ${error.message}` });
    }
    if (!asked.issue_url?.endsWith(`/issues/${pr}`)) return print({ go: false, reason: `comment ${id} is not on #${pr}` });
    if (!asked.body?.trimStart().startsWith(command)) return print({ go: false, reason: `comment ${id} does not start with ${command}` });
    const by = asked.user.login;
    if (!TRUSTED.has(asked.author_association)) {
      return print({ go: false, by, reason: `${by} is ${asked.author_association}, not the owner` });
    }
    const request = asked.body.trimStart().slice(command.length).trim();
    print({ go: true, by: `@${by}`, request });
  },

  async context(pr, dir) {
    fs.mkdirSync(dir, { recursive: true });
    const p = await gh(`/pulls/${pr}`);
    // A manual run takes any PR number. A fork's PR carries a stranger's
    // title, body and diff, which the agent would read next to the
    // production credentials.
    // @ref LLP 0003#owner-only — the agent reads only this repository's PRs
    if (p.head?.repo?.full_name !== GITHUB_REPO) {
      fail(`PR #${p.number} comes from ${p.head?.repo?.full_name ?? 'a deleted fork'}, not ${GITHUB_REPO}.`);
    }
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
};

function print(value) {
  console.log(JSON.stringify(value));
}

const [name, ...args] = process.argv.slice(2);
if (!commands[name]) fail(`Unknown command: ${name ?? '(none)'}`);
await commands[name](...args).catch((error) => fail(error.message));
