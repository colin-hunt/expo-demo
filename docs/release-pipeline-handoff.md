# Handoff: implement the release pipeline

You are implementing the plan in `docs/release-pipeline-plan.md`. It is the
spec: read all of it before you start. Also read `AGENTS.md`, `README.md`,
`eas.json`, `app.json`, `app.config.ts`, and every file in `.eas/workflows/`,
especially `pr-previews.yml`, `staging.yml` and `production.yml`. The new
workflows reuse their patterns and comments.

Read the EAS Workflows docs for this SDK before writing YAML. The syntax and
the pre-packaged job params are listed at
https://docs.expo.dev/eas/workflows/syntax/ and
https://docs.expo.dev/eas/workflows/pre-packaged-jobs/. Do not guess a param
that is not in those pages.

## Decisions already made (do not reopen)

- Runtime policy stays `fingerprint`. The version is a label only.
- Versions are automatic. Major is manual (the `major` input on Release).
  Minor goes up by one per **store release** that ships a new runtime, not per
  fingerprint change. Patch goes up by one per production publish on a
  runtime: an OTA update or a same-runtime store re-release.
- Version state is read from EAS (store builds and production update
  messages prefixed `vX.Y.Z:`). Nothing is committed back to the repo.
- `main` builds or OTAs preview, and OTAs production when a store build
  matches. It never builds production.
- Release is a manual `workflow_dispatch` on `main`. It writes the `vX.Y.Z`
  git tag afterwards as a record.
- Production OTA has no approval gate. Web deploys from `main`. The `staging`
  branch and `staging.yml` are retired.
- EAS for builds, submits, updates and iOS metadata. Fastlane `deliver`
  creates and selects the App Store version and submits for review.
  Fastlane `supply` handles the Play listing and release notes and the
  go-live.

## Order of work

### Phase 0: spike (do this first; it decides two fallbacks)

1. **Does a build job's job-level `env:` reach app config?** Push a
   throwaway branch with a workflow that runs one cheap `build` job
   (`profile: preview-simulator`, `platform: ios`) with `env: APP_VERSION:
   9.9.9`, after the `app.config.ts` change below. Then check the job's
   `app_version` output. If it is not `9.9.9`, use the fallback from the
   plan: an `after_install_node_modules` step that writes `version` into
   `app.json` on the builder.
2. **Does the CLI return the fields the version script reads?** Run
   `eas build:list` and `eas update:list` with `--json --non-interactive`.
   Confirm they return `appVersion`, `runtimeVersion` and the update
   `message`. Record the real field names in the script.
3. Delete the throwaway branch and workflow when done. Record what you found
   in the PR description.

### Phase 1, PR A: version plumbing (app code)

- `app.config.ts`: `version: process.env.APP_VERSION ?? config.version`.
  Set `app.json` `version` to `0.0.0`.
- `.eas/scripts/app-version.mjs`: modes `preview-build`, `production-update`
  and `release`, with the inputs and outputs described in the plan's "How
  the version is worked out" section. Keep the rules in a pure function and
  add a small test for it (any lightweight runner, or `node --test`). It must
  cover: no store build yet (seed 1.0.0); new runtime gives the next minor
  `.0`; same runtime gives the patch after the highest used; two native
  changes before a release share one minor; `major` resets to `X.0.0`; only
  one platform's fingerprint changed.
- Settings: show the running version (`Constants.expoConfig?.version`) and
  the binary from `expo-application`
  (`nativeApplicationVersion`/`nativeBuildVersion`). Install it with
  `npx expo install expo-application`. Both return `null` on web, so web
  shows the config version alone. It must work on iOS, Android and web.

### Phase 2, PR B: `main.yml`

- Write `.eas/workflows/main.yml` per the plan. Delete `production.yml` and
  `staging.yml` in the same PR.
- Keep the `preview` and `production` profiles separate in `get-build`. The
  comment at the top of `staging.yml` explains why. Carry that comment over.
- The production leg's `version` job runs after `get-build`. Production
  update messages start with `v<version>:`.
- Validate with `npx eas-cli workflow:validate .eas/workflows/main.yml`, if
  this CLI version has it.

### Phase 3, PR C: `release.yml`, fastlane, store metadata

- `Gemfile`, `fastlane/Appfile`, and `fastlane/Fastfile` with the three lanes
  from the plan. The lanes authenticate with `app_store_connect_api_key` and
  the Play service account file from environment variables. Never prompt.
- Move `store/play/listing/*` into `store/play/metadata/en-US/` in `supply`'s
  layout, using `git mv`.
- Add `store.config.json` and set `metadataPath` in `eas.json`. If you cannot
  run `eas metadata:pull`, write a minimal valid file from the Play listing
  text and say so in the PR.
- Add `"releaseStatus": "draft"` to `submit.production.android`.
- Ship `release.yml` with `submit_for_review: false` in the iOS lane and
  `release_status: draft` in the Android lane, behind a boolean input
  `submit_for_review` that defaults to `false`. The first live submission is
  the owner's call, not yours.
- README: update the Workflows table and add the Releasing section.

## Hard limits

- **Never** run `release.yml` or any workflow that submits to the App Store or
  Google Play. **Never** run `eas submit`, `eas metadata:push`, or a fastlane
  lane against the real apps. Never publish an update to the `production`
  channel.
- Do not push to `main`, merge PRs, or delete the remote `staging` branch.
  Open PRs against `main` and stop.
- Do not create or change EAS environment variables or secrets. List the
  ones the owner must add (the plan's Credentials table) in PR C's
  description.
- Builds cost money. Phase 0 needs at most one or two builds. Do not trigger
  more without a reason you can state in the PR.

## Before each PR

```bash
npx tsc --noEmit
npm run lint
```

Plus the version script's tests. Each PR description says what you verified
and how, what you could not verify (anything that needs store credentials),
and any place you departed from the plan, with the reason.
