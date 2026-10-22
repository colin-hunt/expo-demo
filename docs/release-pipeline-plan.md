# Plan: automatic versions, OTA from main, store releases on demand

Status: proposal. Nothing in `.eas/workflows/` changes in this PR.

## The model in one paragraph

Merging to `main` ships. Every merge builds or updates **preview** (TestFlight
and Play internal), and it also publishes an OTA update to **production** for
every store build whose native layer still matches. When a merge changes the
native layer, production stops getting updates from `main` until you decide to
release. You start the **Release** workflow, and it builds production
binaries, submits them to both stores with their listings, and sends them for
review. From then on `main` sends OTA updates to that build again, until the
next native change.

Nobody picks a version number. The pipeline works it out:

| Part | Changes when | Example |
|---|---|---|
| **Major** | You ask for it (a `major` input on Release) | `1` → `2.0.0` |
| **Minor** | A store release ships a new runtime | `1.4.x` → `1.5.0` |
| **Patch** | Every production publish on the same runtime: an OTA update, or a store re-release of the same runtime | `1.5.0` → `1.5.1` (OTA) → `1.5.2` (OTA) |

The minor counts runtimes that were *released*, not every fingerprint change.
If three native changes land on `main` before a release, they all ship as one
`1.5.0`.

```
PR push          ──► dev client (reuse or build) + update on the PR branch          (unchanged)

push to main     ──► fingerprint ─► version
                     ├─ preview:    preview build matches? ── yes ─► OTA "preview"
                     │                                     └─ no ──► build (1.5.0) ─► TestFlight / Play internal
                     ├─ production: store build matches?   ── yes ─► OTA "production" as 1.5.N
                     │                                     └─ no ──► nothing ("OTA paused until the next release")
                     └─ web:        deploy --prod

Release (manual) ──► fingerprint ─► version (1.5.0) ─► build iOS + Android
                     ├─ iOS:     upload ─► wait for processing ─► fastlane: create ASC version 1.5.0,
                     │           attach build ─► EAS Metadata push ─► fastlane: submit for review
                     ├─ Android: eas submit (production track, draft) ─► fastlane supply:
                     │           listing + screenshots + notes, then release ─► review
                     └─ git tag v1.5.0 on the released commit
```

## Runtime and version are separate

`runtimeVersion` stays on the **`fingerprint`** policy, and it has to:

- `@expo/fingerprint`'s default preset skips `ExpoConfigVersions` (checked in
  `node_modules/@expo/fingerprint/build/Presets.js`). So `version`,
  `buildNumber` and `versionCode` are **not** in the hash. 1.5.0 and 1.5.3
  built from the same native code have the same runtime, and every OTA
  reaches both.
- With the `appVersion` policy, each patch bump would be a new runtime, and
  patch-as-OTA would cut off every older build. `nativeVersion` is worse, at
  one runtime per build. A hand-set string such as `"1.5"` works only as long
  as the minor bump never misses a native change. When it misses one, an
  update reaches a binary that cannot run it.
- The fingerprint decides whether the runtime changed, and the version only
  records that decision. A version mistake becomes a wrong label, never a
  crash.

`buildNumber` / `versionCode` keep coming from `appVersionSource: remote` with
`autoIncrement`, which is already set.

## How the version is worked out

A shared script, `.eas/scripts/app-version.mjs`, runs as a custom job before
anything that ships. Its state lives in EAS, so nothing is ever committed back
to the repo.

1. **Last release.** It takes the latest finished `production` store build
   for each platform (`eas build:list --profile production --distribution store
   --status finished --limit 1 --json`) and reads its `appVersion` and runtime.
   The higher version is the current `major.minor`. If there is no store
   build at all, the seed is `1.0.0`.
2. **Same runtime?** It compares this run's fingerprint hashes with those
   builds' runtimes. A match on **both** platforms means the released runtime;
   a difference on either means a new runtime.
