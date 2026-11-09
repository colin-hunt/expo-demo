# LLP 0001: Release Pipeline

**Type:** Explainer
**Status:** Draft
**Systems:** Release, CI
**Author:** Colin Hunt / Claude
**Date:** 2026-10-28
**Related:** LLP 0000

## Summary

How a change gets from a pull request to users, and how to fix a version that is already live. Each rule below was confirmed by Colin Hunt on 2026-10-28. How to run each step, and the secrets it needs, are in [`README.md`](../README.md) §Workflows and §Releasing, and in the comments in `.eas/workflows/`.

This document replaces `docs/release-pipeline-plan.md` and `docs/release-pipeline-handoff.md`, deleted on 2026-10-28. Git history keeps them.

## Pull requests

- Every push to a PR that changes app code gives installable previews for iOS, Android, and the iOS simulator. The links are posted on the PR. (`pr-previews.yml`) [confirmed] (Colin Hunt, 2026-10-28)
- A reviewer can ask for more: `/preview` gives a simulator in the browser, and `/prove-it` has an agent test the PR on a simulator and post a proof page. (`pr-preview-simulator.yml`, `prove-it.yml`) [confirmed] (Colin Hunt, 2026-10-28)
- Issues are worked by one agent from a project board; its PRs come through the same path as anyone's. LLP 0002. [confirmed] (Colin Hunt, 2026-11-09)
- A PR labeled `explore` gets an [Expo Explore](https://github.com/expo/explore) visual review: the screens it changes, before and after, on iOS and Android, posted as a PR comment. Explore runs only on labeled PRs, never on every PR or every merge. (`.github/workflows/explore-review.yml`, `.expo-explore/config.yaml`) [confirmed] (Colin Hunt, 2026-11-04)

## Tests

- Today no checks run on PRs. Each person runs `npx tsc --noEmit` and `npm run lint` by hand. [confirmed] (Colin Hunt, 2026-10-28)
- When tests are added, they must run on every PR, and a failure must block the merge. This is a goal, not the current state. [confirmed] (Colin Hunt, 2026-10-28)

## Merge to main

Merging to `main` ships. There is no manual step. Every merge does two things, so one merge can send two updates: one to preview, one to production. (`main.yml`) [confirmed] (Colin Hunt, 2026-10-28)

1. **Every merge updates preview.** If the native code is unchanged, the JavaScript goes over the air to the `preview` channel. If the native code changed, a new preview build goes to TestFlight and Play internal testing. [confirmed] (Colin Hunt, 2026-10-28)
2. **Every merge updates production if it can, or says that it cannot.** If a store build can run the new JavaScript, it goes over the air on the `production` channel to all store users at once (100%, no staged rollout). If the native code changed, production gets nothing, and the run reports "Production OTA paused" to say that a store release is needed. [confirmed] (Colin Hunt, 2026-10-28)

Also on every merge: the website deploys, with its API routes, which serve the factory board's webhook receiver (LLP 0002). A merge never builds a store binary; only a release does. [confirmed] (Colin Hunt, 2026-10-28)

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
