# Baggins

A tag-driven packing list app for iOS, Android, and web. Tag your items once
(`beach`, `cold`, `work`), tag a trip the same way, and the packing list builds
itself. Everything lives in a local `expo-sqlite` database — no account, no
server, no network call.

Built on the Expo SDK 58 beta with Expo Router, and wired into EAS for builds, updates,
and store delivery.

## Get started

```bash
npm install
npx expo start
```

The app runs in a development build, on the web, or on a simulator. It is not
compatible with Expo Go — `expo-sqlite`, `expo-updates`, and the native tab bar
all need a build of their own.

## The app

Four tabs, each its own stack:

| Tab | What it does |
| --- | --- |
| Trips | Trip list, then the packing list for one trip: build, review, lock, pack |
| Items | Everything you own that could be packed, with its tags, default quantity, and an optional photo |
| Tags | The tags that drive the suggestions, including implied tags |
| Settings | Theme, JSON export and import, and the developer screens |

Source layout:

```
src/
├── app/                  # Routes. One group per tab, each with its own Stack.
│   ├── (index)/          #   Trips
│   ├── (items)/          #   Items
│   ├── (tags)/           #   Tags
│   └── (settings)/       #   Settings, and developer/ underneath it
├── components/           # Shared UI. ui/ holds the primitives.
├── constants/            # Theme colors, spacing, tag palette
├── db/                   # SQLite schema, migrations, and queries
├── domain/               # Packing rules that do not touch the database
└── hooks/
```

### Developer screens

Two screens under **Settings → Developer** demonstrate how this build gets its
JavaScript. They are deliberately kept out of the tab bar — they are not part of
packing.

- **Update** — everything `expo-updates` knows about the running bundle, plus
  buttons to check the server, download an update, and reload onto it. Also
  holds a two-tap deliberate crash, used to exercise the TestFlight feedback
  pipeline.
- **Channels** — swaps the `expo-channel-name` request header at runtime, so one
  production install can pull the preview channel's updates and go back again.

