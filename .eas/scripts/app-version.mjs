#!/usr/bin/env node
// Works out the marketing version for a build or an update, from state that
// lives in EAS. Nothing is committed back to the repo. The rules are in
// docs/release-pipeline-plan.md, "How the version is worked out":
//
//   major  changes when asked for (MAJOR=true on a release)
//   minor  goes up by one per store release that ships a new runtime
//   patch  goes up by one per production publish on the same runtime: an OTA
//          update, or a store re-release of the same runtime
//
// The runtime is the fingerprint, and `version` is not part of it (the
// fingerprint preset skips ExpoConfigVersions), so a version here is a label
// only. A mistake becomes a wrong label, never an update a binary cannot run.
//
//   node .eas/scripts/app-version.mjs <mode> > version.json
//
// Modes:
//   preview-build      a preview binary from main. A new runtime gets the next
//                      minor, `.0`; the released runtime gets the next patch.
//   release            a store release. Same rules, and MAJOR=true gives the
//                      next major, `.0.0`.
//   production-update  an OTA update to the store build(s) that get-build
//                      matched. Always the next patch on that runtime.
//
// Inputs, from the environment:
//   IOS_FINGERPRINT, ANDROID_FINGERPRINT   this run's hashes, from the
//                                          fingerprint job
//   MAJOR                                  release only: "true" bumps the major
//   NOTES                                  release only: the release notes
//   IOS_MATCHED_VERSION,                   production-update only: `app_version`
//   ANDROID_MATCHED_VERSION                of the store build get-build found,
//                                          empty for a platform with no match
//   EXPO_TOKEN                             read by eas-cli
//   EAS_CLI                                how to run eas-cli; defaults to
//                                          `npx --yes eas-cli@latest`
//
// Output: one JSON object on stdout with `version`, `runtime_changed`
// ("true"/"false"), `base_version` (the latest store version, or "none"),
// `web_version` and `release_notes`. Progress goes to stderr.
//
// production-update with no matched platform is not an error: the native
// layer changed and production OTA is paused. `version` is then "none" and
// `base_version` says what the stores have, for the run's doc job.
// `web_version` is the version for the web deploy, which has no runtime to
// wait on: the version just worked out, or the latest store version while
// production OTA is paused.
//
// A workflow env value cannot be empty, so a platform with no matched build
// passes any non-version text, such as "none", in *_MATCHED_VERSION.
//
// State read from EAS, all with --json --non-interactive:
//   eas build:list   the latest finished production store build per platform
//                    (`appVersion`, `runtime.version`), and every store build
//                    on a runtime
//   eas update:list  production updates on a runtime; their messages start
//                    `vX.Y.Z:` (see main.yml). The JSON wraps the message in
//                    quotes and appends who published it, so the prefix is
//                    matched loosely.

import { execFileSync } from 'node:child_process';

const SEED = { major: 1, minor: 0, patch: 0 };
const DEFAULT_NOTES = 'Bug fixes and improvements.';
const PLATFORMS = ['ios', 'android'];

// --- Pure rules ----------------------------------------------------------

export function parseVersion(text) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(text ?? '').trim());
  return m ? { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]) } : null;
}

export function formatVersion({ major, minor, patch }) {
  return `${major}.${minor}.${patch}`;
}

export function compareVersions(a, b) {
  return a.major - b.major || a.minor - b.minor || a.patch - b.patch;
}

/**
 * The version an update was published as, read back from its message.
 * `eas update:list --json` gives `"v1.5.2: Fix the thing" (3 minutes ago by …)`,
 * and the raw message is `v1.5.2: Fix the thing`; both parse.
 */
export function versionFromUpdateMessage(message) {
  const m = /^\s*"?v(\d+\.\d+\.\d+):/.exec(String(message ?? ''));
  return m ? parseVersion(m[1]) : null;
}

