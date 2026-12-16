import type { FieldGroupProps } from '@expo/ui';

/**
 * Android and web: nothing. The system back gesture closes the Android
 * keyboard, and the SwiftUI modifiers module needs the iOS native module.
 */
export const formModifiers: FieldGroupProps['modifiers'] = undefined;
