# LLP 0001: Release Pipeline

**Type:** Explainer
**Status:** Draft
**Systems:** Release, CI
**Author:** Colin Hunt / Claude
**Date:** 2026-10-28
**Related:** LLP 0000

## Summary

What happens to a change from the first push on a pull request to the stores, and how to fix a version that is already live. This document replaces `docs/release-pipeline-plan.md` (the plan that the pipeline was built from, landed in #111) and `docs/release-pipeline-handoff.md` (the implementation handoff). Both were deleted on 2026-10-28; git history keeps them. [confirmed] (Colin Hunt, 2026-10-28)

The behavior below is read from `.eas/workflows/` and `.eas/scripts/` as of 2026-10-28. [observed] Commands and secrets are listed in [`README.md`](../README.md) §Workflows and §Releasing.

```
PR push          ──► dev client (reuse or build) + update on the PR branch ──► PR comment
/preview         ──► simulator build (repack or build) ──► browser simulator link
/prove-it        ──► simulator + Claude Code checks every change ──► evidence page

push to main     ──► fingerprint ─► version
                     ├─ preview:    preview build matches? ── yes ─► OTA "preview"
                     │                                     └─ no ──► build ─► TestFlight / Play internal
                     ├─ production: store build matches?   ── yes ─► OTA "production" as next patch
                     │                                     └─ no ──► "Production OTA paused"
                     └─ web:        deploy --prod

Release (manual) ──► fingerprint ─► version ─► build iOS + Android ─► stores ─► GitHub release vX.Y.Z

push release/X.Y.x ──► fingerprint ─► matching store build ─► OTA "production" as next patch on that runtime
```

## Pull requests

### Previews on every push

`pr-previews.yml` runs when a PR is opened, reopened, or pushed to, if the PR touches app code (`src/**`, `assets/**`, `app.json`, `package.json`, `package-lock.json`, `eas.json`, or the workflow itself; Markdown files are excluded). A new push cancels the older run. [observed] `.eas/workflows/pr-previews.yml:11-34`

1. A fingerprint is taken with the `development` environment and `APP_VARIANT=development`. These must match the `development` build profile in `eas.json`, or no existing build will match. [observed]
2. For each target (Android device, iOS device, iOS simulator), it looks for a dev client build with that fingerprint. If none exists, it builds one. [observed]
3. It publishes the JavaScript as an update to an EAS **branch** named after the PR's head branch, not to a channel. The dev client launcher lists updates by branch, so a reviewer opens the PR's preview directly. [observed]
4. It posts a PR comment with install links and QR codes, even when one leg failed. [observed]

Only the development variant (`Baggins (Dev)`) can load these previews.

### On-demand previews

- **`/preview`** (comment on the PR) — `pr-preview-simulator.yml` repacks a matching simulator build with the PR's JavaScript (minutes), or builds one (about 15–20 minutes), boots it on EAS Simulator, and posts a browser link. A second `/preview` replaces the first. [observed]
- **`/prove-it`** (comment on the PR, optionally followed by extra instructions) — `prove-it.yml` does the same simulator setup, then Claude Code (`prompts/prove-it.md`) checks every claim and visible change in the PR and posts a public evidence page with a verdict (`PASS`, `FAIL`, or `INCONCLUSIVE`). Only owners, members, and collaborators can start it. [observed]

### Checks and tests

- **No workflow runs type checks, lint, or tests on a PR.** [observed] (searched `.eas/workflows/` and `.github/workflows/` for `tsc`, `lint`, and `test` on 2026-10-28)
- `AGENTS.md` asks each contributor to run `npx tsc --noEmit` and `npm run lint` before calling a change done. [observed]
- The only automated tests are for the version script: `npm test` runs `.eas/scripts/*.test.mjs` (today `app-version.test.mjs`). There are no app tests. [observed]
- When app tests are added, document here what runs, where (local or CI), and whether a failure blocks the merge.

## Merge to main

Merging to `main` ships. `main.yml` runs on every push to `main`. A newer merge cancels an older run still in progress, so two quick merges never compute the same patch number. [observed] `.eas/workflows/main.yml:1-50`

One fingerprint (production environment, `APP_VARIANT=production`) drives three independent legs. Each platform is decided on its own.

| Leg | Native layer unchanged (a build matches) | Native layer changed (no build matches) |
|---|---|---|
| **Preview** (TestFlight, Play internal) | OTA update on the `preview` channel, carrying the version of the build it lands on | Work out the version, build with the `preview` profile, send to TestFlight and Play internal testing |
| **Production** (store users) | OTA update on the `production` channel as the next patch (`vX.Y.Z:` message prefix) | Nothing ships. A "Production OTA paused" summary says the next Release is needed |
| **Web** | Deploy to production | Deploy to production |

Rules that hold in every case: [observed]

- `main` **never builds a production binary**. Only Release does.
- The `preview` build profile extends `production` and changes only the channel, so testers run the same binary that ships. The profile name is what keeps the production leg from mistaking a TestFlight preview build for a store release.
- Production updates go to 100% of users. There is no staged rollout here, because a rollout below 100% blocks every later publish for that runtime until it is finished or deleted.
- If a Release build for the same fingerprint is still running, the production leg waits for it and then updates it, instead of pausing.
- Google Play allows one open edit per app. If the Play internal submission collides with a Release submission, it is retried once after 3 minutes (#84).

**Rollback** of a bad production OTA: `eas update:republish` on `production`, or `eas update:roll-back-to-embedded`. [observed] `README.md` §Releasing

## Releases

A store release is manual, and is needed when a `main` run says "Production OTA paused" (the native layer changed). [observed] `.eas/workflows/release.yml:1-45`

```bash
eas workflow:run .eas/workflows/release.yml -F notes="What changed"
```

Inputs: `notes` (What's New and Play release notes), `major` (next major version), `submit_for_review` (off by default: both stores stay as drafts), `replace_pending` (reuse a version that is still waiting for review, with a higher build number, instead of starting a new version).

It builds both platforms from the commit it runs on, then:

- **iOS:** build → TestFlight (waits for processing) → fastlane creates the App Store version → EAS Metadata pushes the listing (`store.config.js`) and What's New → fastlane selects the build and, if `submit_for_review`, submits it.
- **Android:** build → `eas submit` to the production track as a draft → fastlane `supply` uploads the listing from `store/play/metadata` and the notes, and sets the release status.
- **Tag:** a GitHub release `vX.Y.Z` is created on the commit. The tag is a record of what shipped. **Nothing triggers on the tag.** It is the starting point for a hotfix branch (below).

Each store's jobs depend only on their own platform, so a problem with one store does not block the other. After the release, merges to `main` update the new build over the air again.

## Hotfixes

When `main` has moved to a new native layer, merges to `main` no longer reach the binaries most users still run. Fix those binaries from a release branch. [observed] `.eas/workflows/hotfix.yml:1-25`

1. Fix the bug on `main` first, so the next release has it.
2. The first time a hotfix is needed for a version, create the branch from its release tag. Later hotfixes start from the branch, not the tag:
   ```bash
   git switch -c release/1.1.x v1.1.0
   git cherry-pick <fix commit from main>
   git push -u origin release/1.1.x
   ```
3. `hotfix.yml` runs on every push to a branch named `release/<major>.<minor>.x`. Other branches under `release/` do not match. It is the production leg of `main.yml` only: no preview, no web, no build. It finds the store builds that match the branch's fingerprint and publishes the JavaScript to them as the next patch on that runtime (`1.1.2` → `1.1.3`).
4. A native fix cannot go over the air. Run Release from the branch (`--ref release/1.1.x`). The stores need a version above every version they already have, so that release is numbered after the latest store build, not after the branch.

## Versions

Nobody picks a version number. `.eas/scripts/app-version.mjs` works it out from EAS state, and nothing is committed back to the repo. [observed]

| Part | Changes when | Example |
|---|---|---|
| Major | Release runs with `major: true` | `1.x.x` → `2.0.0` |
| Minor | A store release ships a new runtime | `1.4.x` → `1.5.0` |
| Patch | Every production publish on the same runtime (OTA update, or a store release with no native change) | `1.5.0` → `1.5.1` |

- The minor counts runtimes that were released, not every native change. Three native changes merged before one release all ship as one `1.5.0`.
- Preview builds of unreleased native work carry the version the release will ship.
- Patches are counted per runtime, from store builds and from production update messages that start `vX.Y.Z:`. That is why the message prefix must not change.
- A version that already went live in App Store Connect is never reused.

### Runtime and version are separate

`runtimeVersion` uses the `fingerprint` policy, and the marketing version is only a label. [observed] `docs/release-pipeline-plan.md` (deleted; see git history)

- The fingerprint does not include `version`, `buildNumber`, or `versionCode`. So `1.5.0` and `1.5.3` built from the same native code share a runtime, and every OTA update reaches both.
- With the `appVersion` policy, every patch would be a new runtime and would cut off older builds. A hand-set runtime string works only until someone forgets to bump it on a native change; then an update reaches a binary that cannot run it.
- The fingerprint decides whether the runtime changed. A wrong version is only a wrong label, never a crash.
- `buildNumber` and `versionCode` come from EAS (`appVersionSource: remote`, `autoIncrement`).

## Known risks

From the original plan; still true of the current workflows. [observed]

- **Production OTA has no gate.** A merge to `main` reaches all store users. Rollback is the only undo.
- **Store review lag.** OTA updates reach a build while it is in review, so a reviewer may see newer JavaScript.
- **Patch-number race.** A Release that runs at the same time as a `main` OTA can compute the same patch. Only the label is duplicated.
- **Fingerprint false positives.** A dependency bump that touches native files starts a new minor at the next release, even when nothing visible changed. That is correct: it is a new runtime.

## Agent limits

An agent working on the pipeline must not run `release.yml`, `eas submit`, `eas metadata:push`, or fastlane lanes against the real apps, and must not publish to the `production` channel, unless a maintainer asks for that run. Each build costs money; state the reason for any build an agent starts. [observed] the deleted handoff's "Hard limits" set these for the agent that built the pipeline. [inferred] They still apply to agents today; confirm or delete.
