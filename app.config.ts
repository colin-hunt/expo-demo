import { ConfigContext, ExpoConfig } from 'expo/config';

// app.json stays the base layer: every stable value lives there and is spread
// through below. This file only overrides the fields that differ per variant,
// so the three builds can sit side by side on one device.
//
// APP_VARIANT is read at config-evaluation time. It comes from the EAS
// environment named by each build profile in eas.json, or from .env.local
// (`eas env:pull --environment <name>`) for local expo start/run/prebuild.
// A missing or misspelled value falls through to the development identity on
// purpose — production identity should only ever come from asking for it.

const APP_ID_PREFIX = 'com.colinhunt.expodemo';

function getAppId() {
  switch (process.env.APP_VARIANT) {
    case 'production':
      return APP_ID_PREFIX;
    case 'preview':
      return `${APP_ID_PREFIX}.preview`;
    default:
      return `${APP_ID_PREFIX}.dev`;
  }
}

function getName(base: string) {
  switch (process.env.APP_VARIANT) {
    case 'production':
      return base;
    case 'preview':
      return `${base} (Preview)`;
    default:
      return `${base} (Dev)`;
  }
}

function getScheme(base: string) {
  switch (process.env.APP_VARIANT) {
    case 'production':
      return base;
    case 'preview':
      return `${base}.preview`;
    default:
      return `${base}.dev`;
  }
}

// Icon Composer bundles (SDK 54+). Each variant is a copy of assets/expo.icon
// with a different `fill` in its icon.json, so no image editing is involved.
// Valid for ios.icon only — the other icon fields take flat images.
function getIosIcon() {
  switch (process.env.APP_VARIANT) {
    case 'production':
      return undefined; // keeps ./assets/expo.icon from app.json
    case 'preview':
      return './assets/expo-preview.icon';
    default:
      return './assets/expo-dev.icon';
  }
}

// Android has no equivalent bundle format, and the foreground artwork is a PNG
// nobody has drawn a variant of yet. Recolouring the adaptive-icon background
// gives each variant a distinct launcher icon using config alone.
// backgroundImage wins over backgroundColor, so it is dropped where a colour is set.
function getAndroidAdaptiveIconBackground() {
  switch (process.env.APP_VARIANT) {
    case 'production':
      return undefined; // keeps the backgroundImage from app.json
    case 'preview':
      return '#8B5CF6';
    default:
      return '#FF6B00';
  }
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const iosIcon = getIosIcon();
  const adaptiveIconBackground = getAndroidAdaptiveIconBackground();

  return {
    ...config,
    // ConfigContext.config is a Partial<ExpoConfig>, so these arrive as
    // `string | undefined`. app.json supplies the real values at runtime; the
    // fallbacks exist to satisfy the return type under strict mode.
    slug: config.slug ?? 'expo-demo',
    name: getName(config.name ?? 'expo-demo'),
    scheme: getScheme(typeof config.scheme === 'string' ? config.scheme : 'expodemo'),
    ios: {
      ...config.ios,
      bundleIdentifier: getAppId(),
      icon: iosIcon ?? config.ios?.icon,
    },
    android: {
      ...config.android,
      package: getAppId(),
      adaptiveIcon: adaptiveIconBackground
        ? {
            foregroundImage: config.android?.adaptiveIcon?.foregroundImage,
            monochromeImage: config.android?.adaptiveIcon?.monochromeImage,
            backgroundColor: adaptiveIconBackground,
          }
        : config.android?.adaptiveIcon,
    },
  };
};
