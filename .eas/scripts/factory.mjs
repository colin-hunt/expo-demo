#!/usr/bin/env node
// The factory's hands: every GitHub write that issue-to-pr.yml makes. Claude Code
// never runs this and never holds the token.
//
//   resolve <issue>                        number or node id -> number, in this repo
//   take <issue> <run-url> <dir>           ready -> working, one run comment, <dir>/issue.json;
//                                          prints {proceed, kind, number, commentId, reason}
//   context <issue> <dir>                  the issue and its thread as <dir>/issue.json
//   finish <issue> <dir> <status> [pr-url] status: done | question | tooling.
//                                          Drops working, adds needs-you unless done,
//                                          edits the run comment.
//   rescue <issue> <run-url>               a dead run: working -> needs-you, one comment
//   open-pr <branch> <base> <title> <body> prints the PR url
//   scope-guard <kind>                     numstat on stdin -> why it is out of scope
//   repo                                   {default_branch, private}
//   proof-branch <issue> <sha> <run-url>   this run's own proof branch name
//   field <json-file> <key>                one top-level value
//
// The agent session's side, which needs no GitHub:
//   prompt <dir>                           the agent's prompt from prompts/work.md and <dir>/issue.json
//   pack <dir> <base-sha>                  in the sandbox: <dir>'s outputs and the change as JSON
//   unpack <json-file> <dir>               after the agent: that JSON, checked, as files in <dir>
//   own-session <issue>                    session JSON on stdin: fails unless this issue's run tagged it
//   proof <dir> <issue> [before] [after]   session JSON on stdin -> session.txt, proof/*.png;
//                                          fails unless both decisive screenshots are there
//
// Env: GH_TOKEN (issues, pull requests, contents: read and write),
// GITHUB_REPO owner/name.
//
// The labels and the rules are LLP 0002. The label names live here and
// nowhere else in code.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

// @ref LLP 0002#the-labels — three labels carry all workflow state
export const LABELS = { ready: 'ready', working: 'working', needsYou: 'needs-you' };

// Size limits on the agent's diff, enforced on the real diff in publish.sh.
// @ref LLP 0002#rules — over the limit the agent asks, it does not open a PR
export const LIMITS = { Bug: { files: 5, lines: 150 }, Feature: { files: 15, lines: 600 } };

// An agent job's prompt is at most 32,768 characters; issue-to-pr.yml adds
// the build lines after this script's part.
const PROMPT_LIMIT = 32_768;
const PROMPT_TAIL = 300;
const MAX_SHOTS = 60;

const { GH_TOKEN, GITHUB_REPO } = process.env;

function fail(message) {
  console.error(message);
  process.exit(1);
}

// --- GitHub ----------------------------------------------------------------

async function api(path, init = {}) {
  if (!GH_TOKEN) fail('GH_TOKEN is not set in this job\'s EAS environment.');
  if (!/^[\w.-]+\/[\w.-]+$/.test(GITHUB_REPO ?? '')) fail('GITHUB_REPO is not set to <owner>/<name>.');
  const url = path.startsWith('https://') ? path : `https://api.github.com/repos/${GITHUB_REPO}${path}`;
  return fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${GH_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
      ...init.headers,
    },
  });
}

