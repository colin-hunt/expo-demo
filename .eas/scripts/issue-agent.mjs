#!/usr/bin/env node
// Every GitHub read and write for the issue-repro and issue-fix workflows.
//
// The agents themselves (Claude Code, following prompts/issue-*.md) never see a
// GitHub token. They read the issue from files this script writes and write
// their report to files this script posts. That keeps the permitted writes —
// one comment, a claim label, an outcome label, and for issue-fix two branch
// pushes and one PR — in deterministic code, where a prompt-injected issue
// cannot widen them.
//
// Needs GH_TOKEN and GITHUB_REPO from the job's EAS environment. No
// dependencies: Node's own fetch, and regexes for the handoff block.
//
//   node .eas/scripts/issue-agent.mjs <command> [args...]
//
//   pick    <agent> [issue]             issue number to work on, or empty
//   claim   <agent> <issue> <sha>       take the claim and check idempotency
//   context <agent> <issue> <dir>       write issue.json (and handoff.yaml)
//   finish  <agent> <issue> <status> [comment-file]
//                                       post the comment, swap claim for outcome
//   rescue  <agent> <issue>             safety net: outcome label if still claimed
//   session-link <issue> <workflow-url> <session-url>
//                                       add the session to the "running" comment
//   repo                                default branch and visibility, as JSON
//   branch-exists <branch>              "true" or "false"
//   open-pr <branch> <base> <title-file> <body-file>
//   scope-guard                         numstat on stdin -> why it is out of scope
//   field   <json-file> <key>           print one top-level value

import fs from 'node:fs';

const AGENTS = {
  repro: {
    trigger: 'needs-repro',
    claim: 'repro-running',
    staleMinutes: 90,
    marker: 'agent-repro',
    // Comments written while these agents ran on Tuft carry the old names.
    legacyMarker: 'tuft-repro',
    outcomes: {
      reproduced: 'repro-confirmed',
      'candidate-found': 'repro-candidate',
      'nothing-found': 'repro-none',
      blocked: 'repro-inconclusive',
      'not-a-bug': 'needs-info',
      'no-candidate': 'needs-info',
      'not-an-expo-project': 'needs-info',
    },
    fallback: 'repro-inconclusive',
    clearOnClaim: [],
  },
  fix: {
    trigger: 'assign-agent',
    claim: 'fix-running',
    // Longer than repro's: this run carries a build, two replays, and a push.
    staleMinutes: 120,
    marker: 'agent-fix',
    legacyMarker: 'tuft-fix',
    outcomes: { fixed: 'agent-fixed' },
    fallback: 'agent-needs-human',
    // A re-assigned issue still wears the last run's outcome. Drop it on claim
    // so the issue never ends with two contradictory outcomes.
    clearOnClaim: ['agent-fixed', 'agent-needs-human'],
  },
};

const LABEL_COLORS = {
  'repro-running': 'FBCA04',
  'fix-running': 'FBCA04',
  'repro-confirmed': 'D93F0B',
  'repro-candidate': 'F9D0C4',
  'repro-none': 'C2E0C6',
  'repro-inconclusive': 'BFD4F2',
  'needs-info': 'D876E3',
  'agent-fixed': '0E8A16',
  'agent-needs-human': 'B60205',
};

const { GH_TOKEN, GITHUB_REPO } = process.env;

function fail(message) {
  console.error(message);
  process.exit(1);
}

function agentConfig(name) {
  const agent = AGENTS[name];
  if (!agent) fail(`Unknown agent "${name}". Expected repro or fix.`);
  return agent;
}

function issueNumber(value) {
  if (!/^[1-9][0-9]*$/.test(String(value ?? ''))) fail(`Not an issue number: "${value}"`);
  return Number(value);
}

/**
 * The issue number behind a GraphQL node id, checked to be an issue in this
 * repository. Fails for anything else, so a webhook cannot point the agent at
 * another repository's issue.
 */
async function issueFromNodeId(nodeId) {
  const res = await api('https://api.github.com/graphql', {
    method: 'POST',
    body: JSON.stringify({
      query: 'query($id: ID!) { node(id: $id) { ... on Issue { number repository { nameWithOwner } } } }',
      variables: { id: nodeId },
    }),
  });
  if (!res.ok) fail(`GitHub GraphQL returned ${res.status}: ${await res.text()}`);
  const node = (await res.json()).data?.node;
  if (!node?.number) fail(`${nodeId} is not an issue.`);
  if (node.repository?.nameWithOwner !== GITHUB_REPO) fail(`${nodeId} is #${node.number} in ${node.repository?.nameWithOwner}, not ${GITHUB_REPO}.`);
  return node.number;
}