Both screens come from
[`react-native-ota-debug-screens`](https://github.com/colin-hunt/react-native-ota-debug-screens).
The route files only theme them and pass in the channels testers may switch
to — change that list in `src/app/(settings)/developer/channel.tsx`.

## App variants

Three builds install side by side on one device. Each has its own bundle
identifier, name, icon, and URL scheme:

| Variant | Bundle ID / package | Name | Scheme | Build profile | EAS environment | Update channel |
| --- | --- | --- | --- | --- | --- | --- |
| `production` | `lol.cloin.expodemo` | Baggins | `expodemo` | `production` | `production` | `production` |
| `preview` | `lol.cloin.expodemo.preview` | Baggins (Preview) | `expodemo.preview` | `preview` | `preview` | `preview` |
| `development` | `lol.cloin.expodemo.dev` | Baggins (Dev) | `expodemo.dev` | `development` | `development` | `development` |

`app.config.ts` picks the variant from `APP_VARIANT`, and the version from
`APP_VERSION`, which every workflow build and update sets (see
[Releasing](#releasing)); `app.json`'s `0.0.0` is the local-dev fallback.
`app.json` stays the base layer and holds everything that does not vary. The slug, EAS project, and bundle
identifiers are inherited from the project this app was built on top of, and are
kept because the App Store record, the credentials, and the update channels are
all keyed to them.

`APP_VARIANT` lives in the EAS environments, so `eas build` and `eas update`
read it with nothing set locally. For local commands, pull it once:

```bash
eas env:pull --environment development   # writes .env.local
npx expo prebuild --clean                # only when the native project should switch identity
```

Pull again after switching variants. With no `.env.local` at all, the config
falls through to the development identity — production identity only ever comes
from asking for it.

The `development` variant is a development build (`expo-dev-client`), and it is
the only variant that answers the `exp+expo-demo` link behind the dev server QR
code. No workflow builds it — make one on demand:

```bash
eas build --profile development --platform ios
```

Check what a variant resolves to:

```bash
npx expo config --json | jq '.name, .ios.bundleIdentifier, .android.package'
```

See the [app variants docs](https://docs.expo.dev/build-reference/variants/).

## Workflows

`.eas/workflows/` holds, among others:

| File | Trigger | What it does |
| --- | --- | --- |
| `pr-previews.yml` | Push to an open PR | Reuses or builds a dev client per platform, publishes the JS to a branch named after the PR, comments install links on the PR |
| `main.yml` | Push to `main` | Preview build to TestFlight and Play internal, or an OTA update on `preview`; an OTA update on `production` when a store build matches, otherwise "production OTA paused"; web deploy |
| `main-simulator.yml` | Push to `main` | iOS simulator build of `main` (`preview-simulator`), or an OTA update to it on `preview` |
| `release.yml` | Manual dispatch | Store release: builds both platforms with the next version, submits them with the listing, and tags the commit |
| `hotfix.yml` | Push to `release/*.x` | OTA update on `production` for the runtime that branch shipped, as the next patch on that runtime; nothing else |
| `store-screenshots.yml` | Manual dispatch | Replaces the App Store screenshots with `fastlane/screenshots`; `release.yml` does the same on every release |
| `testflight-feedback.yml` | TestFlight screenshot feedback | Files a GitHub issue with the screenshot attached |
| `claude.yml` | Manual dispatch | Runs a markdown prompt from `prompts/` on an EAS agent job |
| `pr-preview-simulator.yml` | `/preview` comment on a PR | Repacks or builds a simulator app and posts a browser-drivable cloud simulator link |
| `prove-it.yml` | `/prove-it` comment on a PR | Claude Code works through everything the PR changes on a cloud simulator and posts an evidence page: verdict, screenshots, timeline, recording |
| `persona-swarm.yml` | Manual dispatch | Repacks or builds a simulator app, then runs the five personas in `personas/` in parallel, each on its own EAS Simulator session driven by Claude Code on an EAS agent job, and logs every session in a doc job |
| `issue-repro.yml` | `needs-repro` label on an issue (via a GitHub Action), or manual dispatch | Investigates a bug report on an EAS Simulator session and posts reproduction steps and an `agent_repro` handoff block |
| `issue-fix.yml` | `assign-agent` label on an issue (via a GitHub Action), or manual dispatch | Replays an `agent_repro` reproduction on a dev client, fixes it, replays it again, and opens a PR that closes the issue |

Each route is decided by a fingerprint job: native unchanged means an over-the-air
update, native changed means a new build.

### Releasing

Merging to `main` ships. JavaScript reaches production over the air for as
long as the native layer matches the store builds, and every production
publish gets the next patch version. When a `main` run says **Production OTA
paused**, the native layer changed, and the next store release is yours to
start:

```bash
eas workflow:run .eas/workflows/release.yml -F notes="What changed"
```

Nobody picks a version number. `.eas/scripts/app-version.mjs` works it out
from EAS: a new runtime (the fingerprint differs from the latest store build)
gets the next minor, `1.4.x` → `1.5.0`; a release on the same runtime gets
the next patch; `-F major=true` asks for `2.0.0`. Preview builds of unreleased
native work carry the version the release will ship. The state lives in EAS
builds and in production update messages prefixed `vX.Y.Z:`, and nothing is
committed back.

A release that has not gone live yet can be replaced. If work lands while
1.5.0 waits for review and you want it in that release, run Release with
`-F replace_pending=true`: the run reuses 1.5.0 with a higher build number,
cancels the waiting submission, and submits the new build, so the review
clock does not restart from a new version. The version job asks App Store
Connect first and never reuses a version that already went live.

The release builds iOS and Android from the commit it runs on, uploads to
TestFlight and the Play production track, and then fastlane and EAS Metadata
take over: the App Store version is created, the listing (`store.config.js`)
and "What's New" are pushed, the build is selected; on Android `supply`
uploads the listing from `store/play/metadata` with the release notes. With
`-F submit_for_review=true` the iOS version goes to review and the Play
release goes live; without it both stay as drafts. A GitHub release `vX.Y.Z`
on the commit records what shipped. Merges to `main` then OTA to the new
build again.

Rollback for a bad OTA is `eas update:republish` on `production` (or
`eas update:roll-back-to-embedded`). There is no staged rollout on `main`;
do one deliberately from a separate manual workflow if a change needs it.

The release workflow needs these in the `production` EAS environment, besides
`EXPO_TOKEN`, `GH_TOKEN` (contents: write) and `GITHUB_REPO`:

| Variable | Type | Used by |
| --- | --- | --- |
| `ASC_KEY_ID`, `ASC_ISSUER_ID` | plain | fastlane `app_store_connect_api_key`, EAS Metadata |
| `ASC_API_KEY_P8` | file, secret | same |
| `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` | file, secret | fastlane `supply` |

EAS Build and EAS Submit keep using the credentials stored in EAS. The
variables exist only because custom jobs cannot read those; the same key can
back both.

### Hotfixing an old runtime

Once `main` has moved to a new native layer, a merge there no longer reaches
the binaries most users still run. Fix those from a release branch, cut
lazily from the tag the first time it is needed and kept after that:

```bash
git switch -c release/1.1.x v1.1.0   # once; later hotfixes start from the branch
git cherry-pick <fix landed on main>  # fix on main first, so the next release has it
git push -u origin release/1.1.x
```

`hotfix.yml` runs on every push to a branch named `release/<major>.<minor>.x`. A
feature branch under `release/` does not match. It is `main.yml`'s
production leg alone: the branch commit's fingerprint finds the store builds
for that runtime and the JavaScript goes to them as the next patch on that
runtime, `1.1.2` → `1.1.3`, whatever `main` is at. Patches are counted per
runtime, so the two lines never collide. The tag never moves; the branch is
the line of fixes, and a bug that comes back means the branch, not the tag,
was the wrong starting point.

A native hotfix cannot go over the air. Run Release from the branch:
the stores need a version above everything they already have, so it gets the
next number after the latest store build, not after the branch.

### Persona swarm

```bash
eas workflow:run .eas/workflows/persona-swarm.yml
```

Five personas (`personas/*.yaml`, schema in `personas/_SCHEMA.md`) each get a
fresh cloud simulator with the same build installed. Each persona is an EAS
agent job: Claude Code with the Expo tools and no shell, following
`prompts/persona-test.md`. A small job first hands it the prompt, the persona
file, and the reference material, since the agent cannot read files. The agent
writes itself a brief holding only what that persona is allowed to know, starts
the simulator session, taps through the app, stops the session, and writes the
report and handoff YAML in its reply, which the job log keeps. The final doc
job lists every persona job and session; the session page on expo.dev keeps
the screen recording.

It needs a Claude connection on the EAS account that owns the project. Cost
per run: one repack or build, five billed simulator sessions capped at
`max_minutes` each (default 40), and five Claude Code runs.

### Issue agents

```bash
eas workflow:run .eas/workflows/issue-repro.yml -F issue=42
eas workflow:run .eas/workflows/issue-fix.yml -F issue=42
```

Two agents, two human gates. Label an issue `needs-repro` and `issue-repro`
reads the report and the source, forms hypotheses, tests them on a cloud
simulator, and comments with the steps, the cause, and a fenced
`agent_repro: 1` YAML block. Nothing it does starts the other one: a person
reads the report and labels the issue `assign-agent`. Then `issue-fix` replays
that block on a dev client against Metro, watches it fail, writes the fix,
relaunches, watches it pass, and opens a PR from `agent-fix/issue-<n>` with
before/after captures on an unmerged `agent-proof/…` branch.

EAS workflows have no GitHub issue trigger, so a small GitHub Action,
`.github/workflows/issue-agents.yml`, watches for the two labels and starts the
matching EAS workflow on `main` with `eas workflow:run --ref`. It needs an
`EXPO_TOKEN` repository secret. A manual run with `-F issue=<n>` works too. GitHub writes live in `.eas/scripts/issue-agent.mjs`, and
Claude Code (`prompts/issue-*.md`) never sees the GitHub token. The fix
workflow enforces its scope guard on the diff itself: at most 5 files and about
150 lines, and nothing in `package.json`, app config, `eas.json`, `.eas/`,
`.github/`, or native directories.

The project board is a third way in. A GitHub organization webhook posts every
change to a card on the **Baggins factory** project to `/api/factory/github`,
an API route in `src/app/api/` that the web deploy serves (`main.yml` exports
the web build with `EXPO_WEB_OUTPUT=server` for that; the setting stays off
`app.json`, because `web` is part of the fingerprint). A drag into
**Reproducing** starts `issue-repro`, a drag into **Ready for agent** starts
`issue-fix`, with the issue's node id as the `issue` input. Every other column
starts nothing, and the agents never move a card into those two columns. The
route verifies GitHub's signature and holds no GitHub token; it needs
`FACTORY_WEBHOOK_SECRET`, `FACTORY_EXPO_TOKEN` (an Expo robot user with the
Developer role, so it can only run workflows) and `FACTORY_PROJECT_NODE_ID` as
*sensitive* variables in the `production` environment, since EAS Hosting
cannot deploy secrets. The fix agent's scope guard excludes `src/app/api/`, so
no agent can change the receiver.

Labels: `repro-running` and `fix-running` are claims; the outcomes are
`repro-confirmed`, `repro-candidate`, `repro-none`, `repro-inconclusive`,
`needs-info`, `agent-fixed`, and `agent-needs-human`. They are created on first
use. Both need `GH_TOKEN`, `GITHUB_REPO`, `EXPO_TOKEN`, and
`CLAUDE_CODE_OAUTH_TOKEN` in the `production` environment; `issue-fix` also
needs the token to have contents and pull-request write access.

### Prove it

Comment `/prove-it` on a pull request, optionally followed by anything extra to
check (`/prove-it also check dark mode`). The workflow repacks or builds a
simulator app from the PR, the same way `/preview` does, and boots it on EAS
Simulator. Then Claude Code (`prompts/prove-it.md`) reads the whole PR, makes
a checklist of every claim and visible change, and drives each one on the
device, saving a screenshot per check. It also lists what cannot be shown on a
device (CI, docs, config).

[eas-simulator-evidence](https://github.com/jacobhammerle/eas-simulator-evidence)
then stops the session, collects its recording, timeline, and metrics, and
deploys one page to `https://cloin-expo-demo--pr-<n>-proof.expo.app`. The PR gets a
short comment from the Expo bot: the verdict (`PASS`, `FAIL`, or `INCONCLUSIVE`) and
links to the page, the session's recording on expo.dev, and the run. A manual run
(`-F pr=<n>`) posts no comment. Only owners, members, and
collaborators can start a run, and the page is public. It uses the same
`production` variables as the issue agents.

## Data

The database is created and migrated on first launch by `src/db/index.ts`, which
seeds a starter set of tags and items. Migrations are numbered with
`PRAGMA user_version`; add a step and bump `SCHEMA_VERSION` together.

An item photo is held in the row as a `data:` URI, downscaled to 512px and
re-encoded as JPEG before it is stored. It is not a path to a file: the picker
returns a cache URI the system may sweep, `expo-file-system` has no web build,
and a `blob:` URL does not survive a reload. Keeping the bytes in the row costs
database size and buys one code path on all three platforms, plus photos that
ride along in the JSON backup with everything else.

Settings has JSON export and import for the whole database. The backup format
key is `packlist-backup`, kept from before the app was renamed so existing
backup files still import.

## Known workarounds

### R8 is off for Android release builds

`app.json` sets `expo-build-properties` → `android.enableMinifyInReleaseBuilds:
false`. It is temporary.

In SDK 58, R8 strips the classes behind every module written with the Expo
Modules API 2.0, because `expo-modules-core` ships no keep rules for them.
Those modules never register in a release build: `expo-crypto` 58.0.5 crashes
the app on launch (`Cannot find native module 'ExpoCrypto'`) and
`expo-haptics` 58.0.5 silently does nothing. Debug builds and iOS are not
affected. The minimal repro, with EAS builds that differ only in R8, is in
`expo-crypto-android-repro`.

The cost is size: in the repro, R8 off grows the compiled code from 4.5 MB to
20.2 MB and the APK by about 5 MB.

Remove the `expo-build-properties` entry once a release of
`expo-modules-core` ships keep rules for API 2.0 modules. Then check an
Android release build: the app launches, and haptics fire on the trip screen.

## Learn more

- [Expo documentation](https://docs.expo.dev/)
- [Expo Router](https://docs.expo.dev/router/introduction/)
- [EAS Update](https://docs.expo.dev/eas-update/introduction/)
