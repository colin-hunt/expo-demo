import { ConfigContext, ExpoConfig } from 'expo/config';

import BRANDS from './brands.json';

type VariantOverrides = {
  idSuffix?: string;
  nameSuffix?: string;
  schemeSuffix?: string;
  iosIcon?: string;
  adaptiveIconBackgroundColor?: string;
  addGeneratedScheme?: boolean;
};

const VARIANTS: Record<string, VariantOverrides> = {
  production: {},
  preview: {
    idSuffix: '.preview',
    nameSuffix: ' (Preview)',
    schemeSuffix: '.preview',
    iosIcon: './assets/expo-preview.icon',
    adaptiveIconBackgroundColor: '#8B5CF6',
  },
  development: {
    idSuffix: '.dev',
    nameSuffix: ' (Dev)',
    schemeSuffix: '.dev',
    iosIcon: './assets/expo-dev.icon',
    adaptiveIconBackgroundColor: '#FF6B00',
    addGeneratedScheme: true,
  },
};

const variant = VARIANTS[process.env.APP_VARIANT ?? ''] ?? VARIANTS.development;

type BrandOverrides = Partial<(typeof BRANDS)['epignosis']>;

const brandId = process.env.BRAND || 'baggins';
if (!Object.hasOwn(BRANDS, brandId)) {
  throw new Error(`Unknown BRAND "${brandId}". Brands: ${Object.keys(BRANDS).join(', ')}`);
}
const brand: BrandOverrides = BRANDS[brandId as keyof typeof BRANDS];

// app.json is Baggins, and Baggins has no entry of its own in brands.json: with
// BRAND unset the config is exactly what it was before brands existed.
// @ref LLP 0004#brand-selection — keep Baggins' entry empty
function withBrand(config: ConfigContext['config']): ConfigContext['config'] {
  if (!brand.projectId) return config;
  const rename = (text: string) => text.replace(/Baggins/g, brand.name!);

  return {
    ...config,
    name: brand.name,
    slug: brand.slug,
    owner: brand.owner,
    scheme: brand.scheme,
    icon: brand.icon,
    ios: { ...config.ios, bundleIdentifier: brand.bundleIdentifier, icon: brand.icon },
    android: {
      ...config.android,
      package: brand.bundleIdentifier,
      adaptiveIcon: {
        ...config.android!.adaptiveIcon,
        foregroundImage: brand.androidForegroundImage,
        monochromeImage: brand.androidForegroundImage,
        backgroundColor: brand.color,
        backgroundImage: undefined,
      },
    },
    plugins: (config.plugins ?? []).map((plugin) => {
      if (!Array.isArray(plugin)) return plugin;
      const [name, options] = plugin;
      if (name === 'expo-splash-screen') {
        return [name, { ...options, backgroundColor: brand.color, image: brand.splashImage }];
      }
      if (name === 'expo-image-picker') {
        return [
          name,
          {
            ...options,
            photosPermission: rename(options.photosPermission),
            cameraPermission: rename(options.cameraPermission),
          },
        ];
      }
      return plugin;
    }),
    web: { ...config.web, favicon: brand.icon },
    updates: { ...config.updates, url: `https://u.expo.dev/${brand.projectId}` },
    extra: {
      ...config.extra,
      eas: { ...config.extra?.eas, projectId: brand.projectId },
      brand: { id: brandId, name: brand.name, accent: brand.accent },
    },
  };
}

export default ({ config }: ConfigContext): ExpoConfig => withVariant(withBrand(config));

const withVariant = (config: ConfigContext['config']): ExpoConfig => ({
  ...config,
  slug: config.slug!,
  name: config.name! + (variant.nameSuffix ?? ''),
  // The marketing version is a label the workflows work out from EAS state
  // (main-deploy-mobile.yml's Next Version, .eas/scripts/app-version.mjs) and
  // pass in as APP_VERSION on every build and update. It is not part of the fingerprint runtime. app.json's 0.0.0 is
  // the local-dev fallback only.
  version: process.env.APP_VERSION ?? config.version,
  scheme: (config.scheme as string) + (variant.schemeSuffix ?? ''),
  ios: {
    ...config.ios,
    bundleIdentifier: config.ios!.bundleIdentifier + (variant.idSuffix ?? ''),
    icon: brand.icon ?? variant.iosIcon ?? config.ios!.icon,
  },
  android: {
    ...config.android,
    package: config.android!.package + (variant.idSuffix ?? ''),
    adaptiveIcon: {
      ...config.android!.adaptiveIcon,
      ...(!brand.color && variant.adaptiveIconBackgroundColor && {
        backgroundColor: variant.adaptiveIconBackgroundColor,
        backgroundImage: undefined,
      }),
    },
  },
  plugins: [
    ...(config.plugins ?? []),
    ['expo-dev-client', { addGeneratedScheme: variant.addGeneratedScheme ?? false }],
  ],
});
