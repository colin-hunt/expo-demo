import { Pressable, type PressableProps, type ViewStyle } from "react-native";
import { useTheme } from "@/components/theme-provider";
import { Text } from "./text";

type Variant = "primary" | "secondary" | "ghost" | "danger";

export function Button({
  title,
  variant = "primary",
  onPress,
  disabled,
  style,
  small,
}: {
  title: string;
  variant?: Variant;
  onPress?: PressableProps["onPress"];
  disabled?: boolean;
  style?: ViewStyle;
  small?: boolean;
}) {
  const { colors, radius, spacing } = useTheme();
  const bg =
    variant === "primary" ? colors.accent :
    variant === "danger" ? colors.danger :
    variant === "secondary" ? colors.surfaceAlt :
    "transparent";
  const fg =
    variant === "primary" || variant === "danger" ? colors.accentText :
    variant === "secondary" ? colors.text :
    colors.accent;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed, hovered }: any) => ({
        backgroundColor: bg,
        opacity: disabled ? 0.5 : pressed ? 0.7 : hovered ? 0.9 : 1,
        paddingVertical: small ? spacing.sm : spacing.md,
        paddingHorizontal: spacing.lg,
        borderRadius: radius.md,
        minHeight: 44,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: variant === "ghost" ? 1 : 0,
        borderColor: colors.border,
        ...style,
      })}
    >
      <Text variant="label" color={fg}>{title}</Text>
    </Pressable>
  );
}

export function IconButton({ label, onPress, color }: { label: string; onPress?: () => void; color?: string }) {
  const { colors, spacing } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed, hovered }: any) => ({
        padding: spacing.sm,
        minWidth: 44,
        minHeight: 44,
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed ? 0.6 : hovered ? 0.85 : 1,
      })}
    >
      <Text variant="label" color={color ?? colors.accent}>{label}</Text>
    </Pressable>
  );
}
