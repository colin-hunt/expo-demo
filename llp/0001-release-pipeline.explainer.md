# LLP 0001: Release Pipeline

**Type:** Explainer
**Status:** Draft
**Systems:** Release, CI
**Author:** Colin Hunt / Claude
**Date:** 2026-10-28
**Related:** LLP 0000

## Summary

How a change gets from a pull request to users, and how to fix a version that is already live. Each rule below was confirmed by Colin Hunt on 2026-10-28. How to run each step, and the secrets it needs, are in [`README.md`](../README.md) §Workflows and §Releasing. The workflow files carry no comments beyond a pointer here; the reasons behind their shape are in §Why the workflow files look the way they do.

This document replaces `docs/release-pipeline-plan.md` and `docs/release-pipeline-handoff.md`, deleted on 2026-10-28. Git history keeps them.

## Pull requests

- Every push to a PR that changes app code gives installable previews for iOS, Android, and the iOS simulator. The links are posted on the PR. (`pr-previews.yml`) [confirmed] (Colin Hunt, 2026-10-28)
- A reviewer can ask for more: `/preview` gives a simulator in the browser, and `/prove-it` has an agent test the PR on a simulator and post a proof page. (`pr-preview-simulator.yml`, `prove-it.yml`) [confirmed] (Colin Hunt, 2026-10-28)
- Issues are worked by one agent, started by the `ready` label; its PRs come through the same path as anyone's. LLP 0002. [confirmed] (Colin Hunt, 2026-11-09)
- A PR labeled `explore` gets an [Expo Explore](https://github.com/expo/explore) visual review: the screens it changes, before and after, on iOS and Android, posted as a PR comment. Explore runs only on labeled PRs, never on every PR or every merge. (`.github/workflows/explore-review.yml`, `.expo-explore/config.yaml`) [confirmed] (Colin Hunt, 2026-11-04)

## Tests

- Today no checks run on PRs. Each person runs `npx tsc --noEmit` and `npm run lint` by hand. [confirmed] (Colin Hunt, 2026-10-28)
- When tests are added, they must run on every PR, and a failure must block the merge. This is a goal, not the current state. [confirmed] (Colin Hunt, 2026-10-28)

## Merge to main

Merging to `main` ships. There is no manual step. Every merge does two things, so one merge can send two updates: one to preview, one to production. (`main.yml`) [confirmed] (Colin Hunt, 2026-10-28)

1. **Every merge updates preview.** If the native code is unchanged, the JavaScript goes over the air to the `preview` channel. If the native code changed, a new preview build goes to TestFlight and Play internal testing. [confirmed] (Colin Hunt, 2026-10-28)
2. **Every merge updates production if it can, or says that it cannot.** If a store build can run the new JavaScript, it goes over the air on the `production` channel to all store users at once (100%, no staged rollout). If the native code changed, production gets nothing, and the run reports "Production OTA paused" to say that a store release is needed. [confirmed] (Colin Hunt, 2026-10-28)

A merge never builds a store binary; only a release does. [confirmed] (Colin Hunt, 2026-10-28) A merge that changes what the web export reads also deploys the website, from its own workflow, `main-deploy-web.yml`. [confirmed] (Colin Hunt, 2026-11-30)

## Releases

- A store release is started by hand, when a merge reports that production is paused. (`release.yml`) [confirmed] (Colin Hunt, 2026-10-28)
- By default, a release leaves both stores as drafts. The maintainer chooses when it goes to review (`submit_for_review`). [confirmed] (Colin Hunt, 2026-10-28)
- The release workflow creates the tag `vX.Y.Z`. Running the release is cutting the release; nobody pushes a tag by hand, and nothing runs when a tag is created. [confirmed] (Colin Hunt, 2026-10-28)

## Hotfixes

- To fix a version that `main` has moved past, create a `release/X.Y.x` branch from its tag. Fix on `main` first, then cherry-pick the fix to the branch. [confirmed] (Colin Hunt, 2026-10-28)
- A JavaScript fix pushed to that branch goes over the air only to users of that version (`hotfix.yml`). A native fix needs a release run from the branch. [confirmed] (Colin Hunt, 2026-10-28)

## Versions

- Nobody picks version numbers. A release with native changes increases the minor number. Each over-the-air update to production increases the patch number. (`.eas/scripts/app-version.mjs`) [confirmed] (Colin Hunt, 2026-10-28)
- To roll back a bad update, republish the previous one (`eas update:republish`). [confirmed] (Colin Hunt, 2026-10-28)

## Agent limits

- Agents never start a store release or publish to production unless the maintainer asks. [confirmed] (Colin Hunt, 2026-10-28)

## Why the workflow files look the way they do

Moved here from the comments in `.eas/workflows/` on 2026-11-10, so the files stay short. Each item is what the file does and why; none of it is new. [observed]

### Merge workflow

`main.yml`. Two legs, on every push to `main`.

- It never builds a production binary. Only the release workflow does.
- The `preview` build profile extends `production` and overrides only the channel. It produces the same bundle identifier, the same app config and so the same fingerprint as a release build. Testers run the binary that ships. The profile name exists so `get-build` can tell the TestFlight binary from a store release. Without it the production leg would match the binary the preview leg sent to TestFlight, decide a release was done, and publish an update nothing in the store could run.
- The fingerprint job's `environment` and inline `env` must match the production build profile in `eas.json`, or the hash differs from the existing builds. One hash serves both legs.
- One version for both platforms. A new runtime (the fingerprint differs from the latest store build on either platform) gets the next minor, so unreleased native work previews as the version the release will ship. The released runtime gets the next patch, so TestFlight never sees a version App Store Connect has already closed. Job-level `env` reaches the app config on the builder, which is how `APP_VERSION` gets in.
- Every update message on `production` starts with `vX.Y.Z:` so `app-version.mjs` can read the patches back. A workflow `env` value cannot be empty, so `none` stands for "no match" and the script treats that platform as unmatched.
- No staged rollouts. A rollout below 100% locks the branch: EAS rejects every further publish for that runtime until the rollout is set to 100% or deleted. `rollout_percentage` is omitted, which publishes a plain update with no rollout record to unwind. A staged rollout, if ever wanted, is a separate manual workflow.
- A new merge cancels a run still in progress for an older commit, so two quick merges never work out the same patch number.
- The production lookups set `wait_for_in_progress`. A merge that lands while a release build for the same fingerprint is running waits for it and updates it, instead of deciding production is paused. The version job runs after both lookups so it sees the newest store build.
- "Production OTA paused" is a doc job so the skip shows in the run instead of failing silently.
- Preview updates are decided per platform. If only iOS needed a rebuild, Android testers still get the new JavaScript. An update carries the version of the build it lands on, so Settings keeps showing it.
- Google Play allows one open edit per app. This workflow submits the package to the internal track and the release workflow submits the same package to the production track. When both submit in the same minute one edit replaces the other and the first fails with "This edit has expired". EAS has no cross-workflow concurrency group, so the submit is retried once after the other has had time to commit (#84).
- `EXPO_TOKEN` is on the version job for `eas build:list` and `eas update:list`. `eas-cli` evaluates `app.config.ts` to find the project, which needs the config plugins installed, so the job runs `npm ci` first.
- The submit profile, not the build profile, supplies the `ascAppId`.

### Web workflow

`main-deploy-web.yml`. A push to `main` that changes a file the web export reads: `src/`, `assets/`, `public/`, `app.json`, `app.config.ts`, `metro.config.js`, `tsconfig.json`, `package.json` or `package-lock.json`. Markdown files never trigger it. [observed]

- It is one `deploy` job: install, export and deploy to production. The web has no binary and no runtime, so it needs no fingerprint, no `get-build` and no version job. [confirmed] (Colin Hunt, 2026-11-30)
- It sets no `APP_VERSION`, so Settings on the web shows `app.json`'s `0.0.0`. The deployment in EAS names the commit. [observed]
- A change to an environment variable in the `production` EAS environment does not trigger it, and a failed deploy stays failed until the next merge that changes a web file. In both cases run it by hand: `npx eas-cli workflow:run .eas/workflows/main-deploy-web.yml --ref main`. [observed]

### Release workflow

`release.yml`. Started by hand.

- It always builds both platforms, even when a store build with this fingerprint exists: a new store version needs a new binary. Build numbers auto-increment in EAS.
- iOS uses the `testflight` job, not `submit`. With a changelog set it waits for App Store Connect to finish processing the build, and the review step cannot select a build that is still processing. Then fastlane creates the App Store version, EAS Metadata pushes the listing and "What's New", and fastlane selects the build and submits it when `submit_for_review` is on.
- Android: the `production` submit profile in `eas.json` has `releaseStatus: draft`, so the AAB lands on the production track without going live. `supply` then writes the listing and the notes and sets the status, one edit that Play reviews. The same one-open-edit retry as the merge workflow applies.
- `replace_pending` is for the days between a release and Apple's review. The run reuses the latest store version number with a higher build number, `deliver` cancels the waiting submission (`reject_if_possible`) and submits the new build, and the Play draft is replaced. The version job asks App Store Connect first and never reuses a version that already went live; it takes the next number and says so in the summary.
- Each store's jobs depend only on their own platform, so one store's problem does not block the other. Custom jobs run on macOS, where fastlane and Ruby are on the image; `bundle install` pins the fastlane version from the Gemfile.
- A boolean expression in `env` fails validation; `toJSON` turns it into the string `true` or `false`.
- Needed in the `production` EAS environment: `EXPO_TOKEN`; `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_API_KEY_P8` (file); `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` (file); `GH_TOKEN` with `contents: write`, and `GITHUB_REPO`. EAS Build and EAS Submit keep using the credentials stored in EAS; the variables exist because custom jobs cannot read those.
- The GitHub release `vX.Y.Z` on the commit is a record. Nothing triggers on the tag.

### Hotfix workflow

`hotfix.yml`. Every push to a branch named `release/<major>.<minor>.x`. Feature branches under `release/` do not match.

- The branch is created lazily, from the release tag, when the first hotfix is needed: `git switch -c release/1.1.x v1.1.0`. Land the fix on `main` first, then cherry-pick it. The second hotfix starts from the branch, not the tag, so the first is never lost.
- It is the merge workflow's production leg and nothing else: no preview, no web, no build. The fingerprint of the branch commit finds the store builds for that runtime, and the JavaScript goes to them as the next patch on that runtime (1.1.2 to 1.1.3), whatever `main` is at. `app-version.mjs` counts patches per runtime, so the two lines never collide.
- A native hotfix cannot go over the air. Run the release workflow from the branch; the store needs a version above everything it already has, so the script numbers that release after the latest store build, not after the branch.
- A branch whose native layer never shipped has nothing to hotfix. The run says "No store build matches this branch" in a doc job instead of failing silently.

### Main deploy (mobile) workflow

`main-deploy-mobile.yml`. Every push to `main`. It is to replace `main.yml`, which is deleted once this file covers everything it does; `release.yml` and `hotfix.yml` stay (`hotfix.yml` for demos). [confirmed] (Colin Hunt, 2026-12-01)

- Every merge ships to production on each platform, by an over-the-air update or by a new binary. There is no "paused" state and no manual release step. [confirmed] (Colin Hunt, 2026-12-01)
- Each platform compares this commit's fingerprint with the newest finished `production` store build (`get-build` with no fingerprint filter). Equal: an update on the `production` channel. Different, or no build: a new binary. [confirmed] (Colin Hunt, 2026-12-01)
- An update never changes the version: it carries the `app_version` of the store build it lands on. A new binary takes the higher of the two platforms' store versions with the minor bumped (1.6.x to 1.7.0), or 1.0.0 when neither platform has a store build, so the platforms stay on one version line. "Next Version" is shell only, with no API calls. [confirmed] (Colin Hunt, 2026-12-01)
- iOS: build, then the `testflight` job with a changelog, because it waits until App Store Connect has processed the build and the review step cannot select a build that is still processing (as in the release workflow). Then "Send for Review" runs four steps, in this order. [observed]
  1. `fastlane ios pull_from_review version:X` cancels a review submission that is waiting for review, in review or has unresolved issues, so its version becomes editable, and waits up to 15 minutes until no submission is in those states or `CANCELING`. It refuses to cancel a version that is not older than X, so a re-run of an old run cannot withdraw a newer submission. It calls Spaceship directly instead of `deliver`'s `reject_if_possible`: `deliver` renames the editable version before it rejects, a version waiting for review counts as editable (fastlane 2.240.1 `Runner#run`, `App#get_edit_app_store_version`), and its wait ignores `CANCELING`. [observed]
  2. `fastlane ios prepare_version` makes version X exist: `App#ensure_version!` renames the editable version to X if there is one, or creates X when the previous version is live. [observed]
  3. `eas metadata:push` writes the listing and the default What's New on X. It also sets automatic release (`store.config.json`, `release.automaticRelease`); `deliver`'s own `automatic_release` has no effect with `skip_metadata`. [observed]
  4. `fastlane ios submit_review` selects the new build and submits it for review.
- Android: build, then `submit` with the `production` submit profile. Open: that profile sets `releaseStatus: draft`, which the release workflow needs (its Play job turns the draft into a release, or keeps it a draft). Until this is decided, the AAB from this workflow lands on the production track as a draft and does not go live. [observed]
- Runs queue and are never cancelled: `cancel_in_progress: false` with the default `queue: single`, so a run in progress always finishes. Waiting runs are coalesced: EAS cancels a waiting run when a newer one arrives, and the newer run contains its commits. [observed]
- A binary from this workflow gets no `vX.Y.Z` tag or GitHub release (only the release workflow makes those). The commit a store build came from is its `git_commit_hash` in EAS (`eas build:list`). [observed]

### Simulator of main

`main-simulator-preview.yml`. Every push to `main`. It keeps an iOS simulator build for internal use that always runs `main`'s code, so anyone can pull it down and load `main`. [confirmed] (Colin Hunt, 2026-11-30) It was `main-simulator.yml` before 2026-11-30. [observed]

- The `preview-simulator` profile sets `APP_VARIANT=preview`, the `.preview` bundle identifier. That is a different app config, so a different fingerprint and runtime from the TestFlight and Play builds. Its own fingerprint job (`environment: preview`, `APP_VARIANT=preview`) finds the matching simulator build. The merge workflow's other updates on `preview` cannot run on this build, so it gets updates of its own on the same channel; EAS picks the update whose runtime matches each binary.
- This is the build the `/preview` command repacks (LLP 0003), so a merge that changes native code saves the next `/preview` a full build.
- The simulator build carries no worked-out version label, so it needs no production fingerprint and no version job. [confirmed] (Colin Hunt, 2026-11-30) Neither the build nor its updates set `APP_VERSION` or a `message`, so both show `app.json`'s `0.0.0` and EAS labels them with the commit message. [confirmed] (Colin Hunt, 2026-12-01)
- `wait_for_in_progress` makes a merge that lands during a simulator build wait for it and update it, instead of starting a duplicate.

