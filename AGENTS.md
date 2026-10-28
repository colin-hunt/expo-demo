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
- `@expo/ui`'s `List` is not virtualized. Any list whose length is driven by user data uses `FlatList`.
- React Native content only enters a native form tree through `NativeContent` (`RNHostView`).
- Add a migration step in `src/db/index.ts` and bump `SCHEMA_VERSION` in the same change.

## Ad hoc updates

`--environment` picks the runtime. Each EAS environment sets `APP_VARIANT`, and the variant changes the app config, so the fingerprint and the runtime change with it. Do not set `APP_VARIANT` yourself.

| Target | Command |
| --- | --- |
| iOS simulator build (`preview-simulator`, `.preview` bundle ID) | `npx eas-cli update --channel preview --environment preview --platform ios --message "..."` |
| TestFlight and Play internal builds (`preview` profile, which extends `production`) | `npx eas-cli update --channel preview --environment production --message "..."` |

Both targets are on the `preview` channel. Each binary gets only the update whose runtime matches its own.

## Before calling it done

```bash
npx tsc --noEmit
npm run lint
```
