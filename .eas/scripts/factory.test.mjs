// Tests for the parts of factory.mjs that need no GitHub: the size limit and
// the issue-number check. Each runs the script as the workflow does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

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
