# LLP 0003: Review and QA Workflows

**Type:** Explainer
**Status:** Draft
**Systems:** CI, Review, QA
**Author:** Colin Hunt / Claude
**Date:** 2026-11-10
**Related:** LLP 0001, LLP 0002

## Summary

The workflows a reviewer or a maintainer uses around a pull request and a TestFlight build: installable previews, a simulator in the browser, an agent that proves a PR, a swarm of personas, TestFlight feedback as issues, store screenshots, and a prompt runner. What each one does and how to start it is in [`README.md`](../README.md) §Workflows. This document holds the reasons behind their shape. The workflow files carry no comments beyond a pointer here; the reasons were moved out of them on 2026-11-10. [observed]

## Shared rules

- The fingerprint job's `environment` and inline `env` must match the build profile in `eas.json`, or the hash differs from the existing builds. `eas.json` injects `APP_VARIANT` inline, so the fingerprint and update jobs repeat it. [observed]
- In `get-build`, `profile` plus `simulator` keep the iOS device and iOS simulator lookups from matching each other's builds; both share the one iOS hash. [observed]
- `wait_for_in_progress` makes a run that arrives while an equivalent build is already running wait for it instead of starting a duplicate. [observed]
- Repack reuses the compiled app and replaces its metadata and JavaScript bundle, so it takes minutes instead of a native build. The fingerprint match is what makes it safe: the native side is identical. [observed]
- `after`, not `needs`, where exactly one of repack and build runs and the other is skipped; the `if` requires one of them to have succeeded. Report jobs also use `after`, so a failed or skipped leg still gets a comment. A downstream job's `after` context carries only the jobs in its own list, so values are re-exported as outputs. A skipped job has no outputs, and an `env` value that resolves to nothing fails validation, so jobs pass status strings rather than ids. [observed]
- A custom job has no `eas` on `PATH`, so steps use `npx`. `eas-cli` evaluates the app config to resolve the project, which needs the config plugins installed, so `npm ci` comes first. [observed]
- `EXPO_TOKEN` for simulator sessions must be a real access token, set in the EAS environment the job loads. EAS injects its own token into every job, but that one is scoped to the job, and the mutation behind `simulator:start` rejects scoped callers with "Not authorized." A user or robot token works. Defining `EXPO_TOKEN` in the environment also suppresses the injected one. The `preview` environment has it for `/preview`; `production` has it for the agents. [observed]
- `github-comment` jobs post as the Expo bot, not as whoever owns `GH_TOKEN`. That job type cannot be pointed at a PR number, so a manual run posts nothing; its result is on the run. [observed]
- A `pull_request_comment` trigger's `if` reads the comment body, so ordinary review comments create no run and spend no minutes. Only open, unmerged, non-fork PRs reach the trigger. A second command on the same PR supersedes the first through a concurrency group. [observed]

## Owner only

The repository is public, so anyone can comment on a pull request. The comment-started runs use the `production` environment, so only the repository owner may start one. [confirmed] (Colin Hunt, 2026-11-16: "I'm the only person who should ever be able to do it.")

