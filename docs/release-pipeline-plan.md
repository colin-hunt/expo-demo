# Plan: tag-driven store releases, OTA everything else

Status: proposal. Nothing in `.eas/workflows/` changes in this PR.

## The model in one paragraph

Merging to `main` ships. Every merge builds or updates **preview** (TestFlight
and Play internal), and also publishes an OTA update to **production** for
every store build whose native layer still matches. When a merge changes the
native layer, production stops getting updates from `main` until someone
decides to release: they push a tag such as `v1.9.9`. The tag builds the
production binary with marketing version `1.9.9`, submits it to both stores,
pushes the store listing, and sends it for review. From then on `main` OTAs to
that build again, until the next native change.

```
PR push            ──► dev client (reuse or build) + update on the PR branch       (unchanged)

push to main       ──► fingerprint (production env)
                       ├─ preview:    matching preview build? ── yes ─► OTA "preview"
                       │                                       └─ no ──► build ─► TestFlight / Play internal
                       ├─ production: matching production build? ─ yes ─► OTA "production"
                       │                                         └─ no ──► nothing (wait for a tag)
                       └─ web:        deploy --prod

push tag v1.9.9    ──► validate tag ─► build iOS + Android (version 1.9.9)
                       ├─ iOS:     upload ─► wait for processing ─► fastlane: create/select
                       │           ASC version 1.9.9, attach build ─► EAS Metadata push
                       │           ─► fastlane: submit for review
                       └─ Android: eas submit (production track, draft) ─► fastlane supply:
                                   listing + screenshots + release notes, then release ─► review
```

## Why this works with the fingerprint runtime

`runtimeVersion` uses the `fingerprint` policy, and `@expo/fingerprint`'s
default preset skips `ExpoConfigVersions` (checked in
`node_modules/@expo/fingerprint/build/Presets.js`). So `version` is **not** part
of the fingerprint:

- A `v1.9.9` build and the commit on `main` after it hash the same, as long as
  native code did not change. `main`'s production OTA lands on the 1.9.9 store
  build with no extra wiring.
- Two store versions with the same native layer (say `v1.9.9` and a
  metadata-only `v1.9.10`) share one runtime, and both get the OTA.
- Setting the version from the tag does not change the hash, so the release
  workflow's fingerprint, the build's fingerprint, and `main`'s fingerprint
  all agree.

`buildNumber` / `versionCode` keep coming from `appVersionSource: remote` with
`autoIncrement`, which is already set.

## What changes

### 1. `.eas/workflows/main.yml` (replaces `production.yml` and `staging.yml`)

Trigger: `push` to `main`. One fingerprint job (`environment: production`,
`APP_VARIANT: production`). Both the `preview` and `production` profiles
resolve to the production identity, so one hash serves both legs.

**Preview leg**: today's `staging.yml`, moved to `main`:

- `get-build` with `profile: preview`, `channel: preview`, `distribution: store`.
- Found → `update` on `channel: preview`.
- Not found → `build` with `profile: preview` → `testflight` (changelog
  "PREVIEW, do not submit for review", internal group) and `submit` with the
  `preview` profile (Play internal).

**Production leg**: OTA only, never builds:

- `get-build` with `profile: production`, `channel: production`,
  `distribution: store`, `wait_for_in_progress: true`. The last flag matters
  when a merge lands while a tag build for the same fingerprint is still
  running: the merge waits for that build and then updates it, and the update
  is not skipped.
- Found → `update` on `channel: production`. No `rollout_percentage`, same as
  today, so it never takes the branch lock.
- Not found → nothing. A `doc` job logs "native changed since the last
  release; production OTA paused until the next `v*` tag", so the skip shows
  up in the run instead of failing silently.

**Web**: `deploy --prod` stays on `main`. Web has no runtime to wait on, and
"main is production" should hold there too. If you want web tied to the store
release instead, move this job to the tag workflow.

**Concurrency**: `cancel_in_progress: true`. No job in this workflow waits on
a human any more.

Retire the `staging` branch and `staging.yml`. If the branch is still wanted
for risky work, it can keep a preview-only copy of the preview leg.

### 2. `.eas/workflows/release.yml` (new)

Trigger:

```yaml
on:
  push:
    tags: ['v*']
```

Jobs:

