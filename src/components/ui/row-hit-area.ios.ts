import { contentShape, frame, shapes } from '@expo/ui/swift-ui/modifiers';

import type { RowHitArea } from './row-hit-area.types';

/**
 * iOS: a `plain`-style SwiftUI `Button` only hit-tests what its label draws, so
 * the transparent `Spacer` between a row's text and its chevron swallowed taps.
 * The label is widened to the full row and given a rectangular content shape,
 * which makes every point of it — drawn or not — part of the button.
 */
export const rowHitArea: RowHitArea = {
  button: { modifiers: [frame({ maxWidth: Infinity, alignment: 'leading' })] },
  label: {
    modifiers: [
      frame({ maxWidth: Infinity, alignment: 'leading' }),
      contentShape(shapes.rectangle()),
    ],
  },
  // The height is a `frame` of its own: a `frame` in `modifiers` replaces the
  // one `@expo/ui` would derive from `style.height`.
  labelOfHeight: (height) => ({
    modifiers: [
      frame({ height, alignment: 'leading' }),
      frame({ maxWidth: Infinity, alignment: 'leading' }),
      contentShape(shapes.rectangle()),
    ],
  }),
};
