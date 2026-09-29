import type { Href } from 'expo-router';

export type TroubleshootingItem = {
  slug: string;
  title: string;
  /** Verbatim from the linked source. */
  quote: string[];
  source: { label: string; href: Href };
  example?: { label: string; href: Href };
};

export const UPDATES_TROUBLESHOOTING: TroubleshootingItem[] = [
  {
    slug: 'bundle-diffs',
    title: 'Bundle diffs not calculating efficiently',
    quote: [
      'EAS Update uses the bsdiff algorithm to generate bundle patches.',
      'A patch is served only when:',
      "It's meaningfully smaller than the full bundle. If it isn't, EAS Update serves the full bundle instead.",
      'It can be computed efficiently. If generating the patch is too resource intensive, EAS Update serves the full bundle instead.',
    ],
    source: {
      label: 'docs.expo.dev / Bundle diffing / Patch generation and serving',
      href: 'https://docs.expo.dev/eas-update/bundle-diffing/#patch-generation-and-serving',
    },
    example: { label: 'prospre/prospre#267', href: 'https://github.com/prospre/prospre/pull/267/changes' },
  },
];
