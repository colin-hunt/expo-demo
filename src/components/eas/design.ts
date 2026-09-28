import type { TextStyle } from 'react-native';

import { useTheme } from '@/components/theme-provider';

/**
 * The visual system for the web-only EAS pages. Mirrors expo.dev: the
 * `@expo/styleguide-base` themes over the Radix slate scale, Inter with tight
 * tracking, JetBrains Mono eyebrows, large radii, no borders, no shadows.
 * Everything under `src/components/eas/` and `src/app/(eas)/` reads from here
 * and nowhere else.
 */

const slate = {
  light: {
    1: '#fcfcfd',
    2: '#f9f9fb',
    3: '#f0f0f3',
    4: '#e8e8ec',
    5: '#e0e1e6',
    6: '#d9d9e0',
    9: '#8b8d98',
    10: '#80838d',
    11: '#60646c',
    12: '#1c2024',
  },
  dark: {
    1: '#111113',
    2: '#18191b',
    3: '#212225',
    4: '#272a2d',
    5: '#2e3135',
    6: '#363a3f',
    9: '#696e77',
    10: '#777b84',
    11: '#b0b4ba',
    12: '#edeef0',
  },
} as const;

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
    page: '#ffffff',
    surface: slate.light[2],
    surfaceRaised: slate.light[3],
    surfaceHover: slate.light[4],
    text: slate.light[12],
    textSecondary: slate.light[11],
    textTertiary: slate.light[10],
    hairline: slate.light[6],
    accent: '#0d74ce',
    accentSoft: '#e6f4fe',
    ink: '#000000',
    onInk: '#ffffff',
  },
  dark: {
    page: '#0c0d0e',
    surface: slate.dark[2],
    surfaceRaised: slate.dark[3],
    surfaceHover: slate.dark[4],
    text: slate.dark[12],
    textSecondary: slate.dark[11],
    textTertiary: slate.dark[10],
    hairline: slate.dark[6],
    accent: '#70b8ff',
    accentSoft: '#0d2847',
    ink: '#ffffff',
    onInk: '#0c0d0e',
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
