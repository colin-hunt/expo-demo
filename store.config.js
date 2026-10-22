// The App Store listing, in the EAS Metadata format. release.yml pushes it
// with `eas metadata:push` after the build is uploaded, between creating the
// App Store version and submitting it. Only the fields here are written; what
// is not here stays as App Store Connect has it.
//
// This file is dynamic so the release can target itself:
//   APP_VERSION    the App Store version to edit. release.yml sets it to the
//                  version it just built. Unset, EAS Metadata edits the latest
//                  version in App Store Connect.
//   RELEASE_NOTES  the "What's New" text for that version.
//
// `eas metadata:pull --profile production` refreshes the text from App Store
// Connect into store.config.json (this file's name with the extension swapped);
// fold what you want to keep back in here. Validate with `eas metadata:lint`.
// Format: https://docs.expo.dev/eas/metadata/schema/
//
// Text below mirrors the Play listing in store/play/metadata/en-US. The
// keywords are a starting set drawn from it; adjust in App Store Connect's
// terms. Categories, age rating, copyright and review contact are left to
// App Store Connect on purpose: pull them once with metadata:pull before
// adding them here.

/* global __dirname */
const fs = require('node:fs');
const path = require('node:path');

const play = (file) =>
  fs.readFileSync(path.join(__dirname, 'store/play/metadata/en-US', file), 'utf8').trim();

module.exports = {
  configVersion: 0,
  apple: {
    ...(process.env.APP_VERSION ? { version: process.env.APP_VERSION } : {}),
    release: {
      // Matches `automatic_release: true` in the fastlane submit_review lane.
      automaticRelease: true,
    },
    info: {
      'en-US': {
        title: play('title.txt'),
        description: play('full_description.txt'),
        promoText: play('short_description.txt'),
        keywords: ['packing list', 'travel', 'trip', 'checklist', 'luggage', 'vacation', 'suitcase'],
        releaseNotes: (process.env.RELEASE_NOTES ?? '').trim() || 'Bug fixes and improvements.',
        supportUrl: 'https://cloin-expo-demo.expo.app',
        privacyPolicyUrl: 'https://cloin-expo-demo.expo.app/privacy',
      },
    },
  },
};
