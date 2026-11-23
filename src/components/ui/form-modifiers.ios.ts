import { scrollDismissesKeyboard } from '@expo/ui/swift-ui/modifiers';

/**
 * iOS: a drag on the form puts the keyboard away. A SwiftUI `Form` keeps it up
 * by default, and the keyboard then covers the rows below the focused field —
 * the tags on New Trip — with no way to close it short of submitting. The typed
 * text stays in the field.
 */
export const formModifiers = [scrollDismissesKeyboard('immediately')];
