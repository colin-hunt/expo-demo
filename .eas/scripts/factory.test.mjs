// Tests for the parts of factory.mjs that need no GitHub: the size limit, the
// issue-number check, the agent session's prompt and hand-off, and the proof checks. Each runs
// the script as the workflow does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const run = (args, input = '') => spawnSync(process.execPath, ['.eas/scripts/factory.mjs', ...args], { input, encoding: 'utf8', env: { ...process.env, GH_TOKEN: 'x', GITHUB_REPO: 'o/r' } });
const guard = (kind, numstat) => run(['scope-guard', kind], numstat).stdout;

test('a small bug fix passes', () => {
  assert.equal(guard('Bug', '3\t1\tsrc/components/a.tsx\n10\t2\tsrc/db/queries.ts\n'), '');
});

test('a bug fix over 5 files or 150 lines is out of scope, tests and flows not counted', () => {
  const six = Array.from({ length: 6 }, (_, i) => `1\t0\tsrc/f${i}.ts`).join('\n') + '\n';
  assert.match(guard('Bug', six), /changes 6 files \(limit 5 for a Bug\)/);
  assert.match(guard('Bug', '200\t0\tsrc/big.ts\n'), /changes 200 lines \(limit 150 for a Bug\)/);
  assert.equal(guard('Bug', '1\t0\tsrc/a.ts\n' + six.replace(/src\/f(\d)\.ts/g, '.maestro/f$1.yaml')), '');
});

test('a feature gets the wider limit', () => {
  const twelve = Array.from({ length: 12 }, (_, i) => `30\t0\tsrc/app/(items)/f${i}.tsx`).join('\n') + '\n';
  assert.equal(guard('Feature', twelve), '');
  assert.match(guard('Bug', twelve), /limit 5 for a Bug/);
});

test('app config, CI and native are never allowed', () => {
  for (const file of ['app.config.ts', 'eas.json', '.eas/workflows/issue-to-pr.yml', '.github/x.yml', 'ios/Podfile']) {
    assert.match(guard('Feature', `1\t0\t${file}\n`), /touches/, file);
  }
});

test('dependencies are allowed: package.json counts, the lockfile does not', () => {
  assert.equal(guard('Bug', '2\t2\tpackage.json\n900\t900\tpackage-lock.json\n'), '');
});

test('an empty diff is a problem', () => {
  assert.match(guard('Bug', ''), /no changes/);
});

test('resolve rejects anything that is not a number or a node id', () => {
  const r = run(['resolve', '12abc']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Not an issue number/);
});

test('field prints one value', () => {
  const r = run(['field', 'package.json', 'name']);
  assert.equal(r.stdout, 'baggins');
});

// --- The agent session's side ----------------------------------------------

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'factory-'));
const runIn = (cwd, args, env = {}) =>
  spawnSync(process.execPath, [path.resolve('.eas/scripts/factory.mjs'), ...args], { cwd, encoding: 'utf8', env: { ...process.env, ...env } });

const promptEnv = { KIND: 'Bug', BASE_SHA: 'abc', MAX_MINUTES: '60', WORKFLOW_URL: 'https://expo.dev/run' };
const prompt = (issue, env = promptEnv) => {
  const dir = tmp();
  fs.writeFileSync(`${dir}/issue.json`, JSON.stringify(issue));
  return spawnSync(process.execPath, ['.eas/scripts/factory.mjs', 'prompt', dir], { encoding: 'utf8', env: { ...process.env, ...env } });
};
const promptIssue = (stdout) => JSON.parse(stdout.slice(stdout.lastIndexOf('```json\n') + 8, stdout.lastIndexOf('\n```')));

test('prompt holds the instructions, the run facts and the issue, under the agent limit', () => {
  const issue = { number: 7, title: 'T', body: 'x'.repeat(60_000), comments: [] };
  assert.equal(prompt(issue, {}).status, 1, 'needs the run facts');
  const ok = prompt(issue);
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /^# Work: prove the problem/);
  assert.match(ok.stdout, /- `ISSUE`: `7`/);
  assert.match(promptIssue(ok.stdout).body, /Cut here/);
  assert.ok(ok.stdout.length <= 32_768 - 300, `${ok.stdout.length} characters`);
});

