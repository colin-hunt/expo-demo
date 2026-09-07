import { View } from "react-native";

import { useTheme } from "@/components/theme-provider";
import { RADIUS, SPACING } from "@/constants/theme";
import { Text } from "./text";

/**
 * A small filled label on the right of a row — a quantity, a count, a rate.
 *
 * Filled with `fill`, which is an alpha of the text colour, so it darkens
 * whatever it sits on instead of introducing a third colour. Numbers are set
 * with tabular figures so a column of them lines up.
 */
export function Pill({ label, tone }: { label: string; tone?: string }) {
  const { colors } = useTheme();

  return (
    <View
      style={{
        backgroundColor: tone ? undefined : colors.fill,
        borderRadius: RADIUS.sm,
        paddingHorizontal: SPACING.sm,
        paddingVertical: 3,
        minWidth: 30,
        alignItems: "center",
      }}>
      <Text
        variant="caption"
        color={tone ?? colors.textMuted}
        style={{ fontWeight: "600", fontVariant: ["tabular-nums"] }}>
        {label}
      </Text>
    </View>
  );
}
