# LLP 0000: Baggins

**Type:** Explainer
**Status:** Draft
**Systems:** Core
**Role:** Root
**Author:** Colin Hunt / Claude
**Date:** 2026-10-28
**Related:** LLP 0001

## Overview

Baggins is a tag-driven packing list app for iOS, Android, and web. Items and trips carry tags; a trip's packing list is built from the items that share its tags. All data is local, in an `expo-sqlite` database. There is no account and no server. [observed] `README.md`

How to build, run, and release the app is in [`README.md`](../README.md). Coding conventions are in [`AGENTS.md`](../AGENTS.md). This document does not repeat them. It records where things are and which rules an agent must not "simplify" away.

**Provenance.** Each claim carries a tag. `[observed]` means seen in the code or docs (the location is given). `[confirmed]` means a named maintainer said so on the given date. `[inferred]` means an unverified guess. The app code was written mostly by AI agents, so most rationale is `[observed]`, not a human decision. [confirmed] (Colin Hunt, 2026-10-28)

## Map

| Subsystem | Where | What it holds |
|---|---|---|
| Routes | `src/app/` | Four tabs, each a group with its own stack: `(index)` trips, `(items)`, `(tags)`, `(settings)` with `developer/` under it. [observed] |
| Data layer | `src/db/` | Schema, migrations, queries, JSON backup. [observed] |
| Packing domain | `src/domain/`, `src/db/queries/` | Tag expansion, trip build/lock/complete, quantity scaling. [observed] |
| UI system | `src/components/`, `src/components/ui/`, `src/constants/` | Theme, `@expo/ui` form rows, list screens. [observed] |
| App variants and config | `app.config.ts`, `app.json`, `eas.json` | Three side-by-side builds chosen by `APP_VARIANT`; version from `APP_VERSION`. [observed] |
| Release pipeline | `.eas/workflows/`, `.eas/scripts/`, `fastlane/`, `store/` | PR previews, merge-to-main shipping, store releases, hotfixes. See [LLP 0001](./0001-release-pipeline.explainer.md). |
| Agent automation | `.eas/workflows/`, `prompts/`, `personas/`, `.eas/persona/`, `.eas/scripts/factory.mjs`, `.github/workflows/factory.yml` | One agent started by the `ready` label on an issue (`issue-to-pr.yml`, LLP 0002), `/prove-it` on pull requests, and the persona swarm. Described in `README.md`. [observed] |
| Observability | `src/app/_layout.tsx` | `expo-observe` configuration. [observed] |

## Constraints

### Confirmed

- **Hand-edited quantities never rescale.** When the user edits a packing quantity by hand, later changes to trip dates or to the item's per-day rate must not change it. Otherwise the number looks random to the user. Code: `quantity_locked = 1` in `src/db/queries/quantities.ts:5-8`. [confirmed] (Colin Hunt, 2026-10-28)
- **Completed trips never rescale.** A completed trip is history. No rescale touches it. Code: `t.completed_at IS NULL` filter in `src/db/queries/quantities.ts:59-63`. [confirmed] (Colin Hunt, 2026-10-28)
- **User-data lists use LegendList.** New lists whose length comes from user data use `LegendList`, through `ListScreen` (`src/components/ui/list-screen.tsx`). LegendList performs better than `FlatList`. This choice can change later. [confirmed] (Colin Hunt, 2026-10-28)
  - The trip screen still uses `FlatList` (`src/app/(index)/trips/[id].tsx:1034`). [observed] It is a candidate to move; no reason to keep it was given.

### Observed (not yet confirmed by a maintainer)

