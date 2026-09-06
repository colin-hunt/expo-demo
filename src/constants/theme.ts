import { Platform } from 'react-native';

export const THEME = {
  light: {
    bg: '#f7f5f1',
    surface: '#ffffff',
    surfaceAlt: '#efece6',
    border: '#dcd7cc',
    text: '#1c1b18',
    textMuted: '#6a6660',
    accent: '#3d6e4a',
    accentText: '#ffffff',
    danger: '#b8442a',
    success: '#3d6e4a',
  },
  dark: {
    bg: '#16181a',
    surface: '#1f2225',
    surfaceAlt: '#272b2f',
    border: '#3a3f44',
    text: '#f0eee9',
    textMuted: '#a3a09a',
    accent: '#7eb088',
    accentText: '#0e1310',
    danger: '#e89880',
    success: '#7eb088',
  },
} as const;

/**
 * Widened from the `as const` literals so the light and dark palettes are the
 * same type — `typeof THEME.light` alone makes every hex its own literal type
 * and the dark palette stops being assignable.
 */
export type ThemeColors = { -readonly [K in keyof typeof THEME.light]: string };

export const SPACING = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const RADIUS = { sm: 6, md: 10, lg: 16, pill: 999 } as const;

/**
 * Platform-native font stacks. Only the monospace face is used, by the
 * developer screens that print update IDs, manifests, and channel names.
 */
export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  android: {
    mono: 'monospace',
  },
  default: {
    mono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  },
});

/**
 * Height of the native tab bar. Screens that draw their own scroll content
 * under it add this so the last row is not left sitting behind the bar.
 */
export const BOTTOM_TAB_INSET = Platform.select({ ios: 50, android: 80 }) ?? 0;
