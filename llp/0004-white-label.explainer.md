# LLP 0004: White-label brands

**Type:** Explainer
**Status:** Draft
**Systems:** App config, CI, Release
**Author:** Colin Hunt / Claude
**Date:** 2026-12-16
**Related:** LLP 0001, LLP 0003

## Summary

A small, real version of a white-label setup: one repository and one `app.config.ts` make several branded apps, each in its own EAS project. The environment variable `BRAND` picks the brand. Colin chose this shape for a customer that ships about 23 brands of one React Native app (Colin, 2026-12-16) [confirmed].

## Brand selection

- `brands.json` lists the brands. `app.config.ts` applies one entry on top of `app.json`. [observed]
- Baggins has an empty entry. `app.json` is Baggins, so with `BRAND` unset the evaluated config is byte-for-byte the same as before brands existed, and so is the iOS fingerprint (checked for `production`, `preview` and `development` on 2026-12-16). Keep Baggins empty: moving its values into `brands.json` changes nothing at runtime but makes that check harder to read. [observed]
- A brand replaces: name, slug, owner, EAS project ID, update URL, bundle ID and package, scheme, icon, Android adaptive icon, splash colour and image, and the brand name in the permission strings. [observed]
- The in-app accent colour comes from `extra.brand`, read in `src/constants/brand.ts`. Baggins has no `extra.brand`, so its palette is `THEME` unchanged. [observed]
- An unknown `BRAND` throws, so a typo cannot quietly build Baggins into another brand's project. [observed]

## Which EAS project a run belongs to

- `eas-cli` reads the project ID from the evaluated app config. With `BRAND=epignosis` in the shell, `eas workflow:run`, `eas env:*` and `eas workflow:runs` all go to @cloin/expo-demo-white-label. [observed]
- Inside a workflow, jobs evaluate the app config again. They get `BRAND` from the project's own EAS environment variables (`BRAND=epignosis` on the Epignosis project, none on Baggins). The workflow's `brand` input does not set `BRAND`; its `check_brand` job only fails the run when the input and the project disagree. [observed]

## The release workflow

- `release-brand.yml` runs by hand only. The customer's release process (all brands at once, or one at a time after approvals) is not known yet (Colin, 2026-12-16) [confirmed]. `scripts/release-brands.sh` starts one run per brand.
- Builds use the `white-label-simulator` profile, on the `white-label` channel, so a release does not replace the update that `main-simulator-preview.yml` keeps on `preview`. [observed]
- The update job waits for the build. The first run published them in parallel, the build's own bundle came out newer than the update, and the app said "The server sent an update, but the selection policy rejected it" (2026-12-16). [observed]
- The update bakes `EXPO_PUBLIC_RELEASE_NOTE` into its bundle. The home screen shows that note with the running update ID; the build's own bundle has no note. The proof job waits for the exact update ID, so an older update or a note that matches other text cannot pass it. [observed]

## GitHub triggers and two projects

- One GitHub repository can be linked to both projects at the same time. A single `/preview` comment on PR #160 started `pr-preview-simulator.yml` on both projects (2026-12-16). The link to the Epignosis project was removed after the test, because every push to `main` would otherwise also run `main-deploy-mobile.yml` on it. [observed]
- So a GitHub-triggered workflow runs on every project linked to the repository, each with that project's environment variables. Workflows for a multi-brand repository either stay manual, or check the project's `BRAND` before they do anything. [inferred]
