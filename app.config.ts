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
  // The marketing version is a label the pipeline works out from EAS state
  // (.eas/scripts/app-version.mjs) and passes in as APP_VERSION on every build
  // and update. It is not part of the fingerprint runtime. app.json's 0.0.0 is
  // the local-dev fallback only.
  version: process.env.APP_VERSION ?? config.version,
  scheme: (config.scheme as string) + (variant.schemeSuffix ?? ''),
  // The web deploy exports with API routes (`server`) so the factory's
  // webhook receiver in src/app/api/ is served. It is set only on the deploy
  // job, because `web` is part of the fingerprint: setting it in app.json
  // would read as a native change and start a store release.
  web: {
    ...config.web,
    output: (process.env.EXPO_WEB_OUTPUT as ExpoConfig['web'] extends infer W ? (W extends { output?: infer O } ? O : never) : never) ?? config.web?.output,
  },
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
