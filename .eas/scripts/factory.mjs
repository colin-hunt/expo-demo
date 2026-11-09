#!/usr/bin/env node
// The factory's hands: every GitHub and project-board write that work.yml
// makes. Claude Code never runs this and never holds the token.
//
//   resolve <issue>                        number or node id -> number, in this repo
//   take <issue> <run-url> <dir>           drops the "ready" label, card -> Working, one run
//                                          comment, <dir>/issue.json;
//                                          prints {proceed, kind, number, commentId, itemId, reason}
//   context <issue> <dir>                  the issue and its thread as <dir>/issue.json
//   finish <issue> <dir> <status> [pr-url] status: done | question | tooling.
//                                          Edits the run comment, moves the card.
//   rescue <issue> <run-url>               a dead run: card -> Needs you if still Working
//   open-pr <branch> <base> <title> <body> prints the PR url
//   scope-guard <kind>                     numstat on stdin -> why it is out of scope
//   repo                                   {default_branch, private}
//   field <json-file> <key>                one top-level value
//
// Env: GH_TOKEN (issues, pull requests, contents, and projects: read and
// write), GITHUB_REPO owner/name, FACTORY_PROJECT_NODE_ID.
//
// The label, the board and its rules are LLP 0002. The label, column, field
// and option names live here and nowhere else in code; a rename fails loudly.

import fs from 'node:fs';

// @ref LLP 0002#the-label — the one label that carries workflow state
export const READY_LABEL = 'ready';

// @ref LLP 0002#the-board — column, field and option names are the contract
export const BOARD = {
  status: { field: 'Status', working: 'Working', needsYou: 'Needs you', review: 'Review' },
  waitingOn: { field: 'Waiting on', you: 'You', agent: 'Agent' },
  kind: { field: 'Kind', bug: 'Bug', feature: 'Feature' },
  run: { field: 'Run' },
};

// Size limits on the agent's diff, enforced on the real diff in publish.sh.
// @ref LLP 0002#rules — over the limit the agent asks, it does not open a PR
export const LIMITS = { Bug: { files: 5, lines: 150 }, Feature: { files: 15, lines: 600 } };

const { GH_TOKEN, GITHUB_REPO, FACTORY_PROJECT_NODE_ID } = process.env;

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

// --- The board --------------------------------------------------------------

let fieldsCache;
async function fields() {
  if (!FACTORY_PROJECT_NODE_ID) fail('FACTORY_PROJECT_NODE_ID is not set in this job\'s EAS environment.');
  if (fieldsCache) return fieldsCache;
  const { node } = await gql(
    `query($id: ID!) { node(id: $id) { ... on ProjectV2 { fields(first: 40) { nodes {
      ... on ProjectV2FieldCommon { id name dataType }
      ... on ProjectV2SingleSelectField { options { id name } } } } } } }`,
    { id: FACTORY_PROJECT_NODE_ID }
  );
  if (!node?.fields) fail(`${FACTORY_PROJECT_NODE_ID} is not a project this token can read.`);
  fieldsCache = new Map(node.fields.nodes.map((f) => [f.name, f]));
  return fieldsCache;
}

/** The issue's card on the board, added if it has none. */
async function card(issueNodeId) {
  const { node } = await gql(
    `query($id: ID!, $status: String!) { node(id: $id) { ... on Issue { projectItems(first: 20) { nodes {
      id project { id } fieldValueByName(name: $status) { ... on ProjectV2ItemFieldSingleSelectValue { name } } } } } } }`,
    { id: issueNodeId, status: BOARD.status.field }
  );
  const existing = node?.projectItems?.nodes?.find((i) => i.project.id === FACTORY_PROJECT_NODE_ID);
  if (existing) return { id: existing.id, status: existing.fieldValueByName?.name ?? null };
  const added = await gql(
    'mutation($project: ID!, $content: ID!) { addProjectV2ItemById(input: { projectId: $project, contentId: $content }) { item { id } } }',
    { project: FACTORY_PROJECT_NODE_ID, content: issueNodeId }
  );
  return { id: added.addProjectV2ItemById.item.id, status: null };
}

async function setField(itemId, fieldName, value) {
  const field = (await fields()).get(fieldName);
  if (!field) fail(`The board has no field "${fieldName}". See LLP 0002.`);
  let v;
  if (field.options) {
    const option = field.options.find((o) => o.name === value);
    if (!option) fail(`The board's "${fieldName}" field has no option "${value}". See LLP 0002.`);
    v = { singleSelectOptionId: option.id };
  } else {
    v = { text: String(value) };
  }
  await gql(
    `mutation($project: ID!, $item: ID!, $field: ID!, $value: ProjectV2FieldValue!) {
      updateProjectV2ItemFieldValue(input: { projectId: $project, itemId: $item, fieldId: $field, value: $value }) { projectV2Item { id } } }`,
    { project: FACTORY_PROJECT_NODE_ID, item: itemId, field: field.id, value: v }
  );
}

async function move(itemId, status, waitingOn) {
  await setField(itemId, BOARD.status.field, status);
  await setField(itemId, BOARD.waitingOn.field, waitingOn);
}

// --- The one comment per run -----------------------------------------------

function header(word, runUrl, prUrl) {
  return `**${word}** · [run](${runUrl})${prUrl ? ` · [PR](${prUrl})` : ''}`;
}

async function editComment(dir, body) {
  const id = fs.readFileSync(`${dir}/comment-id.txt`, 'utf8').trim();
  await json(`/issues/comments/${id}`, { method: 'PATCH', body: JSON.stringify({ body }) });
}

// --- Commands --------------------------------------------------------------

const out = (o) => process.stdout.write(JSON.stringify(o) + '\n');

