import { View, Pressable } from "react-native";
import { useTheme } from "@/components/theme-provider";
import { Text } from "./text";

export function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { label: string; value: T }[];
}) {
  const { colors, radius, spacing } = useTheme();
  return (
    <View style={{ flexDirection: "row", backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: 4 }}>
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            style={{
              flex: 1,
              paddingVertical: spacing.sm,
              borderRadius: radius.md - 2,
              backgroundColor: selected ? colors.surface : "transparent",
              alignItems: "center",
            }}
          >
            <Text variant="label" color={selected ? colors.text : colors.textMuted}>{opt.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
