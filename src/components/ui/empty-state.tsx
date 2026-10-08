import { Pressable, View } from "react-native";

import { useTheme } from "@/components/theme-provider";
import { RADIUS, SPACING } from "@/constants/theme";
import { Text } from "./text";

/**
 * What a list shows when it has nothing in it.
 *
 * Centred, generously spaced, and quiet: a heading, a line of explanation, and
 * at most one action. The emoji is deliberately large and unframed rather than
 * sitting in a tinted circle — a decorated placeholder draws more attention
 * than the thing it is standing in for.
 */
export function EmptyState({
  title,
  body,
  actionLabel,
  onAction,
  emoji,
}: {
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
  emoji?: string;
}) {
  const { colors } = useTheme();

  return (
    <View
      style={{
        alignItems: "center",
        paddingVertical: SPACING.xxl * 2,
        paddingHorizontal: SPACING.xl,
        gap: SPACING.sm,
      }}>
      {emoji ? <Text style={{ fontSize: 44, marginBottom: SPACING.xs }}>{emoji}</Text> : null}
      <Text variant="heading">{title}</Text>
      {body ? (
        <Text variant="subtitle" faint style={{ textAlign: "center", maxWidth: 300, lineHeight: 20 }}>
          {body}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          style={({ pressed }) => ({
            marginTop: SPACING.md,
            backgroundColor: colors.accentSoft,
            borderRadius: RADIUS.pill,
            paddingHorizontal: SPACING.lg,
            paddingVertical: 9,
            opacity: pressed ? 0.65 : 1,
          })}>
          <Text variant="label" color={colors.accent}>
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
