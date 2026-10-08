import { Platform, StyleSheet } from 'react-native';

/**
 * One content plane, no chrome.
 *
 * `bg` and `surface` are deliberately the same colour. Rows, groups, and
 * sections all sit directly on the page and are separated by `separator`
 * hairlines rather than by their own filled, outlined cards — the way Things,
 * Bear, and Reminders draw a list. White cards on a tinted tray, each ringed in
 * a third colour, is a dashboard pattern and it is what made this app read as
 * corporate.
 *
 * There is no `border` token on purpose. Nothing in the app draws an outline in
 * a hue that differs from the background, so there is nothing for one to hold.
 * The two things a border used to do are now separate:
 *
 * - `separator` — a hairline *between* rows. An alpha of the text colour, so it
 *   is literally the background pushed a little darker and can never clash with
 *   it, in either scheme.
 * - `fill` — the flat tint *inside* a control (a text field, a search box, a
 *   stepper). Filled instead of outlined, which is how iOS has drawn its own
 *   fields since 13.
 */
export const THEME = {
  light: {
    /** The page. Everything else is drawn on top of this, unfilled. */
    bg: '#fbfaf8',
    /** Same plane as `bg`; kept as a name for content that reads as a row. */
    surface: '#fbfaf8',
    /** Pressed and hovered rows. A step off the page, not a different material. */
    surfaceAlt: '#f1eee9',
    /** Raised above a scrim — sheets, dialogs, popovers. */
    elevated: '#ffffff',
    /** The tint inside a control. */
    fill: 'rgba(25, 24, 21, 0.05)',
    /** The tint inside a control that is being pressed. */
    fillStrong: 'rgba(25, 24, 21, 0.09)',
    /** The hairline between rows. */
    separator: 'rgba(25, 24, 21, 0.10)',
    text: '#191815',
    textMuted: '#6b675f',
    /** A third tier below `textMuted`, for values and metadata. */
    textFaint: '#a29d93',
    accent: '#2f6b45',
    accentText: '#ffffff',
    /** Accent at low alpha — selected chips, tinted rows. */
    accentSoft: 'rgba(47, 107, 69, 0.13)',
    danger: '#bf3b22',
    dangerSoft: 'rgba(191, 59, 34, 0.13)',
    success: '#2f6b45',
  },
  dark: {
    bg: '#101112',
    surface: '#101112',
    surfaceAlt: '#1c1e20',
    elevated: '#1c1e20',
    fill: 'rgba(241, 239, 235, 0.07)',
    fillStrong: 'rgba(241, 239, 235, 0.12)',
    separator: 'rgba(241, 239, 235, 0.12)',
    text: '#f1efeb',
    textMuted: '#9b978f',
    textFaint: '#6b6863',
    accent: '#7cb489',
    accentText: '#0b1410',
    accentSoft: 'rgba(124, 180, 137, 0.18)',
    danger: '#e8836a',
    dangerSoft: 'rgba(232, 131, 106, 0.18)',
    success: '#7cb489',
  },
} as const;

/**
 * Widened from the `as const` literals so the light and dark palettes are the
 * same type — `typeof THEME.light` alone makes every hex its own literal type
 * and the dark palette stops being assignable.
 */
export type ThemeColors = { -readonly [K in keyof typeof THEME.light]: string };

export const SPACING = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

/**
 * Corner radii. `md` matches the continuous corner iOS puts on a grouped
 * section; `sm` is for the small tinted pills inside a row.
 */
export const RADIUS = { sm: 8, md: 12, lg: 18, pill: 999 } as const;

/** A row's hairline, and the height of one device pixel. */
export const HAIRLINE = StyleSheet.hairlineWidth;

/**
 * Where a row's separator starts.
 *
 * Inset to line up with the row's title rather than running the full width.
 * This is the detail that separates a native table view from a div with a
 * bottom border, and it is worth the extra prop it costs.
 */
export const ROW_INSET = SPACING.lg;

/**
 * Type scale, in the sizes iOS actually uses. A row's title is 17 and its
 * subtitle is 14 — a real two-tier split, not two shades of the same size.
 */
export const TYPE = {
  title: { fontSize: 28, fontWeight: '700', letterSpacing: -0.5 },
  heading: { fontSize: 22, fontWeight: '700', letterSpacing: -0.3 },
  body: { fontSize: 17, fontWeight: '400', letterSpacing: -0.2 },
  subtitle: { fontSize: 14, fontWeight: '400', letterSpacing: -0.1 },
  caption: { fontSize: 13, fontWeight: '400' },
  label: { fontSize: 15, fontWeight: '600', letterSpacing: -0.2 },
  /** Section headers. Sentence case — never uppercased, never letterspaced. */
  section: { fontSize: 13, fontWeight: '600', letterSpacing: 0 },
} as const;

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
