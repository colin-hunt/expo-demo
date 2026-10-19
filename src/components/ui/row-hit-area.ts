import type { RowHitArea } from './row-hit-area.types';

/**
 * Web: the universal `Button` is an `inline-flex` `Pressable` sized to its
 * label. Stretch it, and the `Row` inside it, across the whole row.
 */
export const rowHitArea: RowHitArea = {
  button: { style: { width: '100%' } },
  label: { style: { width: '100%' } },
  labelOfHeight: (height) => ({ style: { width: '100%', height } }),
};