- The check is GitHub's `author_association == 'OWNER'`, not a list of logins. There is nothing to maintain, a renamed account still passes, a fork of this example works for its own owner, and a move to an organization fails closed. [confirmed] (Colin Hunt, 2026-11-16)
- `/prove-it` and `/preview` share one gate, `.eas/scripts/prove-it.mjs gate <pr> comment <command>`. Every job that spends minutes waits on its `go`. The gate reads only the comment that fired the run, by `github.event.comment.id`; with no id, or if that comment is gone, it says no. An older owner comment never stands in for a deleted one. [observed] (PR #148, 2026-11-30)
- The agents keep the `production` credentials; a separate environment without the store keys was considered and declined. [confirmed] (Colin Hunt, 2026-11-16) What keeps them safe is what they read: Prove it reads only pull requests whose head is in this repository, so a manual run given a fork's PR number stops before the agent starts.
- Pull requests from forks never start an EAS workflow, so a stranger's code never runs with these credentials. [observed] (EAS workflow syntax docs, 2026-11-16)
- A manual run from expo.dev skips the comment check. Whoever can run workflows on the `cloin` account can start one, so that account's members are part of the same trust boundary. [inferred]
- TestFlight issues show no tester email or name. They become public issues; the tester's comment and screenshot are kept, the person is left to App Store Connect. [confirmed] (Colin Hunt, 2026-11-16)

## PR previews

`pr-previews.yml`, on every push to an open PR that changes app code. Three targets: Android device, iOS device, iOS simulator.

- `synchronize` is the "pushed to" event; `opened` and `reopened` are kept so a preview appears when the PR shows up, not only after the next commit. The path filter is app code only, so docs-only PRs burn no build minutes. One run per PR; a new push cancels the previous run, including a build still in progress.
- All three build profiles are development client plus internal distribution, so the artifacts install straight onto a device or simulator from the PR comment.
- The JavaScript is published to a branch named after the PR's head branch, not to a channel: the dev client's launcher lists updates per branch, so a reviewer opens this PR's preview directly without repointing the `development` channel. One iOS update serves the device and the simulator build, same platform and runtime.
- The report job is given no `build_ids` or `update_group_ids`; it discovers everything the run produced and renders install links and QR codes.
- Open item: `refresh_ad_hoc_provisioning_profile: true` belongs on the iOS device build, so newly registered devices get picked up. It needs an App Store Connect API key attached to the development bundle identifier (`lol.cloin.expodemo.dev`), which has none; without one the job dies in "Resolve build configuration". Attach a key, then turn it on.

## Preview simulator

`pr-preview-simulator.yml`, on a `/preview` comment. The on-demand counterpart of PR previews: a browser URL running the PR's code on an iOS simulator hosted by EAS.

- The same gate as Prove it runs first, in the `production` environment because that is where `GH_TOKEN` lives; only the owner's `/preview` gets a build (see Owner only).
- An acknowledgement is posted at once, because a full build takes 15 to 20 minutes.
- There is no pre-packaged job for EAS Simulator, so a custom job drives the CLI. `simulator:start --build-id` boots the device, installs the app and launches it in one call, and prints a web preview URL anyone with the link can drive. The session type is `web-preview-only`. A session bills until it stops, so it is capped rather than left running.
- As of eas-cli 22.x the response is `{ id, deviceRunSessionUrl, remoteConfig: { previewUrl } }`. `simulator:*` is experimental, so the exact path is tried first and a search by key path is the fallback; matching on the path keeps `deviceRunSessionUrl`, the dashboard page, from being taken for the preview URL.
- The commit shown in the comment comes from the build, not from `github.event.pull_request.head.sha`, which is not populated on a `pull_request_comment` event.
- Which route produced the build is decided in shell, not in an `if` expression, because the expression syntax does not promise that `&&` returns its right operand.

## Prove it

`prove-it.yml`, on a `/prove-it` comment or by hand with `-F pr=<n>`. Claude Code works through everything the PR changes on a cloud simulator and an evidence page is published. The agent's instructions are `prompts/prove-it.md`; every GitHub read is `.eas/scripts/prove-it.mjs`.

- The gate job reads the comment author's role; only the owner gets a run (see Owner only). A manual run is trusted: whoever can run workflows may spend the minutes. The text after the command is passed on as extra direction, base64-encoded so a multi-line request survives being a job output.
- The build is routed like `/preview`: repack on a fingerprint match, otherwise build.
- Driving is budgeted at 22 minutes inside the prompt; the step's hard stop is inside the session's 40-minute cap. The evidence step stops the session through the evidence tool, which needs the session id from `.env.eas-simulator`, then collects the recording, the timeline and the metrics, builds the page and deploys it. The stop step after it is idempotent and runs always, because a session left running bills until its cap.
- The page is built by [eas-simulator-evidence](https://github.com/jacobhammerle/eas-simulator-evidence) and hosted at `cloin-expo-demo--pr-<n>-proof.expo.app`, overwritten by the next run, public like any EAS Hosting alias. The PR comment is short on purpose: the verdict and the links. Job outputs are single-line, so the report values are one line each.
- The agent never sees a GitHub token. It reads the PR from files the script writes, and the workflow's comment jobs post what it writes.
- Needed in the `production` environment: `EXPO_TOKEN` (a real token, see Shared rules), `GH_TOKEN` and `GITHUB_REPO`, `CLAUDE_CODE_OAUTH_TOKEN`.

## Persona swarm

`persona-swarm.yml` by hand. It is Persona Swarm from the public repo [colin-hunt/persona-swarm](https://github.com/colin-hunt/persona-swarm), copied in by its `SETUP.md`; change the shared files there first. Every persona uses the same build at once, each on its own EAS Simulator session, driven by Claude Code on an EAS agent job. [confirmed] (Colin Hunt, 2026-12-15)

- A persona is data: one YAML file in `personas/`, format in `personas/_SCHEMA.md`. What it tries is a task, one YAML file in `tasks/` (format in `tasks/_SCHEMA.md`), so the same five personas run every task. The app-specific inputs are `personas/_app.yaml` and `tasks/main.yaml`. [confirmed] (Colin Hunt, 2026-11-16)
- The prompt is written by a script, not by the agent. `.eas/persona/build-prompt.mjs` writes the fixed instructions (`.eas/persona/prompt.md`) and a brief that holds only what the persona's `knowledge_level` allows: nothing for `blind`, `_app.yaml`'s `purpose` for `briefed`, `purpose` and `vocabulary` for `expert`. `notes` are never sent. [confirmed] (Colin Hunt, 2026-11-16)
- The agent cannot read the source: the agent job has no checkout, and its sandbox gets no project archive. A `blind` persona is blind by construction. [observed]
- The agent uploads its report as the sandbox artifact `persona-report`; a **Report for** job reads it, so the **Personas** doc shows each persona's outcome, finding and session link. The agent job's only output used is `agent_run_id`, the key the **Report for** job downloads the artifact by. [observed]
- One job pair per persona, because EAS workflows have no matrix jobs. Adding a persona is a file, two jobs and a row in the **Personas** table. [observed] (EAS workflow docs, 2026-11-16)
- It uses the Claude Code connection of the EAS account that owns the project; no `CLAUDE_CODE_OAUTH_TOKEN`. The agent job's limits (15 simulator minutes, 5 sandbox minutes, no builds) cap what one persona may spend. [observed]

## Expo Explore

`explore-review.yml` captures every screen a PR can change, on the base and the head commit, on each target in `.expo-explore/config.yaml`, and posts a report. Add the `explore` label to a same-repository PR, or run it by hand with `-f pr=<n>`.

- **Two workflows, because GitHub blocks `pull_request_target`.** Since 2026-12-15 every `pull_request_target` run on this public repository ended in `startup_failure`: "GitHub restricts `pull_request_target` on public repositories by default. To allow the event trigger, configure an Actions policy." [observed] (run 49869854307) Changing the Actions policy was not approved. [confirmed] (Colin Hunt, through the task brief, 2026-12-16) So `explore-request.yml` runs on `pull_request` with no permissions and no secrets; its only job runs for a labeled, non-draft, same-repository PR and does nothing else. Its completion starts `explore-review.yml` through `workflow_run`. [observed]
- **The review still comes from the default branch.** GitHub runs a `workflow_run` workflow from the default branch's copy, so a PR cannot change the Explore version or the steps that hold `EXPO_TOKEN`. A PR can edit its own copy of `explore-request.yml`, but that copy holds nothing. The review's first job reads the `explore` label again from the live PR, so an edited request or a label removed while the run waited starts no capture. `ci:pr` then accepts only an open, non-draft, same-repository PR by an author with write access. A fork's `workflow_run` lists no pull request, so the first job is skipped. [observed] (`@expo/explore` 0.23.1 docs/quickstart-ci.md)
- **A skipped request never takes a review's place.** Every unlabeled push still completes a request run, and so starts the review workflow. Those runs get a concurrency group of their own (`explore-skip-<run id>`); only a request that succeeded, or a manual run, joins `explore-review-<PR>`. Otherwise a skipped request could replace a review waiting in the PR's group. [observed] (GitHub concurrency docs)
- **A manual run is the maintainer's exception.** `workflow_dispatch` needs write access, reviews any same-repository PR with or without the label, and runs the workflow of the branch it is started on. It is how a branch's copy is tried before it is merged. [observed]
- **A PR with merge conflicts starts nothing.** GitHub does not run `pull_request` workflows while a PR conflicts with its base. Resolve the conflict, or start a manual run. [observed] (GitHub docs, triggering event conditions)
- `pull_requests[0]` is the PR GitHub matched to the request's branch. Two open PRs from one branch would review only the first. [inferred]
- **A `workflow_run` trigger works only from the default branch.** Until `explore-request.yml` and this version of `explore-review.yml` are on `main`, the label starts nothing. A branch's copy can be tried with `gh workflow run explore-review.yml --ref <branch> -f pr=<n>`. [observed]
- **Config and app code come from the PR head.** Explore reads `.expo-explore/config.yaml` from the head commit (`readExploreConfig(headProject, …)` in 0.23.1), and captures the head's app. A fix to either reaches an open PR's review only after that PR is updated from `main`. [observed]
- **Every route after a modal of another tab was lost.** Explore opens each route by app link, after the root link. On iOS the New Item modal stayed on top when the link opened another tab, so `/tags`, `/settings`, `/privacy` and `/developer/*` timed out at 100 to 190 seconds each, on every target, and took about 45 of the iPad job's 58 minutes. The app now closes a tab's modal when its tab loses focus (LLP 0000). [observed] (run 49861678231)
- **Device names must be in the current Expo Simulators catalog** (`eas simulator:devices`). `pixel_7` was dropped from it; `simulator:start` then fails with only "GraphQL request failed" (the server's message, seen with `EXPO_DEBUG=1`, says to choose a listed Android hardware profile). The Android target uses `pixel_9`. [observed] (2026-12-16)
- Five targets share the default `capture.maxSessions` of 5, so each target gets one session and captures head, then base. [observed] (0.23.1 docs)

## TestFlight feedback

`testflight-feedback.yml` for screenshot feedback and `testflight-crash.yml` for crash reports. App Store Connect fires a `beta_feedback` event; a GitHub issue is opened with the screenshot, or the tester's comment and the crash log.

- One-time setup: App Store Connect connected to the project in the EAS dashboard, and `GH_TOKEN` in the `production` environment with `issues: write`. The App Store Connect API key needs no setup: `eas testflight:feedback` resolves it from the EAS credentials service, and the job's `EXPO_TOKEN` logs the CLI in.
- The screenshot upload is pickier than the issue creation. `gh issue create --attach` landed in gh 2.99.0, so the binary is pinned rather than trusting the runner image. It takes OAuth (`gho_`), classic (`ghp_`) and fine-grained (`github_pat_`) tokens and rejects GitHub App tokens (`ghs_`, `ghu_`). It is gated on the same repository permission as push, so a fine-grained token needs `Contents: read and write` on top of `Issues: read and write`. If the upload is refused the job links Apple's expiring URLs instead.
- The crash workflow uploads nothing, so its token needs `Issues` only. eas-cli 24.12.0 is the first release whose `testflight:feedback` reads crash submissions and their logs.
- The URL in the trigger encodes both the feedback id and its type. The bundle identifier comes from the `production` submit profile.

## Store screenshots

`store-screenshots.yml` by hand with `-F version=X.Y.Z`. Uploads `fastlane/screenshots/<locale>/*.jpg` to the App Store version that is still editable, replacing what is there. The files are 6.9-inch iPhone captures (1320 by 2868) and 13-inch iPad captures (`ipad-13-*`, 2064 by 2752), taken on EAS Simulator sessions running a `preview-simulator` build; App Store Connect scales each set for the smaller sizes of its device. [observed] (iPad set: iPad Pro 13-inch (M5), a `preview-simulator` build of `5a8d20f`, PR #151) `deliver` picks the display type from the pixel size (2064 by 2752 is `APP_IPAD_PRO_3GEN_129`, the 13-inch slot) and orders each set by file name, so both sets share `en-US/`. [observed] (fastlane 2.240.1 `deliver/lib/deliver/app_screenshot.rb`) The iPad set is required because the app supports iPad (`supportsTablet`). [observed] (run `01a232f3`, 2026-12-01: App Store Connect refused to submit 1.2.0 without an `IPAD_13_PROFILE` set) `main-deploy-mobile.yml`'s Send for Review runs the same lane for every new binary, so a new capture only needs a commit (it reaches the store with the next native change). Needs `ASC_KEY_ID`, `ASC_ISSUER_ID` and `ASC_API_KEY_P8` in `production`, as the release does.

## Claude prompt runner

`claude.yml` by hand. Runs one markdown prompt from `prompts/` on an EAS agent job. The agent job runs Claude Code with the Claude connection on the EAS account, so no token is needed. It has no shell and no checkout; its tools are the Expo MCP tools. A small custom job reads the prompt file first, because the agent cannot read files itself.

## Open questions

- Attach an App Store Connect key to the development bundle identifier and turn `refresh_ad_hoc_provisioning_profile` back on in PR previews.
