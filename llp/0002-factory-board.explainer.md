# LLP 0002: Factory Board

**Type:** Explainer
**Status:** Draft
**Systems:** Agents, CI, Board
**Author:** Colin Hunt / Claude
**Date:** 2026-11-09
**Related:** LLP 0001

## Summary

Work on Baggins is driven by issues: bugs, improvements, new features. One label, `ready`, hands an issue to one agent. The agent does the work and moves the issue's card on a GitHub project board as it goes. The board is the view of where everything stands; the label is the only command. This replaces the two label-driven issue agents (`issue-repro`, `issue-fix`), their GitHub Action doorbell, and their fifteen state labels, deleted on 2026-11-09. Git history keeps them. [confirmed] (Colin Hunt, 2026-11-09)

The first target is a bug issue through the whole path: label, reproduction, fix, proof, PR, review, merge. Features go through the same agent and are tightened after that. [confirmed] (Colin Hunt, 2026-11-09)

An earlier version of this design started the agent from a drag on the board. GitHub exposes card moves only as an organization webhook, which forced a second GitHub owner, a webhook receiver in the web deploy, a robot token and three secrets. Colin judged that too much machinery for one drag and chose the label. [confirmed] (Colin Hunt, 2026-11-09)

The code is in this repository. The board is configured on GitHub and is not versioned, so [The board](#the-board) and [Configured on GitHub](#configured-on-github) are the record of that configuration. Nothing in the repo checks the board against this document. [confirmed] (Colin Hunt, 2026-11-09)

## The label

`ready` is the one label that carries workflow state. You add it to an open issue; `.github/workflows/factory.yml` starts `work.yml`; the agent removes it when it takes the issue. Adding it again, after you answer a question or send a PR back, starts a fresh run. Only collaborators can add labels, so only collaborators can start a run, and the agent never adds the label itself. [confirmed] (Colin Hunt, 2026-11-09)

All other labels keep their ordinary meaning: `bug`, `enhancement`, `accessibility`, `testflight-feedback`, `testflight-crash`. The agent reads `bug` and `enhancement` to pick the Kind. [confirmed] (Colin Hunt, 2026-11-09)

## The board

```
Inbox ──(you add `ready`)──► Working ──► Review ──(you merge)──► Done
                                │
                                └──► Needs you ──(you answer, add `ready`)──► Working
```

| Column | Who moves a card in | Meaning |
|---|---|---|
| Inbox | GitHub, when an issue is opened | New. Nothing runs until you add `ready`. |
| Working | The agent | A run owns the issue. The card links the run. |
| Needs you | The agent | Stopped with one question. Answer in a comment, add `ready`. |
| Review | The agent | A PR with evidence waits for you. Merge, or close. |
| Done | GitHub, on merge or close | Shipped, or closed on purpose. |

Fields on a card, beside Status:

| Field | Type | Values | Set by |
|---|---|---|---|
| Waiting on | single select | You, Agent | The agent. The "Lanes" view groups by it: your lane and the agent's lane. |
| Kind | single select | Bug, Feature | The agent, from the `bug` or `enhancement` label or its own reading. |
| Run | text | the run's URL on expo.dev | The agent, when it takes the card. |

The names above are the contract. `.eas/scripts/factory.mjs` refers to the label, columns, fields and options by these names and stops with a message if one is missing. Renaming a column means changing it there too. [confirmed] (Colin Hunt, 2026-11-09)

## The three flows

1. **Issue to PR.** A new issue lands in Inbox. You read it and add `ready`. The agent drops the label, moves the card to Working, posts one comment with the run link, reproduces the bug or walks to where the feature goes, makes the change on a branch from `main`, relaunches, replays, runs the checks, and opens a PR that closes the issue. The card moves to Review and the comment is updated with the PR link. [confirmed] (Colin Hunt, 2026-11-09)
2. **The agent needs you.** It stops for one of three reasons: it cannot reproduce the report, the diff is over the size limit, or the issue leaves a product decision open. The card moves to Needs you and the comment holds one question. You answer in a comment and add `ready`. The next run reads the whole thread, so your answer is its instruction. [confirmed] (Colin Hunt, 2026-11-09)
3. **You send a PR back.** Close the PR without merging and the issue stays where it is. Comment on the issue with what to change and add `ready`; the agent starts over from `main`. Review comments on the PR itself are not read in this version. [inferred]

One agent handles bugs and features. The earlier design had a human gate between reproduction and fix; the one agent keeps the reproduction as the proof inside one run and stops in Needs you when it cannot reproduce. [confirmed] (Colin Hunt, 2026-11-09)

## Rules

- Only `ready` starts a run. The agent never adds it. [confirmed] (Colin Hunt, 2026-11-09)
- One run per issue. The agent consumes the label first, then checks the card: if the card is already in Working, the run stops and does nothing. [confirmed] (Colin Hunt, 2026-11-09)
- One comment per run, edited as the run goes: run link, then result. [confirmed] (Colin Hunt, 2026-11-09)
- The agent never merges. The merge is yours, and `main.yml` ships it (LLP 0001). [confirmed] (Colin Hunt, 2026-11-09)
- Size limit on the diff, enforced on the real diff by `publish.sh`: 5 files and 150 lines for a bug, 15 files and 600 lines for a feature, and never `package.json`, app config, `eas.json`, `.eas/`, `.github/`, native directories or a lockfile. Tests and Maestro flows do not count. Over the limit, the agent asks instead of opening a PR. The bug limit is the old fix agent's; the feature limit is a first guess to tighten after the first PRs. [inferred]
- Cost cap per run: one dev-client build only when no build matches the fingerprint, one simulator session capped at `max_minutes` (default 60), one Claude Code run. [observed]

## The pieces

| Piece | Where | What it does |
|---|---|---|
| Doorbell | `.github/workflows/factory.yml` | On `ready` added to an open issue, runs `eas workflow:run work.yml` with the issue number, from the default branch. Comments on the issue if the dispatch itself fails. Holds the repository's `EXPO_TOKEN` secret and nothing else. |
| Agent | `.eas/workflows/work.yml`, `prompts/work.md`, `.eas/scripts/factory.mjs`, `work.sh`, `publish.sh`, `start-simulator.sh` | Takes the issue, builds or reuses a dev client, runs Claude Code against an EAS Simulator session with Metro over a tunnel, enforces the size limit, opens the PR, moves the card. Every GitHub and board write is deterministic shell in `factory.mjs`; Claude Code never holds a token. |
| Board | GitHub Projects, owned by `colin-hunt` | Five Status columns, three fields, two board views, three built-in automations. The view, not the command. |
| Ship | `main.yml`, `release.yml` | Unchanged. LLP 0001. |

### Why a label and a GitHub Action

- GitHub Actions can trigger on an issue label; EAS workflows cannot. The Action is the smallest bridge: one job, one command. [observed] (GitHub docs, Expo docs, 2026-11-09)
- A user-owned project fires no webhooks, and GitHub Actions has no trigger for project events, so the board cannot be the command without an organization webhook and a receiver. [observed] (GitHub docs, 2026-11-09)
- The board writes need only the `project` scope on `GH_TOKEN`, which already has it for the user-owned project. [inferred]

## Configured on GitHub

Done once, by hand. This list is the record.

1. **The label.** `ready`, color `#1f6feb`, description "Start the factory agent on this issue. Removed when a run takes it." Created 2026-11-09. [observed]
2. **The project.** User-owned, "Baggins factory": https://github.com/users/colin-hunt/projects/2, node id `PVT_kwHOAV7-G84Bq4bG`. Status options exactly: Inbox, Working, Needs you, Review, Done. Fields: Waiting on (You, Agent), Kind (Bug, Feature), Run (text). Two board views: "Board" by Status, and "Lanes" by Status grouped by Waiting on. The grouping is set by hand: the API's view configuration only sets visible fields. [observed] (2026-11-09)
3. **Built-in automations**, on the project's Workflows page: auto-add issues from `colin-hunt/expo-demo` with Status Inbox; "Item closed" and "Pull request merged" set Status to Done. These have no API. [observed] (GitHub docs, 2026-11-09)
4. **The repository secret.** `EXPO_TOKEN` for Actions, already present, used by `factory.yml` to start the run. [observed] (2026-11-09)

## Environment

| Variable | Where | Visibility | Used by |
|---|---|---|---|
| `FACTORY_PROJECT_NODE_ID` | `production` | plain | `factory.mjs`, to know which board to move cards on |
| `GH_TOKEN`, `GITHUB_REPO`, `EXPO_TOKEN`, `CLAUDE_CODE_OAUTH_TOKEN` | `production` | as before | `work.yml`. `GH_TOKEN` needs issues, pull requests, contents and projects: read and write. |

## Open questions

- Whether review comments on the PR should feed a revision run (flow 3) instead of a comment on the issue. Not built.
- Whether the PR verification gate (LLP 0001 §Tests) runs on the agent's PRs before they reach Review. Not built; a goal.
- The feature path is untried. After the first bug goes through, run one `enhancement` issue and tighten the feature limit and the prompt from what it does. [inferred]