/** The highest patch already used on `major.minor` in `versions`, or -1. */
export function highestPatch(versions, { major, minor }) {
  return versions
    .filter((v) => v && v.major === major && v.minor === minor)
    .reduce((max, v) => Math.max(max, v.patch), -1);
}

/**
 * The decision. Pure, so it can be tested without EAS.
 *
 * @param input.mode       'preview-build' | 'release' | 'production-update'
 * @param input.major      boolean, release only
 * @param input.latest     { ios, android }: the latest finished production
 *                         store build per platform as { version, runtime },
 *                         or null when that platform has never been released
 * @param input.fingerprints { ios, android }: this run's hashes
 * @param input.matched    { ios, android }: production-update only, the
 *                         version string of the store build get-build found,
 *                         or null
 * @param input.used       { [runtime]: version[] }: versions already used on
 *                         a runtime, from production updates and store builds
 * @returns { version, runtimeChanged, baseVersion, reason }
 */
export function resolveVersion(input) {
  const { mode, fingerprints, used = {} } = input;
  const latest = input.latest ?? {};
  const usedOn = (runtime) => (runtime && used[runtime]) || [];

  if (mode === 'production-update') {
    const matched = PLATFORMS.filter((p) => parseVersion(input.matched?.[p]));
    if (matched.length === 0) {
      const released = PLATFORMS.map((p) => parseVersion(latest[p]?.version)).filter(Boolean);
      const base = released.length ? released.reduce((a, b) => (compareVersions(a, b) >= 0 ? a : b)) : null;
      return {
        version: null,
        runtimeChanged: true,
        baseVersion: base ? formatVersion(base) : 'none',
        reason: 'no platform matched a store build; production OTA is paused until the next release',
      };
    }
    const matchedVersions = matched.map((p) => parseVersion(input.matched[p]));
    const base = matchedVersions.reduce((a, b) => (compareVersions(a, b) >= 0 ? a : b));
    const onRuntime = matched.flatMap((p) => usedOn(fingerprints?.[p]));
    const patch = highestPatch([...matchedVersions, ...onRuntime], base) + 1;
    return {
      version: formatVersion({ major: base.major, minor: base.minor, patch }),
      runtimeChanged: false,
      baseVersion: formatVersion(base),
      reason: `next patch on the released runtime (${matched.join(', ')} matched ${formatVersion(base)})`,
    };
  }

  if (mode !== 'preview-build' && mode !== 'release') {
    throw new Error(`unknown mode "${mode}"`);
  }

  const released = PLATFORMS.filter((p) => latest[p] && parseVersion(latest[p].version));
  if (released.length === 0) {
    return {
      version: formatVersion(SEED),
      runtimeChanged: true,
      baseVersion: 'none',
      reason: 'no store build yet, seeding',
    };
  }

  const base = released
    .map((p) => parseVersion(latest[p].version))
    .reduce((a, b) => (compareVersions(a, b) >= 0 ? a : b));

  if (mode === 'release' && input.major) {
    return {
      version: formatVersion({ major: base.major + 1, minor: 0, patch: 0 }),
      runtimeChanged: true,
      baseVersion: formatVersion(base),
      reason: 'major bump requested',
    };
  }

  // The released runtime means a match on both platforms. A platform that has
  // never been released, or whose hash differs, makes this a new runtime.
  const same = PLATFORMS.every(
    (p) => latest[p] && fingerprints?.[p] && latest[p].runtime === fingerprints[p]
  );

  if (!same) {
    const changed = PLATFORMS.filter((p) => !latest[p] || latest[p].runtime !== fingerprints?.[p]);
    return {
      version: formatVersion({ major: base.major, minor: base.minor + 1, patch: 0 }),
      runtimeChanged: true,
      baseVersion: formatVersion(base),
      reason: `new runtime (${changed.join(', ')} changed since ${formatVersion(base)})`,
    };
  }

  const onRuntime = PLATFORMS.flatMap((p) => usedOn(fingerprints[p]));
  const releasedVersions = released.map((p) => parseVersion(latest[p].version));
  const patch = highestPatch([...releasedVersions, ...onRuntime], base) + 1;
  return {
    version: formatVersion({ major: base.major, minor: base.minor, patch }),
    runtimeChanged: false,
    baseVersion: formatVersion(base),
    reason: `next patch on the released runtime (${formatVersion(base)})`,
  };
}

