import { Pressable } from "react-native";

import { useTheme } from "@/components/theme-provider";
import { SPACING } from "@/constants/theme";
import { Icon } from "./icon";
import { Text } from "./text";

/**
 * A text action in the navigation bar.
 *
 * `Pressable` rather than `@expo/ui`'s `Button` on purpose: the header is drawn
 * by the native stack, and hosting a SwiftUI button inside `headerRight` puts a
 * second native surface inside a bar that is already Liquid Glass on iOS 26.
 * A plain pressable inherits the bar's own material.
 *
 * `prominent` is for the action that commits a form — the same weight iOS gives
 * a modal's Done.
 */
export function HeaderButton({
  label,
  onPress,
  prominent,
  disabled,
  tone,
}: {
  label: string;
  onPress: () => void;
  prominent?: boolean;
  disabled?: boolean;
  tone?: string;
}) {
  const { colors } = useTheme();
  const color = disabled ? colors.textFaint : (tone ?? colors.accent);

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={SPACING.md}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }: any) => ({ opacity: pressed ? 0.5 : 1 })}>
      <Text
        variant="label"
        color={color}
        style={prominent ? { fontWeight: "700" } : undefined}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A symbol action in the navigation bar — `+`, an ellipsis, a filter. */
export function HeaderIconButton({
  ios,
  android,
  label,
  onPress,
  tone,
}: {
  ios: Parameters<typeof Icon>[0]["ios"];
  android: Parameters<typeof Icon>[0]["android"];
  /** Accessibility label. The symbol itself carries no text. */
  label: string;
  onPress: () => void;
  tone?: string;
}) {
  const { colors } = useTheme();

  return (
    <Pressable
      onPress={onPress}
      hitSlop={SPACING.md}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }: any) => ({ opacity: pressed ? 0.5 : 1 })}>
      <Icon ios={ios} android={android} size={19} color={tone ?? colors.accent} weight="medium" />
    </Pressable>
  );
}
