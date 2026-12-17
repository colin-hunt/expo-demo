# LLP 0002: Factory

**Type:** Explainer
**Status:** Draft
**Systems:** Agents, CI
**Author:** Colin Hunt / Claude
**Date:** 2026-11-09
**Related:** LLP 0001

## Summary

Work on Baggins is driven by issues: bugs, improvements, new features. Three labels carry all workflow state. `ready` hands an issue to one agent. `working` means a run owns it. `needs-you` means the agent stopped with one question. A pull request in review shows on the issue through its "Closes" link, and the merge closes the issue. There is no board and nothing to sync. This replaces the two label-driven issue agents (`issue-repro`, `issue-fix`), their GitHub Action doorbell, and their fifteen state labels, deleted on 2026-11-09. Git history keeps them. [confirmed] (Colin Hunt, 2026-11-09)

The first target is a bug issue through the whole path: label, reproduction, fix, proof, PR, review, merge. Features go through the same agent and are tightened after that. [confirmed] (Colin Hunt, 2026-11-09)

**The governing rule: everything that can run on EAS Workflows runs there.** The factory exists to show what Expo's own tooling can carry. Builds, the fingerprint match, the simulator session, Claude Code, the size check, the push and the PR all run as EAS jobs. A piece runs anywhere else only when EAS cannot do it, and that piece stays as small as possible and is named here as a known exception. [confirmed] (Colin Hunt, 2026-11-09)

Two earlier versions of this design, both on 2026-11-09, used a GitHub project board. The first started the agent from a drag on the board, which GitHub exposes only as an organization webhook; that forced a second GitHub owner, a webhook receiver in the web deploy, a robot token and three secrets. The second kept the board as a view the agent wrote to through the Projects GraphQL API, a third of the script. Colin judged both too much machinery and chose labels alone. [confirmed] (Colin Hunt, 2026-11-09)

## The labels

| Label | Who adds it | Who removes it | Meaning |
|---|---|---|---|
| `ready` | You | The agent, first thing in a run | Start the agent now. The only command. |
| `working` | The agent | The agent, when the run ends | A run owns this issue. The run comment links the run. |
| `needs-you` | The agent | The agent, when the next run starts | Stopped with one question. Answer in a comment, add `ready`. |

An issue with none of the three is either new or in review. In review, GitHub shows the linked pull request on the issue, and the run comment carries the PR link. Done is the issue closed, by the merge or by you. [confirmed] (Colin Hunt, 2026-11-09)

All other labels keep their ordinary meaning: `bug`, `enhancement`, `accessibility`, `testflight-feedback`, `testflight-crash`. The agent reads `bug` and `enhancement` to pick the size limit. Only collaborators can add labels, so only collaborators can start a run, and the agent never adds `ready` itself. [confirmed] (Colin Hunt, 2026-11-09)

The names are the contract. `.eas/scripts/factory.mjs` holds them in one place and nowhere else in code. `.github/workflows/factory.yml` matches `ready` by name. [confirmed] (Colin Hunt, 2026-11-09)

## The three flows

```
new issue ──(you add ready)──► working ──► PR open, no label ──(you merge)──► closed
                                  │
                                  └──► needs-you ──(you answer, add ready)──► working
```

1. **Issue to PR.** You read a new issue and add `ready`. `.github/workflows/factory.yml` starts `issue-to-pr.yml`. The agent drops `ready`, adds `working`, posts one comment with the run link, reproduces the bug or walks to where the feature goes, makes the change on a branch from `main`, relaunches, replays, runs the checks, and opens a PR that closes the issue. `working` comes off and the comment is updated with the PR link. [confirmed] (Colin Hunt, 2026-11-09)
2. **The agent needs you.** It stops for one of three reasons: it cannot reproduce the report, the diff is over the size limit, or the issue leaves a product decision open. `working` becomes `needs-you` and the comment holds one question. You answer in a comment and add `ready`. The next run reads the whole thread, so your answer is its instruction. [confirmed] (Colin Hunt, 2026-11-09)
3. **You send a PR back.** Close the PR without merging. Comment on the issue with what to change and add `ready`; the agent starts over from `main`. Review comments on the PR itself are not read in this version. [inferred]

One agent handles bugs and features. The earlier design had a human gate between reproduction and fix; the one agent keeps the reproduction as the proof inside one run and stops in `needs-you` when it cannot reproduce. [confirmed] (Colin Hunt, 2026-11-09)

## Rules

