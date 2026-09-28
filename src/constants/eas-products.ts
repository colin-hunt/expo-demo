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

export type EasProduct = {
  /** Also the route file name under `src/app/(eas)/eas/`. */
  slug: EasProductSlug;
  name: string;
  /** Cell on the 6x4 wide-layout grid. Narrow layouts ignore it and auto-flow. */
  tile: { column: number; row: number; columnSpan: number; rowSpan: number };
};

/** Ordered by importance. The first entry is the hero tile. */
export const EAS_PRODUCTS: EasProduct[] = [
  { slug: 'updates', name: 'Updates', tile: { column: 3, row: 1, columnSpan: 2, rowSpan: 4 } },
  { slug: 'simulators', name: 'Simulators', tile: { column: 1, row: 1, columnSpan: 2, rowSpan: 2 } },
  { slug: 'workflows', name: 'Workflows', tile: { column: 5, row: 1, columnSpan: 2, rowSpan: 1 } },
  { slug: 'observe', name: 'Observe', tile: { column: 5, row: 2, columnSpan: 1, rowSpan: 2 } },
  { slug: 'build', name: 'Build', tile: { column: 6, row: 2, columnSpan: 1, rowSpan: 1 } },
  { slug: 'submit', name: 'Submit', tile: { column: 6, row: 3, columnSpan: 1, rowSpan: 1 } },
  { slug: 'hosting', name: 'Hosting', tile: { column: 5, row: 4, columnSpan: 2, rowSpan: 1 } },
  { slug: 'metadata', name: 'Metadata', tile: { column: 1, row: 3, columnSpan: 1, rowSpan: 2 } },
  { slug: 'insights', name: 'Insights', tile: { column: 2, row: 3, columnSpan: 1, rowSpan: 1 } },
  {
    slug: 'push-notifications',
    name: 'Push Notifications',
    tile: { column: 2, row: 4, columnSpan: 1, rowSpan: 1 },
  },
];

export const GRID_COLUMNS = 6;
export const GRID_ROWS = 4;
