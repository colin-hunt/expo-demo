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

Merging to `main` ships to production on both platforms together. There is no manual step and no separate release. (`main-deploy-mobile.yml`) [confirmed] (Colin Hunt, 2026-12-01)

1. **Native unchanged on both: an update.** If the newest store build of each platform has this commit's fingerprint, the JavaScript goes over the air on the `production` channel to all their users at once (100%, no staged rollout). [confirmed] (Colin Hunt, 2026-12-01)
2. **Native changed on either: new binaries for both.** iOS is built, uploaded to TestFlight and submitted to App Review with automatic release; Android is built and released on the Play production track, both at the same version. The commit is tagged `vX.Y.0`. [confirmed] (Colin Hunt, 2026-12-01)

`main` no longer builds preview binaries for TestFlight and Play internal testing, or sends them preview-channel updates: both were dropped with `main.yml` on purpose. [confirmed] (Colin Hunt, 2026-12-01) A merge that changes what the web export reads also deploys the website, from its own workflow, `main-deploy-web.yml`. [confirmed] (Colin Hunt, 2026-11-30)

## Hotfixes

- To fix a version that `main` has moved past, create a `release/X.Y.x` branch from its tag `vX.Y.0`. Fix on `main` first, then cherry-pick the fix to the branch. [confirmed] (Colin Hunt, 2026-10-28)
- A JavaScript fix pushed to that branch goes over the air only to users of that version (`hotfix.yml`). A native fix cannot go over the air; it ships from `main` as a new binary. [confirmed] (Colin Hunt, 2026-12-01)

## Versions

- Nobody picks version numbers. A new binary takes the next minor after the higher of the two platforms' store versions. An update from `main` keeps the version of the store build it lands on. A hotfix update increases the patch number (`.eas/scripts/app-version.mjs`). [confirmed] (Colin Hunt, 2026-12-01)
- To roll back a bad update, republish the previous one (`eas update:republish`). [confirmed] (Colin Hunt, 2026-10-28)

## Agent limits

- Agents never start a store release or publish to production unless the maintainer asks. [confirmed] (Colin Hunt, 2026-10-28)

## Why the workflow files look the way they do

Moved here from the comments in `.eas/workflows/` on 2026-11-10, so the files stay short. Each item is what the file does and why. `main.yml` (the merge workflow with a preview leg) and `release.yml` (the manual release) were deleted on 2026-12-01; git history keeps their reasons. [observed]

### Web workflow

`main-deploy-web.yml`. A push to `main` that changes a file the web export reads: `src/`, `assets/`, `public/`, `app.json`, `app.config.ts`, `metro.config.js`, `tsconfig.json`, `package.json` or `package-lock.json`. Markdown files never trigger it. [observed]

- It is one `deploy` job: install, export and deploy to production. The web has no binary and no runtime, so it needs no fingerprint, no `get-build` and no version job. [confirmed] (Colin Hunt, 2026-11-30)
- It sets no `APP_VERSION`, so Settings on the web shows `app.json`'s `0.0.0`. The deployment in EAS names the commit. [observed]
- A change to an environment variable in the `production` EAS environment does not trigger it, and a failed deploy stays failed until the next merge that changes a web file. In both cases run it by hand: `npx eas-cli workflow:run .eas/workflows/main-deploy-web.yml --ref main`. [observed]

### Hotfix workflow

`hotfix.yml`. Every push to a branch named `release/<major>.<minor>.x`. Feature branches under `release/` do not match.

- The branch is created lazily, from the tag that "Tag Release" put on the binary's commit, when the first hotfix is needed: `git switch -c release/1.2.x v1.2.0`. EAS reads workflow files from the pushed commit, so the tag must contain `hotfix.yml`: every tag from `v1.1.10` on does; an older one needs the file cherry-picked onto the branch first. [observed] Land the fix on `main` first, then cherry-pick it. The second hotfix starts from the branch, not the tag, so the first is never lost.
- It is an over-the-air update and nothing else: no web, no build. The fingerprint of the branch commit finds the store builds for that runtime, and the JavaScript goes to them as the next patch on that runtime (1.1.2 to 1.1.3), whatever `main` is at. `app-version.mjs` counts patches per runtime, so the two lines never collide.
- A native hotfix cannot go over the air. It ships from `main` as a new binary. The run's doc job says how to start a branch from a tag.
- It matches store builds by fingerprint only. When a native change on one platform ships new binaries for both, the other platform's new binary keeps the old runtime, so a hotfix to the older version also reaches it, over JavaScript that `main` sent. [observed]
- A branch whose native layer never shipped has nothing to hotfix. The run says "No store build matches this branch" in a doc job instead of failing silently.

### Main deploy (mobile) workflow

`main-deploy-mobile.yml`. Every push to `main`. It replaced `main.yml` and `release.yml` on 2026-12-01; `hotfix.yml` stays (for demos). [confirmed] (Colin Hunt, 2026-12-01)