async function api(path, init = {}) {
  if (!GH_TOKEN) fail('GH_TOKEN is not set in this job\'s EAS environment.');
  if (!/^[\w.-]+\/[\w.-]+$/.test(GITHUB_REPO ?? '')) fail('GITHUB_REPO is not set to <owner>/<name>.');
  const url = path.startsWith('https://') ? path : `https://api.github.com/repos/${GITHUB_REPO}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${GH_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
      ...init.headers,
    },
  });
  return res;
}

async function json(path, init) {
  const res = await api(path, init);
  if (!res.ok) fail(`GitHub ${init?.method ?? 'GET'} ${path} returned ${res.status}: ${await res.text()}`);
  return res.status === 204 ? null : res.json();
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

async function labelsOn(issue) {
  const data = await json(`/issues/${issue}`);
  return data.labels.map((l) => l.name);
}

/** Creating a label that already exists returns 422, which is fine. */
async function ensureLabel(name) {
  const res = await api('/labels', {
    method: 'POST',
    body: JSON.stringify({ name, color: LABEL_COLORS[name] ?? 'EDEDED' }),
  });
  if (!res.ok && res.status !== 422) {
    console.warn(`Could not create label ${name}: ${res.status}`);
  }
}

async function addLabels(issue, names) {
  if (!names.length) return;
  for (const name of names) await ensureLabel(name);
  await json(`/issues/${issue}/labels`, { method: 'POST', body: JSON.stringify({ labels: names }) });
}

async function removeLabel(issue, name) {
  const res = await api(`/issues/${issue}/labels/${encodeURIComponent(name)}`, { method: 'DELETE' });
  if (!res.ok && res.status !== 404) fail(`Removing ${name} from #${issue} returned ${res.status}`);
}

/** Minutes since `label` was last applied to the issue, or Infinity. */
async function minutesSinceLabeled(issue, label) {
  const events = await paginate(`/issues/${issue}/timeline`);
  const last = events.filter((e) => e.event === 'labeled' && e.label?.name === label).pop();
  if (!last) return Infinity;
  return (Date.now() - Date.parse(last.created_at)) / 60000;
}

async function comments(issue) {
  return paginate(`/issues/${issue}/comments`);
}

function markerFor(agent, issue, sha) {
  return `<!-- ${agent.marker}:${issue}:${sha} -->`;
}

function hasMarker(agent, bodies, issue, sha) {
  return bodies.some(
    (b) => b.includes(markerFor(agent, issue, sha)) || b.includes(`<!-- ${agent.legacyMarker}:${issue}:${sha} -->`)
  );
}

// --- The handoff block. ---
//
// issue-repro writes a fenced yaml block whose first key is `agent_repro: 1`
// (`tuft_repro: 1` before the move off Tuft). issue-fix takes the last one on
// the issue. A block a person wrote by hand is as valid as an agent's.

function findHandoff(bodies) {
  let found = null;
  for (const body of bodies) {
    for (const m of body.matchAll(/```ya?ml[ \t]*\r?\n([\s\S]*?)```/g)) {
      const block = m[1];
      if (/^(agent|tuft)_repro:[ \t]*1[ \t]*$/m.test(block)) found = block;
    }
  }
  return found;
}