1. **`version`** (custom job, Linux). It reads the tag from
   `github.ref_name`, strips the leading `v`, and checks it against
   `^\d+\.\d+\.\d+$`, failing the run otherwise. It also checks that the
   tagged commit is reachable from `origin/main`, so a tag on an unmerged
   branch never ships. Outputs: `version`, plus `release_notes` taken from the
   annotated tag message (`git tag -l --format='%(contents)' "$TAG"`), falling
   back to "Bug fixes and improvements." Uses `git fetch --tags`, because the
   checkout may be shallow.
2. **`build_ios` / `build_android`**: `type: build`, `profile: production`,
   `env: { APP_VERSION: ${{ needs.version.outputs.version }} }`, message
   `release v1.9.9`. These always build, even when a production build with
   this fingerprint already exists, because a new marketing version needs a
   new binary.
3. **`testflight_ios`**: `type: testflight` with `build_id`, an internal
   group, and `changelog: release_notes`. This job is chosen over plain
   `submit` because, with a changelog set, it waits for App Store Connect
   processing (`wait_processing_timeout_seconds`). The review step cannot
   select a build that is still processing.
4. **`asc_release`** (custom job, `runs_on: macos-*`, where fastlane is on
   the image). Steps:
   1. `bundle exec fastlane ios prepare_version version:1.9.9 build:<app_build_version>`
      runs `deliver` with `app_version`, `build_number`,
      `skip_binary_upload`, `skip_metadata`, `skip_screenshots`, and
      `submit_for_review: false`. It creates the 1.9.9 App Store version if
      it is missing and attaches the build. It also writes the "What's New"
      text from `release_notes`.
   2. `npx eas-cli metadata:push` (with `APP_VERSION` set, so the store
      config targets 1.9.9) pushes `store.config.json`: description,
      keywords, screenshots, privacy, review info.
   3. `bundle exec fastlane ios submit_review version:1.9.9 build:<n>` runs
      `deliver` with `submit_for_review: true`, `automatic_release: true`,
      `submission_information` (export compliance is already answered by
      `ITSAppUsesNonExemptEncryption: false`), `force: true`, and
      `run_precheck_before_submit: false`.
5. **`submit_android`**: `type: submit`, `profile: production`. Its
   `eas.json` submit profile gains `"releaseStatus": "draft"`, so the AAB
   lands on the production track without being sent for review.
6. **`play_release`** (custom job). `bundle exec fastlane android release version_code:<n>`
   runs `supply` with `skip_upload_aab`, `track: production`,
   `version_code`, `release_status: completed`, `metadata_path:
   store/play/metadata`, and a changelog for `<versionCode>.txt` written from
   `release_notes`. The listing, the screenshots, the release notes, and the
   go-live all happen in one edit commit, which Play sends for review.
7. **`notify`**: optional. A `slack` or `github-comment` job with links to
   both builds, run with `after:` so it still fires on failure.

Steps 4 and 6 depend only on their own platform, so one store's problem does
not block the other.

### 3. `app.config.ts`

```ts
version: process.env.APP_VERSION ?? config.version,
```

`app.json`'s `version` becomes a placeholder (`0.0.0`) and is never shipped,
because every store build gets an `APP_VERSION`.

### 4. Preview builds need a version too

There is a trap here. Preview builds go to the **same** App Store Connect app
(`preview` extends `production`). Once 1.9.9 is released, App Store Connect
closes the 1.9.9 train and rejects any further 1.9.9 upload. So a preview build
cannot fall back to `app.json`'s placeholder, and it cannot reuse the last tag's
number either.

`main.yml` gets the same `version` custom job, in "derive" mode: it takes the
latest `v*` tag and bumps the patch (`v1.9.9` → `1.9.10`), then passes that to
the preview build as `APP_VERSION`. If the real next release is `1.10.0`,
nothing breaks: the 1.9.10 train was simply never released. Shared script:
`.eas/scripts/app-version.mjs` with `--from-tag` and `--next-patch` modes.

### 5. Settings shows the wrong version after an OTA

`src/app/(settings)/settings.tsx:36` reads `Constants.expoConfig?.version`.
After an OTA, that is the version in the **update's** manifest, which `main`
publishes without an `APP_VERSION`. A 1.9.9 install would show `0.0.0`. The fix
is to read the binary's version with `expo-application`
(`nativeApplicationVersion` / `nativeBuildVersion`). Install it with
`npx expo install expo-application`. It is a native change, so it ships with
the first tag after this plan lands, and the plan expects that.

### 6. Store metadata in the repo

- **iOS:** add `store.config.json`, the EAS Metadata format, and set
  `"metadataPath"` in `eas.json` → `submit.production.ios`. Bootstrap it once
  with `eas metadata:pull` from the current App Store Connect listing.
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

  Bootstrap or check it once with `fastlane supply init`.

