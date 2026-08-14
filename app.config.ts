import { ConfigContext, ExpoConfig } from 'expo/config';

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

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  slug: config.slug!,
  name: config.name! + (variant.nameSuffix ?? ''),
  scheme: (config.scheme as string) + (variant.schemeSuffix ?? ''),
  ios: {
    ...config.ios,
    bundleIdentifier: config.ios!.bundleIdentifier + (variant.idSuffix ?? ''),
    icon: variant.iosIcon ?? config.ios!.icon,
  },
  android: {
    ...config.android,
    package: config.android!.package + (variant.idSuffix ?? ''),
    adaptiveIcon: {
      ...config.android!.adaptiveIcon,
      ...(variant.adaptiveIconBackgroundColor && {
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