- Only `ready` starts a run. The agent never adds it. [confirmed] (Colin Hunt, 2026-11-09)
- One run per issue. The agent consumes `ready` first, then checks for `working`: if present, the run stops and does nothing. [confirmed] (Colin Hunt, 2026-11-09)
- One comment per run, edited as the run goes: run link, then result. [confirmed] (Colin Hunt, 2026-11-09)
- The agent never merges. The merge is yours, and `main-deploy-mobile.yml` ships it (LLP 0001; `main.yml` until 2026-12-01). [confirmed] (Colin Hunt, 2026-11-09)
- Size limit on the diff, enforced on the real diff by `publish.sh`: 5 files and 150 lines for a bug, 15 files and 600 lines for a feature, and never app config, `eas.json`, `.eas/`, `.github/`, native directories. Tests, Maestro flows and lockfiles do not count. Over the limit, the agent asks instead of opening a PR. The bug limit is the old fix agent's; the feature limit is a first guess to tighten after the first PRs. [inferred]
- Dependency changes are factory work. `package.json` counts toward the size limit like any file; the lockfile is not counted and not forbidden. Until 2026-11-10 both were forbidden; Colin: "i see no reason that can't be factory work". [confirmed] (Colin Hunt, 2026-11-10)
- Cost cap per run: one agent session (55 minutes; no builds; one sandbox; 60 sandbox and 60 simulator minutes), its simulator session capped at `max_minutes` (default 60), and for the dev client: reuse on a fingerprint match, otherwise a full build. No repack: a repack keeps the old native layer, and a dev client gets its JavaScript from Metro, so a repack saves nothing safely and hides native changes the agent may have made in `package.json`. [confirmed] (Colin Hunt, 2026-11-23, replacing the 2026-11-09 repack rule)

## Owner only

The agent session holds no credentials (see The pieces), but the `publish` job pushes its change and opens its PR with the owner's `GH_TOKEN`, and the agent works with no permission prompts. The repository is public, so anyone can open an issue or comment on one, and what the agent reads steers what is pushed in the owner's name. The factory therefore acts only on the owner's words. [confirmed] (Colin Hunt, 2026-11-16; the agent left the `production` environment on 2026-12-17, PR #169)

- `factory.yml` starts a run only when the owner adds `ready` to an issue the owner opened. `factory.mjs take` checks the issue author again, because a run can also be started by hand.
- The context the agent reads, `issue.json`, keeps only comments whose `author_association` is `OWNER`. The rest are counted in the log and left out.
- TestFlight issues are filed with the owner's `GH_TOKEN`, so GitHub records them as the owner's, but their body is a tester's text. `factory.mjs` refuses any issue with a `testflight-*` label or the "Filed automatically by the `testflight-…`" footer, in `take` and again when it writes `issue.json`. To have the factory work on one, the owner opens a new issue in their own words. [observed] (PR #148, 2026-11-30)
- Why `OWNER` and not a list of logins is LLP 0003 §Owner only.

## The pieces

| Piece | Where | What it does |
|---|---|---|
| Doorbell | `.github/workflows/factory.yml` | On `ready` added to an open issue, runs `eas workflow:run issue-to-pr.yml` with the issue number, from the default branch. Comments on the issue if the dispatch itself fails. Holds the repository's `EXPO_TOKEN` secret and nothing else. |
| Agent | `.eas/workflows/issue-to-pr.yml`, `prompts/work.md`, `.eas/scripts/factory.mjs`, `sandbox.sh`, `publish.sh` | Takes the issue, builds or reuses a dev client, runs Claude Code on an EAS agent session (a sandbox with Metro over a tunnel, and an EAS Simulator session), enforces the size limit, opens the PR, swaps the labels. Every GitHub write is deterministic shell in `factory.mjs` and `publish.sh`; Claude Code never holds a token. |
| Ship | `main-deploy-mobile.yml` | Unchanged by the factory. LLP 0001. |

### Why the workflow file is thin

`issue-to-pr.yml` names the jobs and the order; every shell step is one line that calls a script in `.eas/scripts/`. Comments in the workflow point here instead of repeating the reasons. Colin asked for workflow files a reader can take in at a glance, with the explanation in the LLP rather than in heredocs and comment blocks. [confirmed] (Colin Hunt, 2026-11-09)

### Why the token stays in the shell

The issue body and every comment are the agent's instructions, and anyone who can file an issue writes them. So the shell owns `GH_TOKEN`: it pushes only to `factory/issue-<n>`, measures the diff itself, and opens the PR. Claude Code steers the code change and nothing else. [confirmed] (Colin Hunt, 2026-11-09)