3. **The number:**
   - New runtime → `major.(minor+1).0`. This holds for preview binaries and
     for the release alike, so a preview build of unreleased native work is
     1.5.0 in TestFlight, and the store release is the same 1.5.0 with a
     higher build number. That train is still open, so App Store Connect
     accepts it.
   - Released runtime → `major.minor.(maxPatch+1)`. `maxPatch` is the highest
     patch already used on that runtime, from production updates (each
     update's message starts `v1.5.2:`, read back with `eas update:list
     --branch production --runtime-version … --json`) and from store builds.
     This covers OTA updates, store re-releases, and the rare preview binary
     on a released runtime. The number never reuses a released version, so
     App Store Connect never sees a closed train.
   - `major: true` input on Release → `(major+1).0.0`.
4. **Outputs:** `version`, `runtime_changed`, and `release_notes`, taken
   from the Release input or, failing that, "Bug fixes and improvements."

The job runs once per workflow run, so both platforms share one version. If
only Android's native code changed, iOS still gets a 1.5.0 store build on its
old runtime. That costs nothing, because OTA updates match it either way.

## What changes

### 1. `.eas/workflows/main.yml` (replaces `production.yml` and `staging.yml`)

Trigger: `push` to `main`. `concurrency: cancel_in_progress: true`, so two
quick merges don't compute the same patch.

- **Fingerprint**: `environment: production`, `APP_VARIANT: production`. Both
  the `preview` and `production` profiles resolve to the production identity,
  so one hash serves both legs.
- **Preview leg**: `get-build` (`profile: preview`, `channel: preview`,
  `distribution: store`).
  - Found → `update` on `channel: preview`, `env: APP_VERSION` set to that
    build's `app_version`.
  - Not found → `version`, then `build` (`profile: preview`, `env:
    APP_VERSION`), then `testflight` (internal group, changelog "PREVIEW, do
    not submit for review") and `submit` (`preview` profile, Play internal).
- **Production leg**: OTA only, never builds.
  - `get-build` (`profile: production`, `channel: production`,
    `distribution: store`, `wait_for_in_progress: true`). The wait matters
    when a merge lands during a release build: the merge waits for that build
    and then updates it.
  - Found → `version` runs **after** `get-build`, so it sees the newest store
    build. Then `update` on `channel: production` with `env: APP_VERSION:
    1.5.N` and message `v1.5.N: <commit subject>`. No `rollout_percentage`,
    so the branch is never locked.
  - Not found → a `doc` job logs "native changed since 1.4.x; production OTA
    paused until the next release".
- **Web**: `deploy --prod` stays on `main`.

Retire the `staging` branch and `staging.yml`.

### 2. `.eas/workflows/release.yml` (new)

Trigger: `workflow_dispatch`, run from the expo.dev dashboard or with
`eas workflow:run release.yml`. It always runs on `main`. Inputs:

| Input | Type | Default |
|---|---|---|
| `notes` | string | "Bug fixes and improvements." Used for the App Store "What's New" text and the Play release notes |
| `major` | boolean | `false` |

Jobs:

1. **`fingerprint`**, then **`version`**: the shared job, in release mode.
2. **`build_ios` / `build_android`**: `profile: production`, `env:
   APP_VERSION`, message `release v1.5.0`. These always build, because a new
   store version needs a new binary.
3. **`testflight_ios`**: `type: testflight` with `build_id`, an internal
   group, and `changelog: notes`. With a changelog set, it waits for App
   Store Connect processing (`wait_processing_timeout_seconds`). The review
   step cannot select a build that is still processing.
4. **`asc_release`** (custom job on macOS, where fastlane is on the image):
   1. `fastlane ios prepare_version` → `deliver` with `app_version`,
      `build_number`, `skip_binary_upload`, `skip_metadata`, `skip_screenshots`,
      `submit_for_review: false`. It creates App Store version 1.5.0 if it
      is missing, attaches the build, and sets "What's New".
   2. `npx eas-cli metadata:push` with `APP_VERSION` set, from
      `store.config.json`.
   3. `fastlane ios submit_review` → `deliver` with `submit_for_review: true`,
      `automatic_release: true`, `submission_information`, `force: true`, and
      `reject_if_possible: true` (cancels a stale submission). Export
      compliance is already answered by `ITSAppUsesNonExemptEncryption`.
5. **`submit_android`**: `type: submit`, `profile: production`. Its `eas.json`
   submit profile gains `"releaseStatus": "draft"`.
6. **`play_release`** (custom job): `fastlane android release` → `supply` with
   `skip_upload_aab`, `track: production`, `version_code`, `release_status:
   completed`, `metadata_path: store/play/metadata`, and the notes written to
   `changelogs/<versionCode>.txt`. The listing, the release notes, and the
   go-live are one edit commit, which Play sends for review.
7. **`tag`** (custom job, `after` both store jobs, run only if both
   succeeded): pushes git tag `v1.5.0` on the released commit, with the
   notes, plus a GitHub release. It uses the `GH_TOKEN` the issue agents
   already have. The tag is a record only, and nothing triggers on it.
8. **`notify`**: optional, a Slack message with both builds.

The iOS jobs depend only on iOS, and the Android jobs only on Android, so one
store's problem does not block the other.

### 3. `app.config.ts`

```ts
version: process.env.APP_VERSION ?? config.version,
```

`app.json`'s `version` becomes the local-dev fallback (`0.0.0`). Every build
and update gets an `APP_VERSION`.

### 4. Settings shows the update's version

Every production OTA carries its own version, so
`Constants.expoConfig?.version`, which `src/app/(settings)/settings.tsx:36`
already reads, shows the patch the user is actually running (`1.5.2`). Add
the binary from `expo-application` beside it
(`nativeApplicationVersion` / `nativeBuildVersion`), so support sees "1.5.2 ·
binary 1.5.0 (44)". Install it with `npx expo install expo-application`. It is
native, so it ships with the first release after this plan lands.

### 5. Store metadata in the repo

- **iOS:** add `store.config.json` (the EAS Metadata format) and set
  `"metadataPath"` in `eas.json` → `submit.production.ios`. Bootstrap it with
  `eas metadata:pull`.
- **Android:** move `store/play/listing/*` into fastlane `supply`'s layout:

  ```
  store/play/metadata/en-US/
    title.txt                ← app-name.txt
    short_description.txt
    full_description.txt
    changelogs/              ← written per release, not committed
    images/icon.png          ← icon-512.png
    images/featureGraphic.png
    images/phoneScreenshots/01-review.jpg …
  ```

### 6. Fastlane

- `Gemfile` pinning `fastlane`. Custom jobs run `bundle install`.
- `fastlane/Fastfile` with three lanes: `ios prepare_version`,
  `ios submit_review`, and `android release`. They read credentials from the
  environment and never prompt for a login.
- `fastlane/Appfile` sets the bundle ID and package `lol.cloin.expodemo`.

### 7. Credentials (EAS environment `production`)

| Variable | Type | Used by |
|---|---|---|
| `ASC_KEY_ID`, `ASC_ISSUER_ID` | plain | fastlane `app_store_connect_api_key`, EAS Metadata |
| `ASC_API_KEY_P8` | file, secret | same |
| `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` | file, secret | fastlane `supply` |
| `GH_TOKEN` | secret, already set | `tag` job (needs contents: write) |

EAS Submit keeps using its stored credentials. The new variables exist only
because custom jobs cannot read EAS credentials.

### 8. Docs

Update the README's Workflows table, and add a **Releasing** section: "merge
to ship JS. When a main run says *production OTA paused*, run Release."

## Day-to-day flow after this lands

Assumes 1.4.0 is in the stores and production OTAs have reached 1.4.3.

| You do | Preview | Production | Stores |
|---|---|---|---|
| Merge a JS-only change | OTA | OTA as **1.4.4** | — |
| Merge a native change | Build **1.5.0** (61) → TestFlight, Play internal | Paused (logged) | — |
| Merge another native change | Build **1.5.0** (62) | Paused | — |
| Merge JS | OTA to 1.5.0 (62) | Paused. 1.4.x users stay on 1.4.4 | — |
| Run Release | — | Builds **1.5.0** (63) | 1.5.0 in review |
| Merge JS | OTA | OTA as **1.5.1**, reaching 1.5.0 | — |
| Run Release again, no native change | — | Builds **1.5.2** (64), same runtime | 1.5.2 in review |
| Merge JS | OTA | OTA as **1.5.3**, reaching 1.5.0 and 1.5.2 | — |

## Risks and decisions

1. **Production OTA has no gate.** Rollback is `eas update:republish` (or
   `eas update:roll-back-to-embedded`) on `production`. Add a manual
   `rollout.yml` later if a change ever needs a staged rollout.
2. **Store review lag.** OTA updates reach 1.5.0 while it is in review. They
   are compatible, so this is harmless, but a reviewer may see post-release
   JS.
3. **Race on the patch number.** `main` is guarded by `cancel_in_progress`.
   A Release that runs during a `main` OTA could still compute a patch at the
   same moment. Store binaries use a new minor or are rare, and a duplicate
   patch label on an OTA is only cosmetic.
4. **Fingerprint false positives.** A dependency bump that touches native
   files bumps the minor at the next release, even when nothing visible
   changed. That is the right call: it really is a new runtime.
5. **Play production access.** A personal Play developer account needs a
   closed test to have run before it can publish to production. Check this
   before the first release.

## Spike first

1. A build job's job-level `env:` reaches app config evaluation on the
   builder. Fallback: an `after_install_node_modules` hook writes `version`
   into `app.json`, which exists only on the builder.
2. `eas build:list --json` and `eas update:list --json` return the
   `appVersion`, `runtimeVersion` and `message` fields the version script
   needs, and they do so non-interactively with `EXPO_TOKEN`.
3. `eas metadata:push` authenticates with an ASC API key on a runner.
   Fallback: `deliver` pushes the iOS listing from `fastlane/metadata`.
4. `testflight` waits for processing when only `changelog` is set.
   Fallback: poll with fastlane's `app_store_build_number`.

## Build order

1. Spike items 1 and 2.
2. `app-version.mjs`, plus the `app.config.ts` read, plus `expo-application`
   in Settings.
3. `main.yml` (preview and production-OTA legs). Delete `production.yml` and
   `staging.yml`.
4. `release.yml`, iOS end to end with `submit_for_review: false`, then turned
   on.
5. Android path, the `store/play/metadata` move, and `releaseStatus: draft`.
6. `tag` job and README.
