// node --test .eas/scripts/app-version.test.mjs
//
// The rules from docs/release-pipeline-plan.md, exercised on the pure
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

test('no store build yet seeds 1.0.0', () => {
  for (const mode of ['preview-build', 'release']) {
    const r = resolveVersion({ mode, latest: {}, fingerprints: { ios: 'I1', android: 'A1' } });
    assert.equal(r.version, '1.0.0');
    assert.equal(r.runtimeChanged, true);
    assert.equal(r.baseVersion, 'none');
  }
});

test('a new runtime gives the next minor, .0', () => {
  for (const mode of ['preview-build', 'release']) {
    const r = resolveVersion({ ...released, mode, fingerprints: { ios: 'I2', android: 'A2' } });
    assert.equal(r.version, '1.5.0');
    assert.equal(r.runtimeChanged, true);
    assert.equal(r.baseVersion, '1.4.0');
  }
});

test('the released runtime gives the patch after the highest used', () => {
  for (const mode of ['preview-build', 'release']) {
    const r = resolveVersion({ ...released, mode, fingerprints: { ios: 'I1', android: 'A1' } });
    assert.equal(r.version, '1.4.4');
    assert.equal(r.runtimeChanged, false);
  }
});

test('two native changes before a release share one minor', () => {
  const first = resolveVersion({ ...released, mode: 'preview-build', fingerprints: { ios: 'I2', android: 'A2' } });
  // The second change hashes differently again, but 1.4.0 is still the latest
  // store release, so the preview binary is 1.5.0 once more.
  const second = resolveVersion({ ...released, mode: 'preview-build', fingerprints: { ios: 'I3', android: 'A3' } });
  assert.equal(first.version, '1.5.0');
  assert.equal(second.version, '1.5.0');
  // And the release that ships them is the same 1.5.0.
  const release = resolveVersion({ ...released, mode: 'release', fingerprints: { ios: 'I3', android: 'A3' } });
  assert.equal(release.version, '1.5.0');
});

test('major resets to X.0.0', () => {
  const sameRuntime = resolveVersion({ ...released, mode: 'release', major: true, fingerprints: { ios: 'I1', android: 'A1' } });
  assert.equal(sameRuntime.version, '2.0.0');
  const newRuntime = resolveVersion({ ...released, mode: 'release', major: true, fingerprints: { ios: 'I2', android: 'A2' } });
  assert.equal(newRuntime.version, '2.0.0');
  // Only a release can bump the major.
  const preview = resolveVersion({ ...released, mode: 'preview-build', major: true, fingerprints: { ios: 'I1', android: 'A1' } });
  assert.equal(preview.version, '1.4.4');
});

test('replace_pending reuses the pending version, whatever the runtime did', () => {
  // 1.5.0 was built and submitted but is not live. More work landed, native
  // or not; the release ships it as 1.5.0 again with a higher build number.
  const state = {
    latest: { ios: { version: '1.5.0', runtime: 'I2' }, android: { version: '1.5.0', runtime: 'A2' } },
    used: { I2: [v('1.5.0'), v('1.5.1')], A2: [v('1.5.0'), v('1.5.1')] },
  };
  const sameRuntime = resolveVersion({ ...state, mode: 'release', replacePending: true, pendingVersion: '1.5.0', fingerprints: { ios: 'I2', android: 'A2' } });
  assert.equal(sameRuntime.version, '1.5.0');
  assert.equal(sameRuntime.runtimeChanged, false);
  assert.equal(sameRuntime.replacedPending, true);
  const newRuntime = resolveVersion({ ...state, mode: 'release', replacePending: true, pendingVersion: '1.5.0', fingerprints: { ios: 'I3', android: 'A3' } });
  assert.equal(newRuntime.version, '1.5.0');
  assert.equal(newRuntime.runtimeChanged, true);
  // It beats a major bump asked for in the same run.
  const withMajor = resolveVersion({ ...state, mode: 'release', replacePending: true, pendingVersion: '1.5.0', major: true, fingerprints: { ios: 'I2', android: 'A2' } });
  assert.equal(withMajor.version, '1.5.0');
});

test('replace_pending with nothing pending falls back to the normal rules', () => {
  const r = resolveVersion({ ...released, mode: 'release', replacePending: true, pendingVersion: null, fingerprints: { ios: 'I1', android: 'A1' } });
  assert.equal(r.version, '1.4.4');
  assert.equal(Boolean(r.replacedPending), false);
  // Only a release can replace; a preview build ignores the flag.
  const preview = resolveVersion({ ...released, mode: 'preview-build', replacePending: true, pendingVersion: '1.4.0', fingerprints: { ios: 'I2', android: 'A2' } });
  assert.equal(preview.version, '1.5.0');
});

test("only one platform's fingerprint changed is a new runtime", () => {
  const r = resolveVersion({ ...released, mode: 'release', fingerprints: { ios: 'I1', android: 'A2' } });
  assert.equal(r.version, '1.5.0');
  assert.equal(r.runtimeChanged, true);
  assert.match(r.reason, /android/);
});

test('a platform that was never released counts as a new runtime', () => {
  const r = resolveVersion({
    mode: 'release',
    latest: { ios: { version: '1.4.0', runtime: 'I1' }, android: null },
    used: released.used,
    fingerprints: { ios: 'I1', android: 'A1' },
  });
  assert.equal(r.version, '1.5.0');
});

test('the higher of the two store versions is the base', () => {
  const r = resolveVersion({
    mode: 'release',
    latest: { ios: { version: '1.6.0', runtime: 'I2' }, android: { version: '1.4.0', runtime: 'A1' } },
    fingerprints: { ios: 'I3', android: 'A3' },
  });
  assert.equal(r.version, '1.7.0');
});

test('a same-runtime re-release and the OTAs after it keep counting patches', () => {
  // 1.5.0 released on I2/A2, then OTA 1.5.1, then Release again with no
  // native change: 1.5.2.
  const state = {
    latest: { ios: { version: '1.5.0', runtime: 'I2' }, android: { version: '1.5.0', runtime: 'A2' } },
    used: { I2: [v('1.5.0'), v('1.5.1')], A2: [v('1.5.0'), v('1.5.1')] },
  };
  const rerelease = resolveVersion({ ...state, mode: 'release', fingerprints: { ios: 'I2', android: 'A2' } });
  assert.equal(rerelease.version, '1.5.2');
  // The next merge OTAs as 1.5.3, reaching 1.5.0 and 1.5.2 alike.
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

test('production-update with nothing matched is paused, and says what the stores have', () => {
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