test('prompt takes the number take resolved, not the workflow input', () => {
  const ok = prompt({ number: 12, title: 'T', body: 'b', comments: [] }, { ...promptEnv, ISSUE: 'I_kwDOabc' });
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /- `ISSUE`: `12`/);
});

test('a long thread keeps the newest reply: the body is cut, then the oldest comments go', () => {
  const reply = { author: 'o', created_at: '2026-12-17T00:00:00Z', body: 'Use the blue one.' };
  const one = prompt({ number: 7, title: 'T', body: 'x'.repeat(24_000), comments: [reply] });
  assert.equal(one.status, 0, one.stderr);
  const fitted = promptIssue(one.stdout);
  assert.deepEqual(fitted.comments, [reply]);
  assert.match(fitted.body, /^x+\n\n\[Cut here/);
  assert.ok(one.stdout.length <= 32_768 - 300, `${one.stdout.length} characters`);

  const old = Array.from({ length: 10 }, (_, i) => ({ author: 'o', created_at: `2026-12-0${i}`, body: `old ${i} `.repeat(800) }));
  const many = prompt({ number: 7, title: 'T', body: 'y'.repeat(10_000), comments: [...old, reply] });
  assert.equal(many.status, 0, many.stderr);
  const kept = promptIssue(many.stdout);
  assert.deepEqual(kept.comments.at(-1), reply);
  assert.ok(kept.omitted_comments > 0);
  assert.ok(kept.body.length >= 4000, 'the body keeps its floor while old comments can go');
  assert.ok(many.stdout.length <= 32_768 - 300, `${many.stdout.length} characters`);
});

test('pack and unpack carry the outputs and the change; unpack drops what it does not expect', () => {
  const repo = tmp();
  const git = (...args) => spawnSync('git', args, { cwd: repo, encoding: 'utf8' });
  git('init', '-q');
  fs.writeFileSync(`${repo}/a.txt`, 'one\n');
  git('add', '-A');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'base');
  const base = git('rev-parse', 'HEAD').stdout.trim();
  fs.writeFileSync(`${repo}/a.txt`, 'two\n');
  fs.writeFileSync(`${repo}/b.txt`, 'new\n');

  const outDir = tmp();
  fs.writeFileSync(`${outDir}/result.json`, JSON.stringify({ status: 'done', kind: 'Feature', headline: 'h', session_id: '01a2806c-d6a4-701d-a6a2-360ecf903cc2', before_shot: 2, after_shot: 'x', extra: 1 }));
  fs.writeFileSync(`${outDir}/pr-title.txt`, 'Add b (#7)\nsecond line\n');
  const packed = runIn(repo, ['pack', outDir, base]);
  assert.equal(packed.status, 0, packed.stderr);
  const json = JSON.parse(packed.stdout);
  assert.match(json.patch, /\+two/);
  assert.match(json.patch, /b\.txt/);

  const file = `${outDir}/factory-out.json`;
  fs.writeFileSync(file, packed.stdout);
  const dest = tmp();
  const unpacked = run(['unpack', file, dest]);
  assert.equal(unpacked.status, 0, unpacked.stderr);
  const result = JSON.parse(fs.readFileSync(`${dest}/result.json`, 'utf8'));
  assert.deepEqual(result, { status: 'done', kind: 'Feature', headline: 'h', session_id: '01a2806c-d6a4-701d-a6a2-360ecf903cc2', before_shot: 2, after_shot: null });
  assert.equal(fs.readFileSync(`${dest}/pr-title.txt`, 'utf8'), 'Add b (#7)\n');
  assert.equal(fs.readFileSync(`${dest}/change.patch`, 'utf8'), json.patch);
  assert.ok(!fs.existsSync(`${dest}/comment.md`));
});

test('unpack turns an unknown status into tooling and rejects a bad session id', () => {
  const dir = tmp();
  fs.writeFileSync(`${dir}/in.json`, JSON.stringify({ status: 'merged', session_id: '../../x' }));
  const r = run(['unpack', `${dir}/in.json`, dir]);
  assert.equal(r.status, 0, r.stderr);
  const result = JSON.parse(fs.readFileSync(`${dir}/result.json`, 'utf8'));
  assert.equal(result.status, 'tooling');
  assert.equal(result.session_id, '');
});

