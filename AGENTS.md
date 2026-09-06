# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v57.0.0/ before writing any code.

## This project

Baggins — a tag-driven packing list app. Local-only, backed by `expo-sqlite`.
See README.md for the layout and the EAS setup.

## Conventions

- Target iOS, Android, and web. A change that only works on one of them is not done.
- Install dependencies with `npx expo install <package>`, never plain `npm install <package>` — it picks the version that matches the SDK.
- Routes go in `src/app/`, components in `src/components/`, database code in `src/db/`.
- Kebab-case file names (`tag-picker.tsx`), `@/` imports for anything outside the current folder.
- Read the theme through `useTheme()` from `@/components/theme-provider`. Do not hard-code colors.
- Add a migration step in `src/db/index.ts` and bump `SCHEMA_VERSION` in the same change.

## Before calling it done

```bash
npx tsc --noEmit
npm run lint
```
