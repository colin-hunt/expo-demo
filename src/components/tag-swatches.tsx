import { Pressable, View } from "react-native";

import { useTheme } from "./theme-provider";
import { PALETTE_KEYS, paletteColor } from "@/constants/palette";

/**
 * The tag colour grid.
 *
 * Twelve named colours shown as swatches rather than a menu of colour names —
 * the point of a tag colour is what it looks like. There is no native
 * equivalent, so this stays React Native and is embedded in the form through
 * `NativeContent`.
 */
export function TagSwatches({
  value,
  onChange,
}: {
  value: string;
  onChange: (key: string) => void;
}) {
  const { scheme, colors, spacing } = useTheme();

  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, paddingVertical: spacing.sm }}>
      {PALETTE_KEYS.map((key) => (
        <Pressable
          key={key}
          onPress={() => onChange(key)}
          accessibilityRole="button"
          accessibilityLabel={key}
          accessibilityState={{ selected: value === key }}
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            backgroundColor: paletteColor(key, scheme),
            borderWidth: 3,
            borderColor: value === key ? colors.text : "transparent",
          }}
        />
      ))}
    </View>
  );
}
