# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v58.0.0/ before writing any code.

## This project

Baggins — a tag-driven packing list app. Local-only, backed by `expo-sqlite`.
See README.md for the layout and the EAS setup.

## Conventions

- Target iOS, Android, and web. A change that only works on one of them is not done.
- Install dependencies with `npx expo install <package>`, never plain `npm install <package>` — it picks the version that matches the SDK.
- Routes go in `src/app/`, components in `src/components/`, database code in `src/db/`.
- Kebab-case file names (`tag-picker.tsx`), `@/` imports for anything outside the current folder.
- Read the theme through `useTheme()` from `@/components/theme-provider`. Do not hard-code colors.
- Build settings-style screens out of `@/components/ui/form` — `Form`, `FieldGroup.Section`, and the row components. They are `@expo/ui`, so they render as a SwiftUI `Form` on iOS and a Compose list on Android.
- Reach for `@expo/ui` before a community UI library or a hand-rolled `Pressable`: sheets, toggles, sliders, pickers, segmented controls, and date pickers all have one.
- `@expo/ui`'s `List` is not virtualized. Any list whose length is driven by user data uses `LegendList`, through `ListScreen` (`@/components/ui/list-screen`). See LLP 0000.
- React Native content only enters a native form tree through `NativeContent` (`RNHostView`).
- Add a migration step in `src/db/index.ts` and bump `SCHEMA_VERSION` in the same change.

## Ad hoc updates

`--environment` picks the runtime. Each EAS environment sets `APP_VARIANT`, and the variant changes the app config, so the fingerprint and the runtime change with it. Do not set `APP_VARIANT` yourself.

| Target | Command |
| --- | --- |
| iOS simulator build (`preview-simulator`, `.preview` bundle ID) | `npx eas-cli update --channel preview --environment preview --platform ios --message "..."` |
| TestFlight and Play internal builds made by the old `preview` profile (removed 2026-12-01) | `npx eas-cli update --channel preview --environment production --message "..."` |

Both targets are on the `preview` channel. Each binary gets only the update whose runtime matches its own. New store binaries come only from `main` (LLP 0001).

## Before calling it done

```bash
npx tsc --noEmit
npm run lint
```

## Linked Literate Programming (LLP)

<!-- BEGIN LLP MANAGED BLOCK -->
Design decisions live in `llp/`. Start with [LLP 0000](./llp/0000-baggins.explainer.md), the map of the app and the rules agents must not "simplify" away. The release pipeline is [LLP 0001](./llp/0001-release-pipeline.explainer.md).

- Read the LLP that covers an area before changing it. Orient by reading `llp/foundation/`, then `llp/current/`, then the `@ref`s in the files in scope.
- When code implements a non-obvious documented decision, add `// @ref LLP NNNN#section — short gloss`. Do not annotate mechanically.
- When code that carries a `@ref` changes, check that the section still applies. Update the LLP in the same change, or remove the `@ref`.
- If code contradicts its LLP, say so. Do not silently change either one.
- Claims in LLPs are tagged `[observed]`, `[confirmed]` (a named person and a date), or `[inferred]`. Never write a reason as `[confirmed]` without a named human.
- New LLPs take the next number: `llp/NNNN-slug.type.md`, with the metadata header (`Type`, `Status`, `Systems`, `Author`, `Date`).
- Delivery: open a **draft** pull request against `main` (`.llp/policy.json`). Do not push to `main`.

Skills (in `.claude/skills/`, from ccheever/llp v0.5.2; update with `/llp-adopt update`): orient = context before coding · create = author one LLP · review = LLP review loop · adopt = set up LLP, install/update the skills · maintain = drift / pre-PR / reconcile / retire / curate · super-refine = dual-model refine-until-ready · ship = tasks done end to end
<!-- END LLP MANAGED BLOCK -->