function scalar(yaml, key) {
  const m = yaml.match(new RegExp(`^${key}:[ \\t]*(.*)$`, 'm'));
  return m ? m[1].trim().replace(/^(["'])(.*)\1$/, '$2') : '';
}

function parseHandoff(yaml) {
  const signature = (yaml.match(/^[ \t]+signature:[ \t]*(.+)$/m)?.[1] ?? '').trim().replace(/^(["'])(.*)\1$/, '$2');
  const replayBlock = yaml.match(/^replay:[ \t]*\r?\n((?:[ \t]+-.*(?:\r?\n|$))+)/m)?.[1] ?? '';
  return {
    status: scalar(yaml, 'status'),
    commit: scalar(yaml, 'commit'),
    platform: scalar(yaml, 'platform') || 'ios',
    confidence: scalar(yaml, 'confidence'),
    signature,
    replaySteps: replayBlock.split(/\r?\n/).filter((l) => /^\s+-/.test(l)).length,
  };
}

function validateHandoff(yaml) {
  if (!yaml) return 'There is no `agent_repro: 1` handoff block on this issue.';
  const h = parseHandoff(yaml);
  if (!['reproduced', 'candidate-found'].includes(h.status)) {
    return `The handoff block's status is \`${h.status || 'missing'}\`; a fix run needs \`reproduced\` or \`candidate-found\`.`;
  }
  if (!/^[0-9a-f]{40}$/.test(h.commit)) return 'The handoff block has no full 40-character `commit`.';
  if (!h.replaySteps) return 'The handoff block\'s `replay` list is missing or empty.';
  if (!h.signature) return 'The handoff block has no `failure.signature`.';
  return null;
}

// --- Commands. ---

const commands = {
  /**
   * With an issue number (workflow_dispatch), use it if the issue is open.
   * Without one (the schedule), take the oldest open issue that carries the
   * trigger label. Prints the number, or nothing.
   */
  async pick(agentName, given) {
    const agent = agentConfig(agentName);
    // The workflows pass `none` for an empty input; a job env value cannot be empty.
    if (given && given !== 'none') {
      // The project board's webhook knows the issue only by its GraphQL node
      // id (I_…); a person passes the number.
      const issue = /^I_/.test(given) ? await issueFromNodeId(given) : issueNumber(given);
      const data = await json(`/issues/${issue}`);
      if (data.pull_request) fail(`#${issue} is a pull request, not an issue.`);
      if (data.state !== 'open') {
        console.error(`#${issue} is ${data.state}; nothing to do.`);
        return;
      }
      process.stdout.write(String(issue));
      return;
    }
    const open = await json(
      `/issues?state=open&labels=${encodeURIComponent(agent.trigger)}&sort=created&direction=asc&per_page=20`
    );
    const next = open.find((i) => !i.pull_request);
    if (next) process.stdout.write(String(next.number));
  },

  /**
   * Claim first, then check whether the work was already done. Prints JSON:
   *   { proceed, status, reason, sha }
   * `status` is set only when the run ends here.
   */
  async claim(agentName, issueArg, headSha) {
    const agent = agentConfig(agentName);
    const issue = issueNumber(issueArg);
    const out = (o) => process.stdout.write(JSON.stringify(o) + '\n');

    // 1. Is another run holding it?
    const labels = await labelsOn(issue);
    if (labels.includes(agent.claim)) {
      const age = await minutesSinceLabeled(issue, agent.claim);
      if (age < agent.staleMinutes) {
        return out({ proceed: false, status: 'busy', reason: `${agent.claim} was applied ${Math.round(age)} minutes ago; another run owns this issue.` });
      }
      console.error(`${agent.claim} is ${Math.round(age)} minutes old; treating it as a dead run's claim.`);
    }

    // 2. Take it. Removing the trigger is what makes the claim visible and what
    //    stops a scheduled poll from picking the issue up again.
    await addLabels(issue, [agent.claim]);
    for (const name of [agent.trigger, ...agent.clearOnClaim]) {
      if (labels.includes(name)) await removeLabel(issue, name);
    }

    // 3. Idempotency, keyed to a commit.
    const bodies = (await comments(issue)).map((c) => c.body ?? '');

    if (agentName === 'repro') {
      if (!/^[0-9a-f]{40}$/.test(headSha ?? '')) fail(`Not a full commit sha: "${headSha}"`);
      if (hasMarker(agent, bodies, issue, headSha)) {
        // The earlier run's outcome label is still on the issue, so releasing
        // the claim does not leave it bare.
        await removeLabel(issue, agent.claim);
        return out({ proceed: false, status: 'already-done', reason: `Commit ${headSha.slice(0, 12)} was already investigated on this issue.`, sha: headSha });
      }
      return out({ proceed: true, sha: headSha });
    }

    // issue-fix: everything is keyed to the reproduced commit.
    const handoff = findHandoff(bodies);
    const problem = validateHandoff(handoff);
    if (problem) {
      return out({ proceed: false, status: 'no-usable-repro', reason: problem });
    }
    const sha = parseHandoff(handoff).commit;
    const branch = `agent-fix/issue-${issue}`;

    let existing = null;
    if (hasMarker(agent, bodies, issue, sha)) existing = `a fix comment for commit ${sha.slice(0, 12)} is already on the issue`;
    else if (await branchExists(branch)) existing = `branch \`${branch}\` already exists`;
    else {
      const prs = await json(`/pulls?state=open&per_page=100`);
      // Match the `Fixes #<n>` line exactly. A bare number matches any PR body
      // that contains it — a file:line, a build id — and declines real work.
      const closes = new RegExp(`(^|\\s)(fixes|closes|resolves) #${issue}(?!\\d)`, 'i');
      const pr = prs.find((p) => p.head.ref === branch || closes.test(p.body ?? ''));
      if (pr) existing = `PR #${pr.number} already closes this issue (${pr.html_url})`;
    }
    if (existing) {
      // Never put the trigger back: re-adding it would start this workflow again.
      await addLabels(issue, [agent.fallback]);
      await removeLabel(issue, agent.claim);
      return out({ proceed: false, status: 'already-done', reason: existing, sha });
    }
    return out({ proceed: true, sha });
  },

  /** Read-only. Writes what the agent may read about the issue. */
  async context(agentName, issueArg, dir) {
    agentConfig(agentName);
    const issue = issueNumber(issueArg);
    fs.mkdirSync(dir, { recursive: true });
    const data = await json(`/issues/${issue}`);
    const all = await comments(issue);
    const record = {
      repo: GITHUB_REPO,
      number: issue,
      title: data.title,
      author: data.user?.login,
      labels: data.labels.map((l) => l.name),
      body: data.body ?? '',
      comments: all.map((c) => ({ author: c.user?.login, created_at: c.created_at, url: c.html_url, body: c.body ?? '' })),
    };
    fs.writeFileSync(`${dir}/issue.json`, JSON.stringify(record, null, 2) + '\n');
    if (agentName === 'fix') {
      const handoff = findHandoff(record.comments.map((c) => c.body));
      if (handoff) fs.writeFileSync(`${dir}/handoff.yaml`, handoff);
      const source = [...record.comments].reverse().find((c) => /^(agent|tuft)_repro:[ \t]*1/m.test(c.body));
      if (source) fs.writeFileSync(`${dir}/handoff-url.txt`, source.url + '\n');
    }
  },

  /**
   * The one comment and the outcome label, as one action. Releasing the claim
   * and labelling the outcome happen together on every path, so the issue is
   * never left bare.
   */
  async finish(agentName, issueArg, status, commentFile) {
    const agent = agentConfig(agentName);
    const issue = issueNumber(issueArg);
    let commentUrl = '';

    if (commentFile && fs.existsSync(commentFile) && fs.readFileSync(commentFile, 'utf8').trim()) {
      const body = fs.readFileSync(commentFile, 'utf8');
      // Another run may have reported while this one worked. Do not post twice.
      const marker = body.match(/<!-- (agent-repro|agent-fix):\d+:[0-9a-f]{40} -->/)?.[0];
      const bodies = (await comments(issue)).map((c) => c.body ?? '');
      if (marker && bodies.some((b) => b.includes(marker))) {
        console.error('A report for this commit is already on the issue; not posting a duplicate.');
      } else {
        const posted = await json(`/issues/${issue}/comments`, { method: 'POST', body: JSON.stringify({ body }) });
        commentUrl = posted.html_url;
      }
    }

    const outcome = agent.outcomes[status] ?? agent.fallback;
    await addLabels(issue, [outcome]);
    await removeLabel(issue, agent.claim);
    console.error(`#${issue}: ${status} -> ${outcome}${commentUrl ? `, ${commentUrl}` : ''}`);
    process.stdout.write(commentUrl);
  },

  /**
   * The workflow's last job runs this whatever happened upstream. If the claim
   * label is still on, some job died before `finish`; label it so a person
   * can see that, and release the claim so a retry is possible.
   */
  async rescue(agentName, issueArg) {
    const agent = agentConfig(agentName);
    const issue = issueNumber(issueArg);
    const labels = await labelsOn(issue);
    if (!labels.includes(agent.claim)) {
      console.error(`#${issue}: claim already released.`);
      return;
    }
    await addLabels(issue, [agent.fallback]);
    await removeLabel(issue, agent.claim);
    console.error(`#${issue}: a job died holding ${agent.claim}; labelled ${agent.fallback}.`);
  },

  /**
   * .github/workflows/issue-agents.yml acknowledges the label with a comment
   * holding this run's link. Once the simulator is up, add the session to that
   * comment, so the issue links to it while the agent is still driving. A run
   * started by hand has no such comment, and this does nothing.
   */
  async ['session-link'](issueArg, workflowUrl, sessionUrl) {
    const issue = issueNumber(issueArg);
    const runId = String(workflowUrl ?? '').split('/').pop();
    if (!runId || !/^https:\/\/expo\.dev\//.test(sessionUrl ?? '')) {
      return console.error('No run id or session URL; leaving the comment alone.');
    }
    const ack = (await comments(issue)).find((c) => c.body?.includes(`/workflows/${runId}`));
    if (!ack) return console.error(`#${issue}: no comment links run ${runId}; nothing to update.`);
    if (ack.body.includes(sessionUrl)) return;
    await json(`/issues/comments/${ack.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ body: `${ack.body.trim()}\n\nSimulator session: ${sessionUrl}` }),
    });
    console.error(`#${issue}: linked the session in ${ack.html_url}`);
  },

  async repo() {
    const data = await json('');
    process.stdout.write(JSON.stringify({ default_branch: data.default_branch, private: data.private }) + '\n');
  },

  async 'branch-exists'(branch) {
    process.stdout.write(String(await branchExists(branch)));
  },

  async 'open-pr'(branch, base, titleFile, bodyFile) {
    const pr = await json('/pulls', {
      method: 'POST',
      body: JSON.stringify({
        head: branch,
        base,
        title: fs.readFileSync(titleFile, 'utf8').trim(),
        body: fs.readFileSync(bodyFile, 'utf8'),
      }),
    });
    process.stdout.write(pr.html_url);
  },

  /**
   * Reads `git diff --numstat` on stdin and prints why the change breaks the
   * scope guard, or nothing. issue-fix opens no PR for a change this prints
   * anything for, whatever the agent claimed.
   */
  async 'scope-guard'() {
    let input = '';
    for await (const chunk of process.stdin) input += chunk;
    const rows = input.trim().split('\n').filter(Boolean).map((line) => {
      const [add, del, file] = line.split('\t');
      return { add: Number(add) || 0, del: Number(del) || 0, file };
    });
    const isTest = (f) => /(^|\/)__tests__\/|\.(test|spec)\.[jt]sx?$/.test(f);
    const isLock = (f) => /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?)$/.test(f);
    // Dependencies, native and build config, CI, secrets, and the API routes
    // (the factory's webhook receiver lives there). Most of these also move
    // the fingerprint, which a Fast Refresh proof cannot cover.
    const forbidden = (f) =>
      /^(package\.json|app\.json|app\.config\.[jt]s|eas\.json|metro\.config\.js|\.github\/|\.eas\/|ios\/|android\/|plugins\/|\.env|src\/app\/api\/)/.test(f);

    const problems = [];
    if (!rows.length) problems.push('the agent reported a fix but the tree has no changes');
    const bad = rows.filter((r) => forbidden(r.file) || isLock(r.file));
    if (bad.length) problems.push(`it touches files the scope guard forbids: ${bad.map((r) => r.file).join(', ')}`);
    const code = rows.filter((r) => !isTest(r.file) && !isLock(r.file));
    if (code.length > 5) problems.push(`it changes ${code.length} files; the limit is 5`);
    const lines = code.reduce((n, r) => n + r.add + r.del, 0);
    if (lines > 150) problems.push(`it changes ${lines} lines; the limit is about 150`);
    process.stdout.write(problems.join('; '));
  },

  async field(file, key) {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    const value = data[key];
    process.stdout.write(value === undefined || value === null ? '' : String(value));
  },
};

async function branchExists(branch) {
  const res = await api(`/branches/${encodeURIComponent(branch)}`);
  if (res.status === 404) return false;
  if (!res.ok) fail(`Checking branch ${branch} returned ${res.status}`);
  return true;
}

const [command, ...args] = process.argv.slice(2);
if (!commands[command]) fail(`Usage: issue-agent.mjs <${Object.keys(commands).join('|')}> ...`);
await commands[command](...args);
