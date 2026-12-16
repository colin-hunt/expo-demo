import Constants from 'expo-constants';

import { THEME, type ThemeColors } from '@/constants/theme';

type Brand = { id: string; name: string; accent: { light: string; dark: string } };

/** Set by app.config.ts when the app is built or updated with BRAND. Baggins has none. */
export const BRAND = Constants.expoConfig?.extra?.brand as Brand | undefined;

export const APP_NAME = BRAND?.name ?? 'Baggins';

/** Text the release workflow bakes into an update's bundle, so the update shows on screen. */
export const RELEASE_NOTE = process.env.EXPO_PUBLIC_RELEASE_NOTE;

function soft(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function branded(scheme: 'light' | 'dark'): ThemeColors {
  const accent = BRAND!.accent[scheme];
  return {
    ...THEME[scheme],
    accent,
    success: accent,
    accentSoft: soft(accent, scheme === 'light' ? 0.13 : 0.18),
  };
}

export const PALETTES: Record<'light' | 'dark', ThemeColors> = BRAND
  ? { light: branded('light'), dark: branded('dark') }
  : THEME;