async function json(path, init) {
  const res = await api(path, init);
  if (!res.ok) fail(`GitHub ${init?.method ?? 'GET'} ${path} returned ${res.status}: ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}

async function gql(query, variables) {
  const data = await json('https://api.github.com/graphql', { method: 'POST', body: JSON.stringify({ query, variables }) });
  if (data.errors?.length) fail(`GitHub GraphQL: ${data.errors.map((e) => e.message).join('; ')}`);
  return data.data;
}

async function paginate(path) {
  const all = [];
  for (let page = 1; ; page++) {
    const sep = path.includes('?') ? '&' : '?';
    const batch = await json(`${path}${sep}per_page=100&page=${page}`);
    all.push(...batch);
    if (batch.length < 100) return all;
  }
}

function issueNumber(value) {
  if (!/^[1-9][0-9]*$/.test(String(value ?? ''))) fail(`Not an issue number: "${value}"`);
  return Number(value);
}

/** The number behind a node id, checked to be an issue in this repository. */
async function resolveIssue(value) {
  if (!/^I_/.test(String(value))) return issueNumber(value);
  const { node } = await gql('query($id: ID!) { node(id: $id) { ... on Issue { number repository { nameWithOwner } } } }', { id: value });
  if (!node?.number) fail(`${value} is not an issue.`);
  if (node.repository?.nameWithOwner !== GITHUB_REPO) fail(`${value} is #${node.number} in ${node.repository?.nameWithOwner}, not ${GITHUB_REPO}.`);
  return node.number;
}

// --- Labels ------------------------------------------------------------------

async function addLabel(number, name) {
  await json(`/issues/${number}/labels`, { method: 'POST', body: JSON.stringify({ labels: [name] }) });
}

/** Removing a label the issue does not have is not an error. */
async function removeLabel(number, name) {
  const res = await api(`/issues/${number}/labels/${encodeURIComponent(name)}`, { method: 'DELETE' });
  if (!res.ok && res.status !== 404) fail(`GitHub DELETE label "${name}" returned ${res.status}: ${await res.text()}`);
}

const names = (data) => data.labels.map((l) => l.name);

// --- The one comment per run -----------------------------------------------

function header(word, runUrl, prUrl) {
  return `**${word}** · [run](${runUrl})${prUrl ? ` · [PR](${prUrl})` : ''}`;
}

async function editComment(dir, body) {
  const id = fs.readFileSync(`${dir}/comment-id.txt`, 'utf8').trim();
  await json(`/issues/comments/${id}`, { method: 'PATCH', body: JSON.stringify({ body }) });
}

const retry = `Add the \`${LABELS.ready}\` label to try again.`;

// --- Commands --------------------------------------------------------------

const out = (o) => process.stdout.write(JSON.stringify(o) + '\n');

// Only a session this issue's run tagged may be stopped or taken as proof.
function checkOwnSession(session, number) {
  const tags = session?.tags ?? [];
  if (!tags.includes('factory') || !tags.includes(`issue-${number}`)) fail(`Session ${session?.id} is not tagged factory and issue-${number}.`);
}

async function readSession() {
  let input = '';
  for await (const chunk of process.stdin) input += chunk;
  try {
    return JSON.parse(input);
  } catch {
    fail('The simulator session on stdin is not JSON.');
  }
}

const CUT = '\n\n[Cut here: the thread is longer than the prompt allows.]';
const BODY_FLOOR = 4000;

/**
 * The issue as JSON in at most `room` characters. The newest comment is the
 * owner's answer to the last run's question, so it goes last: first the body
 * shrinks to BODY_FLOOR, then the oldest comments go, then the body, then the
 * newest comment's own text.
 */
function fitIssue(issue, room) {
  const fit = { ...issue, body: issue.body ?? '', comments: [...(issue.comments ?? [])] };
  const size = () => JSON.stringify(fit, null, 2).length;
  /**
   * Cuts the text `get` reads to its longest prefix, not below `floor`, with
   * which the issue fits; false if it cannot shrink. Searches on the
   * serialized size: JSON escaping makes some text far longer than its length.
   */
  const shorten = (get, set, floor = 0) => {
    const text = get();
    const kept = text.endsWith(CUT) ? text.slice(0, -CUT.length) : text;
    const cutAt = (n) => `${kept.slice(0, n)}${CUT}`;
    let lo = Math.min(floor, kept.length);
    let hi = Math.min(kept.length, text.length - CUT.length) - 1;
    if (hi < lo) return false;
    set(cutAt(lo));
    if (size() > room) return true;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      set(cutAt(mid));
      if (size() <= room) lo = mid;
      else hi = mid - 1;
    }
    set(cutAt(lo));
    return true;
  };
  const shortenBody = (floor) => shorten(() => fit.body, (body) => (fit.body = body), floor);
  const dropOldest = () => fit.comments.length > 1 && (fit.comments.shift(), (fit.omitted_comments = (fit.omitted_comments ?? 0) + 1));
  const shortenNewest = () => {
    const i = fit.comments.length - 1;
    return i >= 0 && shorten(() => fit.comments[i].body ?? '', (body) => (fit.comments[i] = { ...fit.comments[i], body }));
  };
  for (const step of [() => shortenBody(BODY_FLOOR), dropOldest, () => shortenBody(0), shortenNewest]) {
    while (size() > room && step());
  }
  if (size() > room) fail(`The issue does not fit in the prompt even cut down (${size()} > ${room}).`);
  return fit;
}