- Every merge ships to production, by an over-the-air update or by new binaries. There is no "paused" state and no manual release step. [confirmed] (Colin Hunt, 2026-12-01)
- Each platform compares this commit's fingerprint with its newest finished `production` store build (`get-build` with no fingerprint filter). Both equal: an update on the `production` channel to both. Either different, or no build: new binaries for both, so the two stores always carry the same version from the same commit. [confirmed] (Colin Hunt, 2026-12-01)
- An update never changes the version: it carries the `app_version` of the store build it lands on. New binaries take the higher of the two platforms' store versions with the minor bumped (1.6.x to 1.7.0), or 1.0.0 when neither platform has a store build. "Next Version" is shell only, with no API calls. [confirmed] (Colin Hunt, 2026-12-01)
- iOS: build, then the `testflight` job with a changelog, because it waits until App Store Connect has processed the build and the review step cannot select a build that is still processing. Both stores' submit jobs wait for both builds, so a failed build never sends one platform alone. Then "Send for Review" runs these steps, in this order. [observed]
  1. `fastlane ios pull_from_review version:X` cancels a review submission that is waiting for review, in review or has unresolved issues, so its version becomes editable, and waits up to 15 minutes until no submission is in those states or `CANCELING`. It refuses to cancel a version that is not older than X, so a re-run of an old run cannot withdraw a newer submission. It calls Spaceship directly instead of `deliver`'s `reject_if_possible`: `deliver` renames the editable version before it rejects, a version waiting for review counts as editable (fastlane 2.240.1 `Runner#run`, `App#get_edit_app_store_version`), and its wait ignores `CANCELING`. [observed]
  2. `fastlane ios prepare_version` makes version X exist: `App#ensure_version!` renames the editable version to X if there is one, or creates X when the previous version is live. Then `fastlane ios upload_screenshots` replaces its screenshots with `fastlane/screenshots`. [observed]
  3. `eas metadata:push` writes the listing and the default What's New on X. It also sets automatic release (`store.config.json`, `release.automaticRelease`); `deliver`'s own `automatic_release` has no effect with `skip_metadata`. [observed]
     - eas-cli logs a failed validation or upload and still exits 0: `metadata:push` hands every metadata error to `handleMetadataError`, which only logs it (eas-cli 27.11.0, `commands/metadata/push.ts`, `metadata/errors.ts`). [observed] (source, and run `01a232f3` on 2026-12-01, where the age-rating push failed and the step passed) So the step passes only when the output has eas-cli's success line, "Store configuration is synced with the app stores". A check for error messages would miss some: a config validation error prints "Metadata store config errors found". [observed] (eas-cli 27.11.0 `metadata/config/resolve.ts`)
     - The age rating is not pushed: `store.config.js` drops the pulled `advisory`. Colin answers it by hand in App Store Connect. [confirmed] (Colin Hunt, 2026-12-02) The reason: EAS Metadata 27.11.0 has no field for Apple's newer required `socialMedia` answer, and App Store Connect rejects an age-rating update without it. [observed] (run `01a232f3`: "You must provide a value for the attribute 'socialMedia'"; eas-cli `metadata/apple/config/reader.ts`)
     - Screenshots are not pushed by EAS Metadata either: `store.config.js` drops any pulled `screenshots` and `previews`, so a refreshed `store.config.json` cannot make EAS Metadata delete a screenshot that fastlane uploaded in step 2. [observed] (eas-cli 27.11.0 `metadata/apple/tasks/screenshots.ts` syncs the set to the config's list)
  4. `fastlane ios submit_review` selects the new build and submits it for review.
  A review submission left in READY_FOR_REVIEW with items (a final submit that failed half way) blocks step 4; clear it in App Store Connect by hand and re-run. [confirmed] (Colin Hunt, 2026-12-01)
- Android: build, then `submit` with the `production` submit profile, which sets track `production` and `releaseStatus: completed`, so the binary goes live with no custom Play job. The Play listing (`store/play/metadata`) and per-release notes are no longer pushed. [confirmed] (Colin Hunt, 2026-12-01)
- "Tag Release" makes the GitHub release `vX.Y.0` on the commit (`.eas/scripts/github-release.mjs`, idempotent), after both platforms' binaries were submitted. If one submit fails, re-running the failed job runs Tag Release again. The tag is where a `release/X.Y.x` hotfix branch starts. [confirmed] (Colin Hunt, 2026-12-01)
- A binary that built but failed TestFlight, review or the Play submit still counts as the newest store build: the next merge only updates it. Re-run the failed jobs. [observed]
- A run in progress is never cancelled, and only the newest waiting run is kept: `cancel_in_progress: false` with the default `queue: single`. The newest run contains the commits of the runs it replaced. [confirmed] (Colin Hunt, 2026-12-01)

### Simulator of main

`main-simulator-preview.yml`. Every push to `main`. It keeps an iOS simulator build for internal use that always runs `main`'s code, so anyone can pull it down and load `main`. [confirmed] (Colin Hunt, 2026-11-30) It was `main-simulator.yml` before 2026-11-30. [observed]

- The `preview-simulator` profile sets `APP_VARIANT=preview`, the `.preview` bundle identifier. That is a different app config, so a different fingerprint and runtime from the TestFlight and Play builds. Its own fingerprint job (`environment: preview`, `APP_VARIANT=preview`) finds the matching simulator build. It gets updates of its own on the `preview` channel; EAS picks the update whose runtime matches each binary.
- This is the build the `/preview` command repacks (LLP 0003), so a merge that changes native code saves the next `/preview` a full build.
- The simulator build carries no worked-out version label, so it needs no production fingerprint and no version job. [confirmed] (Colin Hunt, 2026-11-30) Neither the build nor its updates set `APP_VERSION` or a `message`, so both show `app.json`'s `0.0.0` and EAS labels them with the commit message. [confirmed] (Colin Hunt, 2026-12-01)
- `wait_for_in_progress` makes a merge that lands during a simulator build wait for it and update it, instead of starting a duplicate.

