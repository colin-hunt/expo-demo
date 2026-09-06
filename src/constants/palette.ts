export const PALETTE = {
  forest:     { light: '#3d6e4a', dark: '#7eb088' },
  ocean:      { light: '#2c6e91', dark: '#7fb8d4' },
  coral:      { light: '#c4583d', dark: '#e89880' },
  marigold:   { light: '#b8842a', dark: '#dbb56a' },
  lilac:      { light: '#8866a8', dark: '#b9a0d1' },
  terracotta: { light: '#a85a3e', dark: '#cd8e76' },
  sage:       { light: '#6b8470', dark: '#9eb6a2' },
  sky:        { light: '#4a90b8', dark: '#88b8d1' },
  plum:       { light: '#7a4570', dark: '#b48aad' },
  rose:       { light: '#b85870', dark: '#dba0b0' },
  slate:      { light: '#5c6b7a', dark: '#9ba8b8' },
  sand:       { light: '#9c8158', dark: '#c4ab85' },
} as const;

export type PaletteKey = keyof typeof PALETTE;
export const PALETTE_KEYS = Object.keys(PALETTE) as PaletteKey[];

export function paletteColor(key: string | null | undefined, scheme: 'light' | 'dark'): string {
  if (key && key in PALETTE) return PALETTE[key as PaletteKey][scheme];
  return PALETTE.slate[scheme];
}