// Whatever the agent reads can steer the code this run pushes and opens as a
// PR, so it reads only text the repository owner wrote. Anyone can comment on
// a public issue.
// @ref LLP 0002#owner-only — the agent reads only the owner's words
const byOwner = (item) => item?.author_association === 'OWNER';
// TestFlight issues are filed with the owner's token but hold a tester's text.
// @ref LLP 0002#owner-only — tester text never reaches the agent
const fromTestFlight = (data) =>
  names(data).some((n) => n.startsWith('testflight-')) || /Filed automatically by the `testflight-/.test(data.body ?? '');

async function writeContext(number, data, dir) {
  if (fromTestFlight(data)) fail(`#${number} was filed from TestFlight; open an issue in your own words instead.`);
  fs.mkdirSync(dir, { recursive: true });
  const all = await paginate(`/issues/${number}/comments`);
  const comments = all.filter(byOwner);
  if (comments.length < all.length) {
    console.error(`#${number}: left out ${all.length - comments.length} comment(s) not written by the owner.`);
  }
  fs.writeFileSync(
    `${dir}/issue.json`,
    JSON.stringify(
      {
        repo: GITHUB_REPO,
        number,
        title: data.title,
        author: data.user?.login,
        labels: names(data),
        body: data.body ?? '',
        comments: comments.map((c) => ({ author: c.user?.login, created_at: c.created_at, body: c.body ?? '' })),
      },
      null,
      2
    ) + '\n'
  );
}