### The agent session

Since 2026-12-17 the `work` job is a `type: agent` job, as in the persona swarm (LLP 0003), instead of a custom job that installed and ran Claude Code itself (written 2026-11-23, before EAS had agent sessions). [observed]

- The agent runs on its own VM with the Claude connection of the EAS account, the Runner role and a budget. It gets no checkout, no environment variables and no shell; it acts only through the Expo MCP tools. So it cannot hold `GH_TOKEN`, the production variables or the store credentials, by construction rather than by `env -u`. [observed] (Expo agent-session docs, 2026-12-17)
- It works in one sandbox created from `BASE_SHA` (`projectArchive.gitRef`), where `.eas/scripts/sandbox.sh` installs the dependencies, runs Metro over a tunnel, reloads the app after the change, compares the native fingerprint, and packs the result. It starts the simulator session itself with the dev client and `openUrl`, and drives it with the `automation_*` tools. [observed]
- The sandbox has no Expo login, so Metro's account-signed tunnel fails there. `sandbox.sh metro` uses the anonymous tunnel (`EXPO_FORCE_WEBCONTAINER_ENV=1`, port 8081 only, a `*.boltexpo.dev` host). [observed] (run 01a28225, 2026-12-17)
- It returns its work as one sandbox artifact, `factory-out`: `result.json`, the PR texts, and the change as a patch. The `publish` job downloads it by the agent job's `agent_run_id`, checks every field (`factory.mjs unpack`), applies the patch to `factory/issue-<n>` at this run's commit, and runs the size limit on the applied diff, as before. [observed]
- Proof images come from the session itself: each `automation_take_screenshot` is saved on the session, and the agent names the numbers of the decisive before and after screenshots. `publish` stops and reads the session only if it is tagged `factory` and `issue-<n>`; a session another run tagged is left running. If the agent reports a change but `publish` cannot get two different decisive screenshots or push them to this run's own proof branch, the run asks instead of opening a PR (no proof, no PR). [observed]
- `prepare.sh` and `work.sh` were deleted: the agent session does their work. `start-simulator.sh` stays for `prove-it.yml` and `release-brand.yml`. [observed]

### The one exception: the GitHub Action

EAS Workflows trigger on pushes, pull requests, a pull request label, a schedule and manual dispatch. They have no trigger for an issue event, so nothing on EAS can see the `ready` label. [observed] (Expo docs, 2026-11-09)

`.github/workflows/factory.yml` is therefore the one piece outside EAS. It is kept to the minimum that bridges the gap: one job, one command (`eas workflow:run issue-to-pr.yml`), no state, and it exits in about a minute. It does not wait for the work, hold a result, or write anything but a failure comment. Everything after the dispatch is an EAS run. [confirmed] (Colin Hunt, 2026-11-09)

The Action is deleted the day EAS Workflows gain an issue trigger. The rest of the design does not change: `issue-to-pr.yml` already takes the issue number as its only required input. [confirmed] (Colin Hunt, 2026-11-09)

## Configured on GitHub

Done once, by hand. This list is the record.

1. **The labels.** `ready` (`#1f6feb`, "Start the factory agent on this issue. Removed when a run takes it."), `working` (`#fbca04`, "A factory run owns this issue."), `needs-you` (`#d93f0b`, "The factory agent stopped with one question. Answer, then add ready."). Created 2026-11-09. [observed]
2. **The repository secret.** `EXPO_TOKEN` for Actions, already present, used by `factory.yml` to start the run. [observed] (2026-11-09)

## Environment

| Variable | Where | Used by |
|---|---|---|
| `GH_TOKEN` | `production` | `factory.mjs`. Issues, pull requests and contents: read and write. |
| `GITHUB_REPO`, `EXPO_TOKEN` | `production` | `issue-to-pr.yml`'s `take`, `publish` and `rescue` jobs. The agent session reads no environment and uses the account's Claude connection, so it needs no `CLAUDE_CODE_OAUTH_TOKEN`. |

## Open questions

- Whether review comments on the PR should feed a revision run (flow 3) instead of a comment on the issue. Not built.
- Whether the PR verification gate (LLP 0001 §Tests) runs on the agent's PRs before they reach review. Not built; a goal.
- The feature path is untried. After the first bug goes through, run one `enhancement` issue and tighten the feature limit and the prompt from what it does. [inferred]
