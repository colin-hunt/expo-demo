import { SymbolView, type AndroidSymbol, type SFSymbol } from "expo-symbols";

import { useTheme } from "@/components/theme-provider";

/**
 * A platform symbol.
 *
 * `expo-symbols` draws an SF Symbol on iOS and the matching Material Symbol on
 * Android and web, from one call — so a chevron or a checkmark is the real
 * glyph the platform uses at the weight and optical size it uses, rather than a
 * `›` or a `✓` typed into a `Text`. Those text stand-ins were a large part of
 * why the list rows looked hand-drawn.
 */
export function Icon({
  ios,
  android,
  size = 17,
  color,
  weight = "semibold",
}: {
  ios: SFSymbol;
  /** Material Symbols name for Android and web. */
  android: AndroidSymbol;
  size?: number;
  color?: string;
  weight?: "regular" | "medium" | "semibold" | "bold";
}) {
  const { colors } = useTheme();

  return (
    <SymbolView
      name={{ ios, android, web: android }}
      size={size}
      tintColor={color ?? colors.textFaint}
      weight={weight}
      // A symbol that fails to resolve should take up no room rather than leave
      // a blank square in the middle of a row.
      fallback={null}
    />
  );
}

/**
 * The disclosure chevron on a row that pushes a screen.
 *
 * Deliberately small and faint: iOS draws it at roughly the subtitle's size in
 * tertiary grey, not at the title's size in body grey.
 */
export function Chevron() {
  const { colors } = useTheme();
  return <Icon ios="chevron.right" android="chevron_right" size={14} color={colors.textFaint} />;
}