// --- EAS reads -------------------------------------------------------------

function eas(args) {
  const [cmd, ...pre] = (process.env.EAS_CLI ?? 'npx --yes eas-cli@latest').split(/\s+/);
  const out = execFileSync(cmd, [...pre, ...args, '--json', '--non-interactive'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    maxBuffer: 64 * 1024 * 1024,
  });
  return JSON.parse(out);
}

/** The latest finished production store build for a platform, or null. */
function latestStoreBuild(platform) {
  const builds = eas([
    'build:list',
    '--platform', platform,
    '--profile', 'production',
    '--distribution', 'store',
    '--status', 'finished',
    '--limit', '1',
  ]);
  const b = builds[0];
  if (!b) return null;
  return { version: b.appVersion, runtime: b.runtime?.version ?? null, buildNumber: b.appBuildVersion };
}

/** Every version already used on a runtime: production updates and store builds. */
function usedVersionsOnRuntime(runtime) {
  const updates = eas([
    'update:list',
    '--branch', 'production',
    '--runtime-version', runtime,
    '--limit', '50',
  ]);
  const fromUpdates = (updates.currentPage ?? []).map((u) => versionFromUpdateMessage(u.message));
  const builds = eas([
    'build:list',
    '--runtime-version', runtime,
    '--distribution', 'store',
    '--status', 'finished',
    '--limit', '50',
  ]);
  const fromBuilds = builds.map((b) => parseVersion(b.appVersion));
  return [...fromUpdates, ...fromBuilds].filter(Boolean);
}

function main() {
  const mode = process.argv[2];
  if (!['preview-build', 'release', 'production-update'].includes(mode)) {
    console.error('usage: app-version.mjs <preview-build|release|production-update>');
    process.exit(2);
  }
  const env = process.env;
  const fingerprints = { ios: env.IOS_FINGERPRINT || null, android: env.ANDROID_FINGERPRINT || null };

  const latest = {};
  for (const p of PLATFORMS) {
    latest[p] = latestStoreBuild(p);
    console.error(`latest ${p} store build: ${latest[p] ? `${latest[p].version} (${latest[p].buildNumber}) on ${latest[p].runtime}` : 'none'}`);
  }
  const matched = {
    ios: env.IOS_MATCHED_VERSION || null,
    android: env.ANDROID_MATCHED_VERSION || null,
  };

  // Versions already used on this run's runtimes. Only needed on the "same
  // runtime" paths, but two reads per platform are cheap and keep the pure
  // function free of I/O.
  const used = {};
  for (const runtime of new Set(PLATFORMS.map((p) => fingerprints[p]).filter(Boolean))) {
    used[runtime] = usedVersionsOnRuntime(runtime);
    console.error(`used on ${runtime}: ${used[runtime].map(formatVersion).join(', ') || 'nothing'}`);
  }

  const result = resolveVersion({
    mode,
    major: env.MAJOR === 'true',
    latest,
    fingerprints,
    matched,
    used,
  });
  console.error(`${mode}: ${result.version ?? 'none'} (${result.reason})`);

  process.stdout.write(
    JSON.stringify(
      {
        version: result.version ?? 'none',
        runtime_changed: String(result.runtimeChanged),
        base_version: result.baseVersion,
        web_version: result.version ?? (result.baseVersion !== 'none' ? result.baseVersion : '0.0.0'),
        release_notes: (env.NOTES ?? '').trim() || DEFAULT_NOTES,
      },
      null,
      2
    ) + '\n'
  );
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  try {
    main();
  } catch (e) {
    console.error(e.message ?? e);
    process.exit(1);
  }
}
