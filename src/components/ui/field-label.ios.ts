import { accessibilityLabel } from '@expo/ui/swift-ui/modifiers';

import type { FieldLabel } from './field-label';

/**
 * iOS: a SwiftUI `TextField` takes its placeholder as its accessibility name,
 * and the caption drawn above it is a separate element. Name the field itself.
 */
export const fieldLabel: FieldLabel = (label) => [accessibilityLabel(label)];
