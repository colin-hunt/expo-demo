import type { DrawnArtName } from '@/components/eas/art';
import type { EasLayout } from '@/components/eas/design';

export type EasProductSlug =
  | 'updates'
  | 'simulators'
  | 'workflows'
  | 'observe'
  | 'build'
  | 'submit'
  | 'hosting'
  | 'metadata'
  | 'insights'
  | 'push-notifications';

/** A grid cell: 1-based column and row, then how many of each it spans. */
export type Cell = { column: number; row: number; columnSpan: number; rowSpan: number };

export type EasProduct = {
  /** Also the route file name under `src/app/(eas)/eas/`. */
  slug: EasProductSlug;
  name: string;
  tagline: string;
  command: string;
  /**
   * What the tile and page show for the product: an illustration from
   * expo.dev with its intrinsic aspect ratio, or one drawn in `art.tsx`.
   * `framed` is for renders that bake in a white background; they sit in a
   * card instead of floating on the tile.
   */
  art?:
    | { kind: 'image'; source: number; aspectRatio: number; framed?: boolean }
    | { kind: 'drawn'; name: DrawnArtName };
  tile: Record<EasLayout, Cell>;
};

const cell = (column: number, row: number, columnSpan = 1, rowSpan = 1): Cell => ({
  column,
  row,
  columnSpan,
  rowSpan,
});

/** Columns and rows per layout. Every layout is filled exactly, so the grid never scrolls. */
export const EAS_GRID: Record<EasLayout, { columns: number; rows: number }> = {
  large: { columns: 6, rows: 4 },
  medium: { columns: 4, rows: 5 },
  small: { columns: 2, rows: 7 },
};

/** Ordered by importance. The first entry is the hero tile. */
export const EAS_PRODUCTS: EasProduct[] = [
  {
    slug: 'updates',
    name: 'Updates',
    tagline: 'Instantly deliver live updates, bug fixes, and content changes.',
    command: 'eas update',
    art: { kind: 'image', source: require('@/assets/images/eas/update.webp'), aspectRatio: 1896 / 2241 },
    tile: { large: cell(3, 1, 2, 4), medium: cell(1, 1, 2, 3), small: cell(1, 1, 2, 2) },
  },
  {
    slug: 'simulators',
    name: 'Simulators',
    tagline: 'Run and drive your app on iOS and Android simulators hosted on EAS.',
    command: 'eas simulator:start',
    art: {
      kind: 'image',
      source: require('@/assets/images/eas/simulators.webp'),
      aspectRatio: 1200 / 1274,
      framed: true,
    },
    tile: { large: cell(1, 1, 2, 2), medium: cell(3, 1, 2, 1), small: cell(1, 3) },
  },
  {
    slug: 'workflows',
    name: 'Workflows',
    tagline: 'Automate development and release processes with CI/CD for React Native.',
    command: 'eas workflow:run',
    art: { kind: 'drawn', name: 'workflow-graph' },
    tile: { large: cell(5, 1, 2, 1), medium: cell(3, 2, 1, 2), small: cell(2, 3) },
  },
  {
    slug: 'observe',
    name: 'Observe',
    tagline: 'Monitor app performance with build pipeline awareness.',
    command: 'eas observe:metrics-summary',
    art: { kind: 'image', source: require('@/assets/images/eas/observe.webp'), aspectRatio: 2760 / 1735 },
    tile: { large: cell(5, 2, 1, 2), medium: cell(4, 2), small: cell(1, 4) },
  },
  {
    slug: 'build',
    name: 'Build',
    tagline: 'Compile and sign Android/iOS apps with custom native code in the cloud.',
    command: 'eas build',
    art: { kind: 'drawn', name: 'build-tools' },
    tile: { large: cell(6, 2), medium: cell(4, 3), small: cell(2, 4) },
  },
  {
    slug: 'submit',
    name: 'Submit',
    tagline: 'Upload your app to the Play Store or App Store from the cloud with a single command.',
    command: 'eas submit',
    art: { kind: 'drawn', name: 'app-stores' },
    tile: { large: cell(6, 3), medium: cell(1, 4), small: cell(1, 5) },
  },
  {
    slug: 'hosting',
    name: 'Hosting',
    tagline: 'Deploy your app to the web and host API routes in one command.',
    command: 'eas deploy',
    art: { kind: 'image', source: require('@/assets/images/eas/hosting.webp'), aspectRatio: 1264 / 1306 },
    tile: { large: cell(5, 4, 2, 1), medium: cell(2, 4, 2, 1), small: cell(2, 5) },
  },
  {
    slug: 'metadata',
    name: 'Metadata',
    tagline: 'Upload all app store information required to publish your app.',
    command: 'eas metadata:push',
    art: { kind: 'drawn', name: 'store-listing' },
    tile: { large: cell(1, 3, 1, 2), medium: cell(4, 4), small: cell(1, 6) },
  },
  {
    slug: 'insights',
    name: 'Insights',
    tagline: "View analytics about a project's performance, usage, and reach.",
    command: 'npx expo install expo-insights',
    art: { kind: 'drawn', name: 'insights-chart' },
    tile: { large: cell(2, 3), medium: cell(1, 5, 2, 1), small: cell(2, 6) },
  },
  {
    slug: 'push-notifications',
    name: 'Push Notifications',
    tagline: 'Send notifications to iOS and Android through one push service.',
    command: 'npx expo install expo-notifications',
    art: { kind: 'drawn', name: 'push-banner' },
    tile: { large: cell(2, 4), medium: cell(3, 5, 2, 1), small: cell(1, 7, 2, 1) },
  },
];

export function findEasProduct(slug: EasProductSlug) {
  const product = EAS_PRODUCTS.find((p) => p.slug === slug);
  if (!product) throw new Error(`Unknown EAS product: ${slug}`);
  return product;
}