async function writeContext(number, data, dir) {
  fs.mkdirSync(dir, { recursive: true });
  const comments = await paginate(`/issues/${number}/comments`);
  fs.writeFileSync(
    `${dir}/issue.json`,
    JSON.stringify(
      {
        repo: GITHUB_REPO,
        number,
        title: data.title,
        author: data.user?.login,
        labels: data.labels.map((l) => l.name),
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
    if (data.state !== 'open') return out({ proceed: false, number, reason: `#${number} is ${data.state}` });

    // The label is consumed whether or not this run proceeds, so adding it
    // again later starts a fresh run.
    const dropped = await api(`/issues/${number}/labels/${READY_LABEL}`, { method: 'DELETE' });
    if (!dropped.ok && dropped.status !== 404) fail(`GitHub DELETE label returned ${dropped.status}: ${await dropped.text()}`);

    const item = await card(data.node_id);
    if (item.status === BOARD.status.working) return out({ proceed: false, number, reason: `#${number} is already in ${BOARD.status.working}` });

    await writeContext(number, data, dir);

    const labels = data.labels.map((l) => l.name);
    const kind = labels.includes('bug') ? BOARD.kind.bug : labels.includes('enhancement') ? BOARD.kind.feature : 'Unknown';

    await move(item.id, BOARD.status.working, BOARD.waitingOn.agent);
    await setField(item.id, BOARD.run.field, runUrl);
    if (kind !== 'Unknown') await setField(item.id, BOARD.kind.field, kind);

    const comment = await json(`/issues/${number}/comments`, {
      method: 'POST',
      body: JSON.stringify({ body: `${header(BOARD.status.working, runUrl)}\n\nStarted ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC. This comment is updated when the run ends.` }),
    });
    fs.writeFileSync(`${dir}/comment-id.txt`, `${comment.id}\n`);
    fs.writeFileSync(`${dir}/item-id.txt`, `${item.id}\n`);
    fs.writeFileSync(`${dir}/run-url.txt`, `${runUrl}\n`);
    out({ proceed: true, number, kind, commentId: comment.id, itemId: item.id });
  },

  async finish(issueArg, dir, status, prUrl) {
    const number = await resolveIssue(issueArg);
    const itemId = fs.readFileSync(`${dir}/item-id.txt`, 'utf8').trim();
    const runUrl = fs.readFileSync(`${dir}/run-url.txt`, 'utf8').trim();
    const text = fs.existsSync(`${dir}/comment.md`) ? fs.readFileSync(`${dir}/comment.md`, 'utf8').trim() : '';

    const kind = fs.existsSync(`${dir}/result.json`) ? JSON.parse(fs.readFileSync(`${dir}/result.json`, 'utf8')).kind : null;
    if (kind === BOARD.kind.bug || kind === BOARD.kind.feature) await setField(itemId, BOARD.kind.field, kind);

    let word, body;
    if (status === 'done') {
      await move(itemId, BOARD.status.review, BOARD.waitingOn.you);
      word = 'Review';
      body = text || 'A pull request with the proof is open.';
    } else if (status === 'question') {
      await move(itemId, BOARD.status.needsYou, BOARD.waitingOn.you);
      word = 'Needs you';
      body = text || 'The agent stopped and left no question. Read the run log.';
    } else {
      await move(itemId, BOARD.status.needsYou, BOARD.waitingOn.you);
      word = 'Needs you';
      body = `The run failed before it could work on the issue. The run log says why. Add the \`${READY_LABEL}\` label to try again.`;
    }
    await editComment(dir, `${header(word, runUrl, prUrl && prUrl !== 'none' ? prUrl : null)}\n\n${body}\n`);
    out({ number, status, word });
  },

  async rescue(issueArg, runUrl) {
    const number = await resolveIssue(issueArg);
    const data = await json(`/issues/${number}`);
    const item = await card(data.node_id);
    if (item.status !== BOARD.status.working) return out({ number, rescued: false });
    await move(item.id, BOARD.status.needsYou, BOARD.waitingOn.you);
    await json(`/issues/${number}/comments`, {
      method: 'POST',
      body: JSON.stringify({ body: `${header('Needs you', runUrl)}\n\nThe run ended without a result. The run log says why. Add the \`${READY_LABEL}\` label to try again.\n` }),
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
    // Dependencies, native and build config, CI and secrets.
    const forbidden = (f) =>
      /^(package\.json|app\.json|app\.config\.[jt]s|eas\.json|metro\.config\.js|\.github\/|\.eas\/|ios\/|android\/|plugins\/|\.env)/.test(f);

    const problems = [];
    if (!rows.length) problems.push('the agent reported a change but the tree has no changes');
    const bad = rows.filter((r) => forbidden(r.file) || isLock(r.file)).map((r) => r.file);
    if (bad.length) problems.push(`it touches ${bad.join(', ')}`);
    const code = rows.filter((r) => !isTest(r.file));
    if (code.length > limit.files) problems.push(`it changes ${code.length} files (limit ${limit.files} for a ${kind})`);
    const lines = code.reduce((n, r) => n + r.add + r.del, 0);
    if (lines > limit.lines) problems.push(`it changes ${lines} lines (limit ${limit.lines} for a ${kind})`);
    if (problems.length) process.stdout.write(problems.join('; '));
  },

  field(file, key) {
    const value = JSON.parse(fs.readFileSync(file, 'utf8'))[key];
    process.stdout.write(value == null ? '' : String(value));
  },
};

const [, , command, ...args] = process.argv;
if (!commands[command]) fail(`Unknown command "${command}". Commands: ${Object.keys(commands).join(', ')}`);
await commands[command](...args);
