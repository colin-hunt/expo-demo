import { ConfigContext, ExpoConfig } from 'expo/config';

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

function getIosIcon() {
  switch (process.env.APP_VARIANT) {
    case 'production':
      return undefined;
    case 'preview':
      return './assets/expo-preview.icon';
    default:
      return './assets/expo-dev.icon';
  }
}

function getAndroidAdaptiveIconBackground() {
  switch (process.env.APP_VARIANT) {
    case 'production':
      return undefined;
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
