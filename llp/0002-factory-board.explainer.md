# LLP 0002: Factory Board

**Type:** Explainer
**Status:** Draft
**Systems:** Agents, CI, Board
**Author:** Colin Hunt / Claude
**Date:** 2026-11-09
**Related:** LLP 0001

## Summary

How work on Baggins moves from an issue to a pull request, driven from a GitHub project board. You drag a card to start work. One agent does the work and moves the card as it goes. The board is the only state: no label carries workflow state, and nothing syncs labels to the board or back. This replaces the two label-driven issue agents (`issue-repro`, `issue-fix`), their GitHub Action doorbell, and their fifteen state labels, deleted on 2026-11-09. Git history keeps them. [confirmed] (Colin Hunt, 2026-11-09)

The code is in this repository. The board is configured on GitHub and is not versioned, so [The board](#the-board) and [Configured on GitHub](#configured-on-github) are the record of that configuration. Nothing in the repo checks the board against this document. [confirmed] (Colin Hunt, 2026-11-09)

## The board

```
Inbox ──(you drag)──► Ready ──(webhook)──► Working ──► Review ──(you merge)──► Done
                                              │
                                              └──► Needs you ──(you answer, drag to Ready)──► Working
```

| Column | Who moves a card in | Meaning |
|---|---|---|
| Inbox | GitHub, when an issue is opened | Unread. Nothing runs. |
| Ready | You | Start the agent now. The only drag that runs anything. |
| Working | The agent | A run owns the issue. The card links the run. |
| Needs you | The agent | Stopped with one question. Answer in a comment, drag to Ready. |
| Review | The agent | A PR with evidence waits for you. Merge, or close. |
| Done | GitHub, on merge or close | Shipped, or closed on purpose. |

Fields on a card, beside Status:

| Field | Type | Values | Set by |
|---|---|---|---|
| Waiting on | single select | You, Agent | The agent. A board view grouped by it shows your lane and the agent's lane. |
| Kind | single select | Bug, Feature | The agent, from the `bug` or `enhancement` label or its own reading. |
| Run | text | the run's URL on expo.dev | The agent, when it takes the card. |

The names above are the contract. `.eas/scripts/factory.mjs` refers to columns, fields and options by these names and stops with a message if one is missing. Renaming a column means changing it there too. [confirmed] (Colin Hunt, 2026-11-09)

## The three flows

1. **Issue to PR.** A new issue lands in Inbox. You read it and drag it to Ready. The webhook starts `work.yml`. The agent moves the card to Working, posts one comment with the run link, reproduces the bug or walks to where the feature goes, makes the change on a branch from `main`, relaunches, replays, runs the checks, and opens a PR that closes the issue. The card moves to Review and the comment is updated with the PR link. [confirmed] (Colin Hunt, 2026-11-09)
2. **The agent needs you.** It stops for one of three reasons: it cannot reproduce the report, the diff is over the size limit, or the issue leaves a product decision open. The card moves to Needs you and the comment holds one question. You answer in a comment and drag the card to Ready. The next run reads the whole thread, so your answer is its instruction. [confirmed] (Colin Hunt, 2026-11-09)
3. **You send a PR back.** Close the PR without merging and the issue stays where it is. Comment on the issue with what to change and drag the card to Ready; the agent starts over from `main`. Review comments on the PR itself are not read in this version. [inferred]

One agent handles bugs and features. The earlier design had a human gate between reproduction and fix; the one agent keeps the reproduction as the proof inside one run and stops in Needs you when it cannot reproduce. [confirmed] (Colin Hunt, 2026-11-09)

## Rules

- Only a drag to Ready starts a run. The agent never moves a card into Ready. [confirmed] (Colin Hunt, 2026-11-09)
- One run per card. A second drag while the card is in Working does nothing. [confirmed] (Colin Hunt, 2026-11-09)
- One comment per run, edited as the run goes: run link, then result. [confirmed] (Colin Hunt, 2026-11-09)
- The agent never merges. The merge is yours, and `main.yml` ships it (LLP 0001). [confirmed] (Colin Hunt, 2026-11-09)
- Size limit on the diff, enforced on the real diff by `publish.sh`: 5 files and 150 lines for a bug, 15 files and 600 lines for a feature, and never `package.json`, app config, `eas.json`, `.eas/`, `.github/`, `src/app/api/`, native directories or a lockfile. Tests and Maestro flows do not count. Over the limit, the agent asks instead of opening a PR. The bug limit is the old fix agent's; the feature limit is a first guess to tighten after the first PRs. [inferred]
- Cost cap per run: one dev-client build only when no build matches the fingerprint, one simulator session capped at `max_minutes` (default 60), one Claude Code run. [observed]

## The pieces

| Piece | Where | What it does |
|---|---|---|
| Board | GitHub Projects, organization-owned | Six Status columns, three fields, two built-in automations. |
| Doorbell | `src/app/api/factory/github+api.ts`, served by the web deploy at `https://cloin-expo-demo.expo.app` | Verifies the webhook signature. A Status change to Ready starts `work.yml` on `main` with the issue's node id. Everything else is ignored, including bot senders and deliveries older than ten minutes. Holds no GitHub token. The Expo API takes the workflow file name relative to `.eas/workflows/`. [observed] (2026-11-09) |
| Agent | `.eas/workflows/work.yml`, `prompts/work.md`, `.eas/scripts/factory.mjs`, `work.sh`, `publish.sh`, `start-simulator.sh` | Takes the card, builds or reuses a dev client, runs Claude Code against an EAS Simulator session with Metro over a tunnel, enforces the size limit, opens the PR, moves the card. Every GitHub and board write is deterministic shell in `factory.mjs`; Claude Code never holds a token. |
| Ship | `main.yml`, `release.yml` | Unchanged. LLP 0001. |

### Why a webhook

- GitHub fires project item events only for organization-owned projects, as an organization webhook, in public preview. A user-owned project fires nothing. [observed] (GitHub docs, 2026-11-09)
- GitHub Actions has no trigger for project events, so even an organization project needs a receiver outside Actions. [observed] (GitHub docs, 2026-11-09)
- A cron poller inside Actions would also work, with a delay of five minutes or more. Colin chose the webhook for the interactivity. [confirmed] (Colin Hunt, 2026-11-09)
- The receiver is an Expo Router API route in this repo, served by the web deploy `main.yml` already does on every merge, so nothing new is hosted. [confirmed] (Colin Hunt, 2026-11-09)

### Why the web export setting is on the deploy job

`main.yml` sets `EXPO_WEB_OUTPUT=server` on the deploy job and `app.config.ts` reads it. `web.output` is part of the fingerprint (`@expo/fingerprint` hashes the whole `web` block except name, favicon, splash and runtimeVersion), so setting `server` in `app.json` would read as a native change and start a store release. [observed] (`node_modules/@expo/fingerprint/build/sourcer/Expo.js`, 2026-11-09)

## Configured on GitHub

Done once, by hand. This list is the record.

1. **The project.** Owned by the organization `cloin-labs`, named "Baggins factory": https://github.com/orgs/cloin-labs/projects/1, node id `PVT_kwDOFSOyD84Bq6Pn`. Status options exactly: Inbox, Ready, Working, Needs you, Review, Done. Fields: Waiting on (You, Agent), Kind (Bug, Feature), Run (text). Two board views: "Board" by Status, and "Lanes" by Status grouped by Waiting on. The grouping is set by hand: the API's view configuration only sets visible fields. The repository stays at `colin-hunt/expo-demo`; an organization project holds issues from a user-owned repository. [observed] (2026-11-09)
2. **Built-in automations**, on the project's Workflows page: auto-add issues from `colin-hunt/expo-demo` with Status Inbox; "Item closed" and "Pull request merged" set Status to Done. These have no API. [observed] (GitHub docs, 2026-11-09)
3. **The organization webhook.** On `cloin-labs`, id 709601714, created 2026-11-09. Payload URL `https://cloin-expo-demo.expo.app/api/factory/github`, content type JSON, the secret stored as `FACTORY_WEBHOOK_SECRET`, and only the **Project items** event. [observed] (2026-11-09)
4. **The token.** `GH_TOKEN` in the `production` EAS environment needs organization project read and write beside issues, pull requests and contents.

## Environment

| Variable | Where | Visibility | Used by |
|---|---|---|---|
| `FACTORY_PROJECT_NODE_ID` | `production` | plain | The doorbell, to ignore other projects, and `factory.mjs`, to know which board to move cards on |
| `FACTORY_WEBHOOK_SECRET` | `production` | sensitive | The doorbell. EAS Hosting cannot deploy secrets, so sensitive. [observed] (Expo docs, 2026-11-09) |
| `FACTORY_EXPO_TOKEN` | `production` | sensitive | The doorbell, to start the workflow. The token of the Expo robot "Factory doorbell" on the `cloin` account, role Runner (permissions View and Run). That is enough to create a workflow revision from a git ref; the first card run confirms it is enough to start a run. [observed] (2026-11-09) |
| `GH_TOKEN`, `GITHUB_REPO`, `EXPO_TOKEN`, `CLAUDE_CODE_OAUTH_TOKEN` | `production` | as before | `work.yml` |

## Labels

Labels keep their ordinary meaning: `bug`, `enhancement`, `accessibility`, `testflight-feedback`, `testflight-crash`. The agent reads `bug` and `enhancement` to pick the Kind. No label carries workflow state. [confirmed] (Colin Hunt, 2026-11-09)

## Open questions

- Whether review comments on the PR should feed a revision run (flow 3) instead of a comment on the issue. Not built.
- Whether the PR verification gate (LLP 0001 §Tests) runs on the agent's PRs before they reach Review. Not built; a goal.
