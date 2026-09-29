import type { TextStyle } from 'react-native';

import { useTheme } from '@/components/theme-provider';

/**
 * The visual system for the web-only EAS pages. Type, spacing, and radii
 * follow expo.dev; the palette is the clean neutral one Apple's product pages
 * use: white cards on light grey, near-black cards on pure black, one blue.
 * Everything under `src/components/eas/` and `src/app/(eas)/` reads from here
 * and nowhere else.
 */

export type EasColors = {
  page: string;
  surface: string;
  surfaceRaised: string;
  surfaceHover: string;
  text: string;
  textSecondary: string;
  textTertiary: string;
  hairline: string;
  accent: string;
  accentSoft: string;
  ink: string;
  onInk: string;
};

export const easColor: Record<'light' | 'dark', EasColors> = {
  light: {
    page: '#f5f5f7',
    surface: '#ffffff',
    surfaceRaised: '#f5f5f7',
    surfaceHover: '#fbfbfd',
    text: '#1d1d1f',
    textSecondary: '#6e6e73',
    textTertiary: '#86868b',
    hairline: '#d2d2d7',
    accent: '#0066cc',
    accentSoft: '#e8f2ff',
    ink: '#000000',
    onInk: '#ffffff',
  },
  dark: {
    page: '#000000',
    surface: '#1d1d1f',
    surfaceRaised: '#2d2d30',
    surfaceHover: '#232326',
    text: '#f5f5f7',
    textSecondary: '#a1a1a6',
    textTertiary: '#6e6e73',
    hairline: '#424245',
    accent: '#2997ff',
    accentSoft: '#0b2a4a',
    ink: '#f5f5f7',
    onInk: '#000000',
  },
};

// Family names are the keys passed to `useFonts` in the (eas) layout. The
// system stack behind each one covers the first paint before the font lands.
const sans = (weight: string) => `${weight}, Inter, -apple-system, system-ui, sans-serif`;
const mono = (weight: string) => `${weight}, "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace`;

export const easFont = {
  sans: {
    regular: sans('Inter_400Regular'),
    medium: sans('Inter_500Medium'),
    semibold: sans('Inter_600SemiBold'),
  },
  mono: {
    regular: mono('JetBrainsMono_400Regular'),
    medium: mono('JetBrainsMono_500Medium'),
  },
};

export type EasTypeVariant =
  | 'display'
  | 'title'
  | 'heading'
  | 'subheading'
  | 'body'
  | 'caption'
  | 'eyebrow'
  | 'code';

export const easType: Record<EasTypeVariant, TextStyle> = {
  display: { fontFamily: easFont.sans.semibold, fontSize: 56, lineHeight: 60, letterSpacing: -1.6 },
  title: { fontFamily: easFont.sans.semibold, fontSize: 36, lineHeight: 40, letterSpacing: -1 },
  heading: { fontFamily: easFont.sans.semibold, fontSize: 24, lineHeight: 28, letterSpacing: -0.5 },
  subheading: { fontFamily: easFont.sans.semibold, fontSize: 18, lineHeight: 24, letterSpacing: -0.3 },
  body: { fontFamily: easFont.sans.regular, fontSize: 16, lineHeight: 24, letterSpacing: -0.1 },
  caption: { fontFamily: easFont.sans.medium, fontSize: 14, lineHeight: 20, letterSpacing: -0.1 },
  eyebrow: {
    fontFamily: easFont.mono.medium,
    fontSize: 11,
    lineHeight: 16,
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
  code: { fontFamily: easFont.mono.regular, fontSize: 14, lineHeight: 20 },
};

export const easRadius = { hero: 32, card: 24, control: 14, pill: 999 } as const;

export const easSpace = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const;

export const easMotion = { duration: '160ms', ease: 'cubic-bezier(0.4, 0, 0.2, 1)' } as const;

/** Same cutoffs as `@expo/styleguide-base` breakpoints. */
export const easBreakpoint = { medium: 900, large: 1200 } as const;

export type EasLayout = 'small' | 'medium' | 'large';

export function layoutForWidth(width: number): EasLayout {
  if (width >= easBreakpoint.large) return 'large';
  if (width >= easBreakpoint.medium) return 'medium';
  return 'small';
}

export function useEasTheme() {
  const { scheme } = useTheme();
  return {
    scheme,
    color: easColor[scheme],
    type: easType,
    radius: easRadius,
    space: easSpace,
    motion: easMotion,
  };
}
