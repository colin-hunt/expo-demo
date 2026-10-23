// The App Store listing, in the EAS Metadata format. release.yml pushes it
// with `eas metadata:push` after the build is uploaded, between creating the
// App Store version and submitting it. Only the fields present are written;
// anything absent stays as App Store Connect has it.
//
// store.config.json beside this file is what `eas metadata:pull --profile
// production` wrote from the live listing (title, subtitle, description, the
// age-rating answers, automatic release). Refresh it with the same command;
// this file layers the per-release and repo-owned parts on top:
//
//   APP_VERSION    the App Store version to edit. release.yml sets it to the
//                  version it just built. Unset, EAS Metadata edits the latest
//                  version in App Store Connect.
//   RELEASE_NOTES  the "What's New" text for that version.
//
// Validate with `eas metadata:lint --profile production`.
// Format: https://docs.expo.dev/eas/metadata/schema/

/* global __dirname */
const path = require('node:path');

const pulled = require(path.join(__dirname, 'store.config.json'));
const { version: _pulledVersion, ...apple } = pulled.apple;
const info = apple.info['en-US'];

module.exports = {
  configVersion: pulled.configVersion,
  apple: {
    ...apple,
    // The pulled file names the version it was taken from. The release
    // decides which version to edit.
    ...(process.env.APP_VERSION ? { version: process.env.APP_VERSION } : {}),
    info: {
      'en-US': {
        ...info,
        releaseNotes: (process.env.RELEASE_NOTES ?? '').trim() || 'Bug fixes and improvements.',
        // Not in App Store Connect yet. The web deploy serves both pages.
        supportUrl: 'https://cloin-expo-demo.expo.app',
        privacyPolicyUrl: 'https://cloin-expo-demo.expo.app/privacy',
      },
    },
  },
};
