import { View, Pressable, type ViewStyle } from "react-native";
import { useTheme } from "@/components/theme-provider";

export function Card({
  children,
  onPress,
  onLongPress,
  style,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  style?: ViewStyle;
}) {
  const { colors, radius, spacing } = useTheme();
  const base: ViewStyle = {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    ...style,
  };
  if (onPress || onLongPress) {
    return (
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress}
        style={({ pressed, hovered }: any) => ({
          ...base,
          opacity: pressed ? 0.7 : 1,
          backgroundColor: hovered ? colors.surfaceAlt : colors.surface,
        })}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={base}>{children}</View>;
}