- **Fresh installs skip the migration steps.** `migrate()` runs `SCHEMA_V1` on an empty database and sets `user_version` straight to `SCHEMA_VERSION` (`src/db/index.ts:33-39`). So `src/db/schema.ts` must already hold every column that a migration step adds. A new column needs three changes together: the column in `schema.ts`, a guarded (`hasColumn`) step in `migrate()`, and a `SCHEMA_VERSION` bump. [observed] The maintainer did not make this design and has no view on it (2026-10-28).
- **Quantities are stored, not computed on read.** A trip's packing quantity is scaled when the entry is created (`src/db/queries/trips.ts:89-92`) and rescaled only by `rescaleTripEntries` / `rescaleItemEntries`. The stored number is the one the user reviews and packs against. [observed]
- **Quantity arithmetic lives in one place.** `src/domain/quantity.ts`: trip length is inclusive (Friday to Sunday is 3 days), both ends floor to local midnight, per-day amounts round up, and a per-day item on a trip with no dates keeps its fixed quantity. [observed]
- **Photos are stored in the row.** An item photo is a 512px JPEG `data:` URI in `items.photo_uri`, not a file path. A picker cache URI can be swept, `expo-file-system` has no web build, and a `blob:` URL does not survive a reload. One code path covers all three platforms, and photos travel in the JSON backup. [observed] `README.md` §Data, `src/db/schema.ts`
- **Old names are compatibility keys.** The backup format key stays `packlist-backup` (`src/db/queries/backup.ts:8-11`), and the database file stays `packlist.db` (`src/db/index.ts:15`). The app slug, EAS project, and bundle identifiers are inherited and kept, because the App Store record, credentials, and update channels are keyed to them (`README.md` §App variants). Renaming any of these breaks existing data or builds. [observed]
- **Virtualized rows read state from their data.** Edit mode and selection ride on each list entry, not on a closure in `renderItem`, because a virtualized list re-renders only from its data (`src/app/(items)/items.tsx:38-44`, same in `tags.tsx` and `trips/[id].tsx`). [observed]
- **One content plane.** `bg` and `surface` are the same color, and there is no `border` token. Rows are separated by `separator` hairlines; controls use `fill`, not outlines (`src/constants/theme.ts:3-22`). [observed]
- **Native form layout is fragile.** In `src/components/ui/form.tsx`: bottom padding goes on the `Host`, not the `FieldGroup` (padding on the SwiftUI `Form` stops rows from drawing); `useViewportSizeMeasurement` is what lets the form scroll; `NativeContent` must set both width and height on the `RNHostView`. [observed] `src/components/ui/form.tsx:33-90`
- **A tab's modal closes when its tab loses focus (iOS).** Modals live in each tab's own stack. On iOS a modal stays on screen when a link opens another tab: the link to `/settings` switched the tab under the New Item modal, and the user still saw New Item. `TabStack` pops a modal screen from its own stack when its tab is no longer focused (`closeWhenTabLosesFocus`, `src/components/tab-stack.tsx`). The user cannot change tabs while an iOS modal covers the tab bar, so only a link does this. Web and Android keep the tab bar visible, and a user who switches tabs there may come back to a half-filled form, so the rule is iOS only. Found by Expo Explore: every route captured after `/items/new` showed New Item (run 49861678231, 2026-12-16). [observed]
- **Each tab with modals has an anchor.** `unstable_settings.anchor` in `(index)`, `(items)` and `(tags)` puts the tab's root under a modal opened straight from a link, so closing it (Cancel, or the rule above) stays in that tab. Without it, a modal opened cold is the only screen in its stack, and going back leaves the tab. [observed] (Codex review of PR #162, Expo Router modal docs)
- **Observe is configured once, at module scope.** Each `Observe.configure` call replaces the whole configuration. Tag slugs are filtered from route params as user content. Network traces are limited to `u.expo.dev` because every span counts toward the event quota. [observed] `src/app/_layout.tsx:22-35`

## In flux

- **R8 is off for Android release builds.** This is a workaround until `expo-modules-core` ships keep rules for Expo Modules API 2.0 modules. The removal test is in `README.md` §Known workarounds. [observed] commit `7442e3d`
- **List component.** LegendList is the current choice, but it can change (see Confirmed).

## Questions not yet answered

- Is the three-part rule for new columns (schema + guarded step + version bump) a rule to keep, or should the migration design change?
- Should the trip screen move from `FlatList` to `ListScreen`?

## Adoption plan

LLP was adopted on 2026-10-28 with `llp-adopt` (retrofit, with a maintainer interview). This first pass wrote this document and [LLP 0001](./0001-release-pipeline.explainer.md) only. Every document is `Draft`.

**Not written yet** (write with `llp-create` when the area changes): the data layer and backup format; the packing domain (tag implications, lock/complete lifecycle); the UI system.

**Proposed `@ref` annotations** (not applied; apply only after approval):

| File | Proposed annotation |
|---|---|
| `src/db/index.ts` (above `migrate`) | `// @ref LLP 0000#observed-not-yet-confirmed-by-a-maintainer — fresh installs skip steps; schema.ts must carry every column` |
| `src/db/queries/quantities.ts` (file header) | `// @ref LLP 0000#confirmed — hand-edited quantities and completed trips never rescale` |
| `src/components/ui/list-screen.tsx` (file header) | `// @ref LLP 0000#confirmed — user-data lists use LegendList` |
| `src/db/queries/backup.ts` (`format` field) | `// @ref LLP 0000#observed-not-yet-confirmed-by-a-maintainer — packlist-backup is a compatibility key` |
| `.eas/scripts/app-version.mjs` (file header) | `// @ref LLP 0001#versions — how the version is worked out` |
| `.eas/workflows/main-deploy-mobile.yml` (header comment) | `# @ref LLP 0001#main-deploy-mobile-workflow` |
