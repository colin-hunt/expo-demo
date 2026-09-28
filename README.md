# Baggins

A tag-driven packing list app for iOS, Android, and web. Tag your items once
(`beach`, `cold`, `work`), tag a trip the same way, and the packing list builds
itself. Everything lives in a local `expo-sqlite` database — no account, no
server, no network call.

Built on Expo SDK 57 with Expo Router, and wired into EAS for builds, updates,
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
| Items | Everything you own that could be packed, with its tags and default quantity |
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
  production install can pull staging's updates off `preview` and go back again.

### EAS bento (web only)

`/eas` is a bento grid of EAS products that fills the viewport at every width,
one tile per product, each linking to a page at `/eas/<product>`. It is reached
from the **EAS** entry in the web tab bar. The route group redirects to `/` on
iOS and Android and is never in the native tab bar.

These pages do not use the app theme. They follow expo.dev instead, through a
small design system in `src/components/eas/`: `design.ts` holds the tokens
(Radix slate palette, Inter and JetBrains Mono, radii, spacing, breakpoints),
`primitives.tsx` the pieces built from them, `icons.tsx` the product glyphs,
`art.tsx` the illustrations drawn from the tokens where expo.dev has no
transparent artwork that fits a tile. Store and IDE marks under `assets/images/eas/logos`
are Apple's and Google's; the App Store and Google Play SVGs are public domain
on Wikimedia Commons, the Android Studio icon is CC BY 2.5, and the Xcode icon
is Apple's app icon.
The product list, copy, commands, illustrations, and tile placement per layout
live in `src/constants/eas-products.ts`. A product page is one line:
`<ProductPage slug="build" />` with the demo as children.

## App variants

Three builds install side by side on one device. Each has its own bundle
identifier, name, icon, and URL scheme:

| Variant | Bundle ID / package | Name | Scheme | Build profile | EAS environment | Update channel |
| --- | --- | --- | --- | --- | --- | --- |
| `production` | `lol.cloin.expodemo` | Baggins | `expodemo` | `production` | `production` | `production` |
| `preview` | `lol.cloin.expodemo.preview` | Baggins (Preview) | `expodemo.preview` | `preview` | `preview` | `preview` |
| `development` | `lol.cloin.expodemo.dev` | Baggins (Dev) | `expodemo.dev` | `development` | `development` | `development` |

`app.config.ts` picks the variant from `APP_VARIANT`. `app.json` stays the base
layer and holds everything that does not vary. The slug, EAS project, and bundle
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

`.eas/workflows/` holds seven:

| File | Trigger | What it does |
| --- | --- | --- |
| `pr-previews.yml` | Push to an open PR | Reuses or builds a dev client per platform, publishes the JS to a branch named after the PR, deploys a web preview to EAS Hosting aliased `pr-<number>`, comments install links and the web URL on the PR |
| `staging.yml` | Push to `staging` | Preview build to TestFlight and Play internal, or an OTA update on `preview` |
| `production.yml` | Push to `main` | Store build and App Store submission, or an OTA update on `production` at 100% |
| `testflight-feedback.yml` | TestFlight screenshot feedback | Files a GitHub issue with the screenshot attached |
| `claude.yml` | Manual dispatch | Runs a markdown prompt from `prompts/` on an EAS runner |
| `pr-preview-simulator.yml` | `/preview` comment on a PR | Repacks or builds a simulator app and posts a browser-drivable cloud simulator link |
| `persona-swarm.yml` | Manual dispatch | Repacks or builds a simulator app, then runs the five personas in `personas/` in parallel, each on its own EAS Simulator session driven by Claude Code, and logs every session in a doc job |

Each route is decided by a fingerprint job: native unchanged means an over-the-air
update, native changed means a new build.

### Persona swarm

```bash
eas workflow:run .eas/workflows/persona-swarm.yml
```

Five personas (`personas/*.yaml`, schema in `personas/_SCHEMA.md`) each get a
fresh cloud simulator with the same build installed. In every session Claude
Code follows `prompts/persona-test.md`: it briefs a driver subagent with only
what that persona is allowed to know, the driver taps through the app from a
directory holding no source, and the lead writes `report.md`, `handoff.yaml`,
and the step screenshots to the job's artifact. The final doc job lists every
session with its outcome and a link to its page on expo.dev, which keeps the
screen recording.

It needs `EXPO_TOKEN` and `CLAUDE_CODE_OAUTH_TOKEN` in the `preview` EAS
environment. Cost per run: one repack or build, five billed simulator sessions
capped at `max_minutes` each (default 40), and five Claude Code runs on Opus.

## Data

The database is created and migrated on first launch by `src/db/index.ts`, which
seeds a starter set of tags and items. Migrations are numbered with
`PRAGMA user_version`; add a step and bump `SCHEMA_VERSION` together.

Settings has JSON export and import for the whole database. The backup format
key is `packlist-backup`, kept from before the app was renamed so existing
backup files still import.

## Learn more

- [Expo documentation](https://docs.expo.dev/)
- [Expo Router](https://docs.expo.dev/router/introduction/)
- [EAS Update](https://docs.expo.dev/eas-update/introduction/)