const commands = {
  async resolve(value) {
    process.stdout.write(String(await resolveIssue(value)));
  },

  /** The issue and its thread as <dir>/issue.json. Reads only. */
  async context(issueArg, dir) {
    const number = await resolveIssue(issueArg);
    await writeContext(number, await json(`/issues/${number}`), dir);
  },

  async take(issueArg, runUrl, dir) {
    const number = await resolveIssue(issueArg);
    fs.mkdirSync(dir, { recursive: true });
    const data = await json(`/issues/${number}`);
    if (data.pull_request) fail(`#${number} is a pull request.`);

    // The command label is consumed whether or not this run proceeds, so
    // adding it again later starts a fresh run.
    await removeLabel(number, LABELS.ready);
    if (data.state !== 'open') return out({ proceed: false, number, reason: `#${number} is ${data.state}` });
    // @ref LLP 0002#owner-only — a stranger's issue never reaches the agent
    if (!byOwner(data)) return out({ proceed: false, number, reason: `#${number} was opened by ${data.user?.login}, not the owner` });
    if (fromTestFlight(data)) return out({ proceed: false, number, reason: `#${number} was filed from TestFlight and holds a tester's text; open an issue in your own words` });
    // @ref LLP 0002#rules — one run per issue
    if (names(data).includes(LABELS.working)) return out({ proceed: false, number, reason: `#${number} is already ${LABELS.working}` });

    await writeContext(number, data, dir);
    const labels = names(data);
    const kind = labels.includes('bug') ? 'Bug' : labels.includes('enhancement') ? 'Feature' : 'Unknown';

    await removeLabel(number, LABELS.needsYou);
    await addLabel(number, LABELS.working);

    const comment = await json(`/issues/${number}/comments`, {
      method: 'POST',
      body: JSON.stringify({ body: `${header('Working', runUrl)}\n\nStarted ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC. This comment is updated when the run ends.` }),
    });
    fs.writeFileSync(`${dir}/comment-id.txt`, `${comment.id}\n`);
    fs.writeFileSync(`${dir}/run-url.txt`, `${runUrl}\n`);
    out({ proceed: true, number, kind, commentId: comment.id });
  },

  async finish(issueArg, dir, status, prUrl) {
    const number = await resolveIssue(issueArg);
    const runUrl = fs.readFileSync(`${dir}/run-url.txt`, 'utf8').trim();
    const text = fs.existsSync(`${dir}/comment.md`) ? fs.readFileSync(`${dir}/comment.md`, 'utf8').trim() : '';

    await removeLabel(number, LABELS.working);
    let word, body;
    if (status === 'done') {
      word = 'Review';
      body = text || 'A pull request with the proof is open.';
    } else if (status === 'question') {
      await addLabel(number, LABELS.needsYou);
      word = 'Needs you';
      body = text || `The agent stopped and left no question. Read the run log. ${retry}`;
    } else {
      await addLabel(number, LABELS.needsYou);
      word = 'Needs you';
      body = `The run failed before it could work on the issue. The run log says why. ${retry}`;
    }
    await editComment(dir, `${header(word, runUrl, prUrl && prUrl !== 'none' ? prUrl : null)}\n\n${body}\n`);
    out({ number, status, word });
  },

  async rescue(issueArg, runUrl) {
    const number = await resolveIssue(issueArg);
    const data = await json(`/issues/${number}`);
    if (!names(data).includes(LABELS.working)) return out({ number, rescued: false });
    await removeLabel(number, LABELS.working);
    await addLabel(number, LABELS.needsYou);
    await json(`/issues/${number}/comments`, {
      method: 'POST',
      body: JSON.stringify({ body: `${header('Needs you', runUrl)}\n\nThe run ended without a result. The run log says why. ${retry}\n` }),
    });
    out({ number, rescued: true });
  },

  async 'open-pr'(branch, base, titleFile, bodyFile) {
    const pr = await json('/pulls', {
      method: 'POST',
      body: JSON.stringify({ head: branch, base, title: fs.readFileSync(titleFile, 'utf8').trim(), body: fs.readFileSync(bodyFile, 'utf8') }),
    });
    process.stdout.write(pr.html_url);
  },

  async repo() {
    const data = await json('');
    process.stdout.write(JSON.stringify({ default_branch: data.default_branch, private: data.private }) + '\n');
  },

  async 'scope-guard'(kind) {
    const limit = LIMITS[kind] ?? LIMITS.Bug;
    let input = '';
    for await (const chunk of process.stdin) input += chunk;
    const rows = input.trim().split('\n').filter(Boolean).map((line) => {
      const [add, del, file] = line.split('\t');
      return { add: Number(add) || 0, del: Number(del) || 0, file };
    });
    const isTest = (f) => /(^|\/)__tests__\/|\.(test|spec)\.[jt]sx?$|^\.maestro\//.test(f);
    const isLock = (f) => /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?)$/.test(f);
    // Native and build config, CI and secrets. Dependencies are allowed:
    // package.json counts, the lockfile does not. @ref LLP 0002#rules
    const forbidden = (f) =>
      /^(app\.json|app\.config\.[jt]s|eas\.json|metro\.config\.js|\.github\/|\.eas\/|ios\/|android\/|plugins\/|\.env)/.test(f);

    const problems = [];
    if (!rows.length) problems.push('the agent reported a change but the tree has no changes');
    const bad = rows.filter((r) => forbidden(r.file)).map((r) => r.file);
    if (bad.length) problems.push(`it touches ${bad.join(', ')}`);
    const code = rows.filter((r) => !isTest(r.file) && !isLock(r.file));
    if (code.length > limit.files) problems.push(`it changes ${code.length} files (limit ${limit.files} for a ${kind})`);
    const lines = code.reduce((n, r) => n + r.add + r.del, 0);
    if (lines > limit.lines) problems.push(`it changes ${lines} lines (limit ${limit.lines} for a ${kind})`);
    if (problems.length) process.stdout.write(problems.join('; '));
  },

  /** The agent session's prompt: prompts/work.md, this run's facts, the issue. */
  prompt(dir) {
    const env = (name) => process.env[name] || fail(`${name} must be set.`);
    // The number take resolved, not the workflow input, which may be a node id.
    const issue = JSON.parse(fs.readFileSync(`${dir}/issue.json`, 'utf8'));
    const facts = [
      `- \`ISSUE\`: \`${issueNumber(issue.number)}\``,
      `- \`KIND\`: \`${env('KIND')}\` (from the labels; \`Unknown\` means decide)`,
      `- \`BASE_SHA\`: \`${env('BASE_SHA')}\``,
      `- \`MAX_MINUTES\`: \`${env('MAX_MINUTES')}\``,
      `- \`WORKFLOW_URL\`: ${env('WORKFLOW_URL')}`,
    ].join('\n');
    const head = `${fs.readFileSync('prompts/work.md', 'utf8').trim()}\n\n## This run\n\n${facts}\n\n## The issue\n\n`;
    const room = PROMPT_LIMIT - PROMPT_TAIL - head.length - 200;
    process.stdout.write(`${head}\`\`\`json\n${JSON.stringify(fitIssue(issue, room), null, 2)}\n\`\`\`\n`);
  },

  /** In the agent's sandbox: its outputs in <dir> and the change since <base>, as one JSON file. */
  pack(dir, base) {
    const read = (name) => (fs.existsSync(`${dir}/${name}`) ? fs.readFileSync(`${dir}/${name}`, 'utf8') : '');
    const result = read('result.json') ? JSON.parse(read('result.json')) : {};
    execFileSync('git', ['add', '-A']);
    const patch = execFileSync('git', ['-c', 'core.warnAmbiguousRefs=false', 'diff', '--cached', '--binary', base], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
    out({ ...result, comment: read('comment.md'), pr_title: read('pr-title.txt'), commit_msg: read('commit-msg.txt'), pr_body: read('pr-body.md'), patch });
  },

  /** After the agent: its untrusted factory-out.json as the fixed files publish.sh reads. */
  unpack(file, dir) {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    const text = (key, max) => {
      const value = data[key] ?? '';
      if (typeof value !== 'string' || value.length > max) fail(`factory-out.json: ${key} must be a string of at most ${max} characters.`);
      return value;
    };
    const shot = (key) => (Number.isInteger(data[key]) && data[key] > 0 && data[key] <= MAX_SHOTS ? data[key] : null);
    const status = ['done', 'question', 'tooling'].includes(data.status) ? data.status : 'tooling';
    const kind = ['Bug', 'Feature'].includes(data.kind) ? data.kind : '';
    const sessionId = /^[0-9a-f-]{36}$/.test(data.session_id ?? '') ? data.session_id : '';
    const result = { status, kind, headline: text('headline', 300).split('\n')[0], session_id: sessionId, before_shot: shot('before_shot'), after_shot: shot('after_shot') };
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(`${dir}/result.json`, JSON.stringify(result, null, 2) + '\n');
    const files = { 'comment.md': ['comment', 4000], 'pr-title.txt': ['pr_title', 200], 'commit-msg.txt': ['commit_msg', 4000], 'pr-body.md': ['pr_body', 20000], 'change.patch': ['patch', 50_000_000] };
    for (const [name, [key, max]] of Object.entries(files)) {
      const value = text(key, max);
      if (value) fs.writeFileSync(`${dir}/${name}`, value);
    }
    if (fs.existsSync(`${dir}/pr-title.txt`)) fs.writeFileSync(`${dir}/pr-title.txt`, `${fs.readFileSync(`${dir}/pr-title.txt`, 'utf8').split('\n')[0].trim()}\n`);
    out(result);
  },

  /** `eas simulator:get --json` on stdin; fails unless this issue's run tagged the session. */
  async 'own-session'(issueArg) {
    checkOwnSession(await readSession(), issueNumber(issueArg));
  },

  /**
   * The agent's simulator session, as `eas simulator:get --json` on stdin. Only
   * a session this issue's run tagged counts. Writes <dir>/session.txt and the
   * session's screenshots to <dir>/proof, the two decisive ones by the numbers
   * the agent gave. Fails unless both decisive screenshots are there.
   */
  async proof(dir, issueArg, before, after) {
    const number = issueNumber(issueArg);
    const session = await readSession();
    checkOwnSession(session, number);
    fs.writeFileSync(`${dir}/session.txt`, `${session.id}\n${session.deviceRunSessionUrl ?? ''}\n`);
    const valid = (n) => /^[1-9][0-9]*$/.test(n ?? '');
    if (valid(before) && before === after) fail(`No before and after: the agent named screenshot ${before} for both.`);
    // Numbered as the agent counted them: every screenshot, in the order taken.
    const shots = (session.artifacts ?? [])
      .filter((a) => a.filename === 'screenshot.png')
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .slice(0, MAX_SHOTS);
    fs.rmSync(`${dir}/proof`, { recursive: true, force: true });
    fs.mkdirSync(`${dir}/proof`, { recursive: true });
    const file = (n) => `${dir}/proof/${String(n).padStart(2, '0')}.png`;
    for (const [i, shot] of shots.entries()) {
      if (!shot.downloadUrl) continue;
      const res = await fetch(shot.downloadUrl).catch((e) => fail(`Screenshot ${i + 1}: ${e.message}.`));
      if (!res.ok) fail(`Screenshot ${i + 1} returned ${res.status}.`);
      fs.writeFileSync(file(i + 1), Buffer.from(await res.arrayBuffer()));
    }
    for (const [name, n] of [['before', before], ['after', after]]) {
      if (!valid(n) || Number(n) > shots.length) fail(`No decisive ${name} screenshot: the agent named ${n || 'none'}, the session has ${shots.length}.`);
      if (!fs.existsSync(file(n))) fail(`No decisive ${name} screenshot: screenshot ${n} has no download URL.`);
      fs.copyFileSync(file(n), `${dir}/proof/decisive-${name}.png`);
    }
    out({ session: session.id, screenshots: shots.length });
  },

  /**
   * The proof branch is a new root commit, so it must be this run's own: a
   * retry at the same base would otherwise be rejected as non-fast-forward.
   */
  'proof-branch'(issueArg, sha, runUrl) {
    const run = (runUrl ?? '').split('#')[0].split('/').at(-1).replace(/[^0-9a-f]/gi, '').slice(-12);
    if (!/^[0-9a-f]{7,40}$/.test(sha ?? '') || !run) fail('proof-branch needs the base SHA and this run\'s URL.');
    process.stdout.write(`factory-proof/issue-${issueNumber(issueArg)}-${sha.slice(0, 7)}-${run.toLowerCase()}`);
  },

  field(file, key) {
    const value = JSON.parse(fs.readFileSync(file, 'utf8'))[key];
    process.stdout.write(value == null ? '' : String(value));
  },
};

const [, , command, ...args] = process.argv;
if (!commands[command]) fail(`Unknown command "${command}". Commands: ${Object.keys(commands).join(', ')}`);
await commands[command](...args);