### 7. Fastlane

- `Gemfile` pinning `fastlane`. Custom jobs run `bundle install`, so the
  version does not drift with the runner image.
- `fastlane/Fastfile` with three lanes: `ios prepare_version`,
  `ios submit_review`, and `android release`. They are thin wrappers around
  `deliver` and `supply` that read credentials from the environment and do no
  interactive login.
- `fastlane/Appfile` sets the bundle ID `lol.cloin.expodemo` and the package
  `lol.cloin.expodemo`.

### 8. Credentials (EAS environment `production`)

| Variable | Type | Used by |
|---|---|---|
| `ASC_KEY_ID`, `ASC_ISSUER_ID` | plain | fastlane `app_store_connect_api_key`, EAS Metadata |
| `ASC_API_KEY_P8` | file, secret | same |
| `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` | file, secret | fastlane `supply` |

EAS Submit keeps using the ASC key and Google service account that are already
stored in EAS credentials. The new variables exist only because custom jobs
cannot read EAS credentials. The same key can back both.

### 9. Docs

Update the README's Workflows table and the variants section. Add a short
**Releasing** section: "merge to ship JS; when the main run says *production
OTA paused*, tag `vX.Y.Z` with release notes as the tag message."

## Day-to-day flow after this lands

| You do | What happens |
|---|---|
| Push to a PR | Dev client preview, as now |
| Merge JS-only change | Preview OTA + production OTA + web deploy |
| Merge a native change | Preview build → TestFlight/Play internal. Production OTA paused (logged) |
| More JS merges after that | Preview OTA to the new preview build. Production still paused: those users are on the old runtime |
| `git tag -a v1.10.0 -m "Notes…" && git push --tags` | Store builds at 1.10.0 → both stores, with listing, in review |
| Merges after the tag | OTA to the 1.10.0 build. Users still on 1.9.x keep the last update they got |

## Risks and decisions to confirm

1. **Production OTA has no gate.** That is the point of the design, but
   rollback has to be fast. Document `eas update:republish` (or
   `eas update:roll-back-to-embedded`) on `production`. Optionally add a
   manual `rollout.yml` for the rare change that needs a staged rollout.
2. **Store review lag.** OTAs reach the 1.10.0 build while it sits in review.
   The JS on `main` is still compatible, so this is harmless. It does mean a
   reviewer can see post-tag JS.
3. **Play production access.** A personal Play developer account needs a
   closed test to have run before it can publish to production. Check that
   this app has production access before the first tag.
4. **Unmerged native work.** Any tag on `main` ships everything up to that
   commit. There is no cherry-picked release branch, which fits "full auto".
   Hotfixing a native bug while `main` holds unreleased native work means
   tagging from a branch, and that needs the `version` job's ancestry check
   relaxed. Leave it strict until that need shows up.
5. **Re-tagging.** Deleting and re-pushing a tag reruns the release. The
   build number auto-increments, so the uploads do not collide, but App Store
   Connect may already hold the version "Waiting for Review".
   `submit_review` should cancel the old submission first
   (`deliver` `reject_if_possible: true`).

## Spike first (verify before writing the workflows)

1. A build job's job-level `env:` reaches app config evaluation on the
   builder. The pre-packaged docs show `env` beside `params`, but only for
   variables that are already in `eas.json`. If it does not, the fallback is
   an `after_install_node_modules` hook that writes `version` into `app.json`.
2. `github.ref_name` is `v1.9.9` (and not `refs/tags/v1.9.9`) on a tag push.
   The docs show this only for branch pushes.
3. `eas metadata:push` authenticates non-interactively with an ASC API key
   on a runner. EAS Metadata is beta. If it cannot, `deliver` pushes the iOS
   listing too, from `fastlane/metadata`, and EAS Metadata drops out.
4. `testflight`'s wait-for-processing applies when only `changelog` is set.
   If not, step 4.1 polls with fastlane's `app_store_build_number` until the
   build appears.

## Build order

1. Spike items 1 and 2 (an hour, on a throwaway tag).
2. Ship `expo-application` and the `app.config.ts` `APP_VERSION` read. This
   is native, so it rides the next build.
3. `main.yml` with the preview and production-OTA legs. Delete
   `production.yml` and `staging.yml`.
4. `release.yml`, iOS path end to end with `submit_for_review: false`, then
   turned on.
5. Android path, `store/play/metadata` move, `releaseStatus: draft`.
6. README.
