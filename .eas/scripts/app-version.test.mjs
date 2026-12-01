// node --test .eas/scripts/app-version.test.mjs
//
// The hotfix version rule from LLP 0001#versions, exercised on the pure
// function. Nothing here talks to EAS.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { resolveVersion, versionFromUpdateMessage } from './app-version.mjs';

// 1.4.0 is in the stores on runtimes I1 (iOS) and A1 (Android), and production
// OTAs have reached 1.4.3.
const released = {
  latest: {
    ios: { version: '1.4.0', runtime: 'I1' },
    android: { version: '1.4.0', runtime: 'A1' },
  },
  used: {
    I1: [v('1.4.0'), v('1.4.1'), v('1.4.2'), v('1.4.3')],
    A1: [v('1.4.0'), v('1.4.1'), v('1.4.2'), v('1.4.3')],
  },
};

function v(text) {
  const [major, minor, patch] = text.split('.').map(Number);
  return { major, minor, patch };
}

test('hotfixes keep counting patches on a runtime with two store versions', () => {
  // 1.5.0 and 1.5.2 are both store builds on I2/A2, and hotfix 1.5.1 went out
  // between them. The next hotfix is 1.5.3, reaching 1.5.0 and 1.5.2 alike.
  const ota = resolveVersion({
    mode: 'production-update',
    matched: { ios: '1.5.2', android: '1.5.0' },
    fingerprints: { ios: 'I2', android: 'A2' },
    used: { I2: [v('1.5.0'), v('1.5.1'), v('1.5.2')], A2: [v('1.5.0'), v('1.5.1'), v('1.5.2')] },
  });
  assert.equal(ota.version, '1.5.3');
  assert.equal(ota.runtimeChanged, false);
});

test('production-update versions only the platforms that matched', () => {
  // Android's native layer changed, so only iOS still gets OTAs.
  const r = resolveVersion({
    mode: 'production-update',
    matched: { ios: '1.5.0', android: null },
    fingerprints: { ios: 'I2', android: 'A3' },
    used: { I2: [v('1.5.0'), v('1.5.1')], A3: [] },
  });
  assert.equal(r.version, '1.5.2');
  assert.equal(r.baseVersion, '1.5.0');
});

test('production-update with nothing matched has no version, and says what the stores have', () => {
  const r = resolveVersion({
    ...released,
    mode: 'production-update',
    matched: { ios: 'none', android: 'none' },
    fingerprints: { ios: 'I2', android: 'A2' },
  });
  assert.equal(r.version, null);
  assert.equal(r.runtimeChanged, true);
  assert.equal(r.baseVersion, '1.4.0');
  // Before any release at all, there is nothing to report either.
  const first = resolveVersion({ mode: 'production-update', matched: {}, fingerprints: { ios: 'I1', android: 'A1' } });
  assert.equal(first.version, null);
  assert.equal(first.baseVersion, 'none');
});

test('versions from another major.minor on the same runtime are ignored', () => {
  // A major bump on an unchanged runtime: 2.0.0 shares I2/A2 with 1.5.x.
  const r = resolveVersion({
    mode: 'production-update',
    matched: { ios: '2.0.0', android: '2.0.0' },
    fingerprints: { ios: 'I2', android: 'A2' },
    used: { I2: [v('1.5.0'), v('1.5.3'), v('2.0.0')], A2: [v('1.5.0'), v('1.5.3'), v('2.0.0')] },
  });
  assert.equal(r.version, '2.0.1');
});

test('update messages are read back as versions', () => {
  assert.deepEqual(versionFromUpdateMessage('v1.5.2: Fix the thing'), v('1.5.2'));
  assert.deepEqual(
    versionFromUpdateMessage('"v1.5.2: Fix the thing\n\nCo-Authored-By: x" (3 minutes ago by GitHub App)'),
    v('1.5.2')
  );
  assert.equal(versionFromUpdateMessage('"Fix the thing" (3 minutes ago by GitHub App)'), null);
  assert.equal(versionFromUpdateMessage('v1.5: not a full version'), null);
  assert.equal(versionFromUpdateMessage(undefined), null);
});
