import { Stack } from "expo-router";
import { Platform, Pressable, View } from "react-native";

import { useTheme } from "@/components/theme-provider";
import { SPACING } from "@/constants/theme";
import { Icon } from "./icon";
import { Text } from "./text";

/**
 * A hand-drawn text action. Navigation bars use `HeaderActions`, which draws
 * this only on Android and web; the web sheet header uses it directly.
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

export type HeaderAction = {
  /** The visible text, or only the accessibility label when `icon` is set. */
  label: string;
  onPress: () => void;
  /** A symbol instead of text — `+`, an ellipsis, a filter. */
  icon?: {
    ios: Parameters<typeof Icon>[0]["ios"];
    android: Parameters<typeof Icon>[0]["android"];
  };
  prominent?: boolean;
  disabled?: boolean;
  tone?: string;
};

/**
 * The actions on one side of a native stack's navigation bar.
 *
 * On iOS these are real `UIBarButtonItem`s through `Stack.Toolbar`. A React
 * Native view in `headerLeft`/`headerRight` becomes a custom-view bar item, and
 * iOS 26 wraps it in a Liquid Glass capsule sized to the view, so the label ran
 * into the capsule's edges. A native item gets the system's own insets, glass,
 * disabled state, and the `done` style for the action that commits a form.
 *
 * Android's `Stack.Toolbar.Button` draws icons only, and web has no native bar,
 * so both keep the hand-drawn buttons through `asChild`.
 *
 * Falsy entries are skipped. With none left this renders nothing, so that side
 * falls back to the stack's default (the back button on the left).
 */
export function HeaderActions({
  placement,
  actions,
}: {
  placement: "left" | "right";
  actions: (HeaderAction | false | null | undefined)[];
}) {
  const { colors } = useTheme();
  const items = actions.filter((a): a is HeaderAction => !!a);
  if (items.length === 0) return null;

  if (Platform.OS === "ios") {
    return (
      <Stack.Toolbar placement={placement}>
        {items.map((a) => (
          <Stack.Toolbar.Button
            key={a.label}
            icon={a.icon?.ios}
            accessibilityLabel={a.label}
            variant={a.prominent ? "done" : "plain"}
            tintColor={a.tone ?? colors.accent}
            disabled={a.disabled}
            onPress={a.onPress}>
            {a.label}
          </Stack.Toolbar.Button>
        ))}
      </Stack.Toolbar>
    );
  }

  return (
    <Stack.Toolbar placement={placement} asChild>
      <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING.lg }}>
        {items.map((a) =>
          a.icon ? (
            <HeaderIconButton
              key={a.label}
              ios={a.icon.ios}
              android={a.icon.android}
              label={a.label}
              tone={a.tone}
              onPress={a.onPress}
            />
          ) : (
            <HeaderButton
              key={a.label}
              label={a.label}
              prominent={a.prominent}
              disabled={a.disabled}
              tone={a.tone}
              onPress={a.onPress}
            />
          ),
        )}
      </View>
    </Stack.Toolbar>
  );
}