test('own-session and proof refuse a session that is not this issue\'s', () => {
  const other = JSON.stringify({ id: 's', tags: ['factory', 'issue-8'], artifacts: [] });
  const own = run(['own-session', '7'], other);
  assert.equal(own.status, 1);
  assert.match(own.stderr, /not tagged factory and issue-7/);
  assert.equal(run(['own-session', '8'], other).status, 0);
  const dir = tmp();
  const r = run(['proof', dir, '7'], other);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /not tagged factory and issue-7/);
  assert.ok(!fs.existsSync(`${dir}/session.txt`));
});

test('proof fails without both decisive screenshots', () => {
  const dir = tmp();
  const r = run(['proof', dir, '7', '1', '2'], JSON.stringify({ id: 's', tags: ['factory', 'issue-7'], artifacts: [] }));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /No decisive before screenshot: the agent named 1, the session has 0/);
});

test('a reply of escaped JSON logs keeps its start and fills the room', () => {
  const logs = JSON.stringify(Array.from({ length: 900 }, (_, i) => ({ level: 'info', msg: `"step ${i}" done`, at: i })));
  const reply = { author: 'o', created_at: '2026-12-17T00:00:00Z', body: `Use blue.\n${logs}`.slice(0, 54_032) };
  const r = prompt({ number: 7, title: 'T', body: 'b', comments: [reply] });
  assert.equal(r.status, 0, r.stderr);
  const kept = promptIssue(r.stdout).comments.at(-1).body;
  assert.match(kept, /^Use blue\.\n\[\{/);
  assert.match(kept, /Cut here/);
  assert.ok(r.stdout.length <= 32_768 - 300, `${r.stdout.length} characters`);
  assert.ok(r.stdout.length > 32_768 - 300 - 600, `only ${r.stdout.length} characters used`);
});

const session = (artifacts) => JSON.stringify({ id: 's', tags: ['factory', 'issue-7'], artifacts });
const shotAt = (i, url) => ({ filename: 'screenshot.png', createdAt: `2026-12-17T00:00:0${i}Z`, downloadUrl: url });

test('proof refuses the same screenshot as before and after', () => {
  const r = run(['proof', tmp(), '7', '1', '1'], session([shotAt(1, 'data:image/png;base64,AA==')]));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /named screenshot 1 for both/);
});

test('proof numbers screenshots as taken, even one without a download URL', () => {
  const png = (b) => `data:image/png;base64,${Buffer.from(b).toString('base64')}`;
  const shots = [shotAt(3, png('three')), shotAt(1, undefined), shotAt(2, png('two'))];
  const dir = tmp();
  const ok = run(['proof', dir, '7', '2', '3'], session(shots));
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(fs.readFileSync(`${dir}/proof/decisive-before.png`, 'utf8'), 'two');
  assert.equal(fs.readFileSync(`${dir}/proof/decisive-after.png`, 'utf8'), 'three');
  const missing = run(['proof', tmp(), '7', '1', '2'], session(shots));
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /screenshot 1 has no download URL/);
});

test('proof ignores screenshots left in the folder by an earlier session', () => {
  const png = (b) => `data:image/png;base64,${Buffer.from(b).toString('base64')}`;
  const dir = tmp();
  assert.equal(run(['proof', dir, '7', '1', '2'], session([shotAt(1, png('a1')), shotAt(2, png('a2'))])).status, 0);
  const r = run(['proof', dir, '7', '1', '2'], session([shotAt(1, png('b1')), shotAt(2, undefined)]));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /screenshot 2 has no download URL/);
});

test('each run gets its own proof branch, so a retry at the same base is not rejected', () => {
  const url = (id) => `https://expo.dev/accounts/a/projects/p/workflows/${id}#job-x`;
  const one = run(['proof-branch', '7', 'abcdef0123456789', url('01a28251-bec0-78d4-ad2b-c09c74e0dd79')]);
  const two = run(['proof-branch', '7', 'abcdef0123456789', url('01a28251-bec0-78d4-ad2b-c09c74e0dd80')]);
  assert.equal(one.stdout, 'factory-proof/issue-7-abcdef0-c09c74e0dd79');
  assert.notEqual(one.stdout, two.stdout);
  assert.equal(run(['proof-branch', '7', 'abcdef0', '']).status, 1);
});
