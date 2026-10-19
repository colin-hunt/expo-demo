import { fillMaxWidth } from '@expo/ui/jetpack-compose/modifiers';

import type { RowHitArea } from './row-hit-area.types';

/**
 * Android: a Compose `TextButton` wraps its content, so the button — and its
 * click target — is only as wide as the label unless told to fill the row.
 */
export const rowHitArea: RowHitArea = {
  button: { modifiers: [fillMaxWidth()] },
  label: { modifiers: [fillMaxWidth()] },
  labelOfHeight: (height) => ({ modifiers: [fillMaxWidth()], style: { height } }),
};
