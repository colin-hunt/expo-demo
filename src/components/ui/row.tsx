import { Pressable, View, type ViewStyle } from "react-native";

import { useTheme } from "@/components/theme-provider";
import { Text } from "./text";

/**
 * A list row.
 *
 * Deliberately plain: a title, a line of secondary text, an optional leading
 * dot or emoji, a value on the right, and a chevron. Rows sit directly on the
 * background separated by hairlines, the way a native table view does, rather
 * than each being its own bordered card.
 */
export function Row({
  title,
  subtitle,
  value,
  leading,
  onPress,
  onLongPress,
  last,
  style,
}: {
  title: string;
  subtitle?: string;
  value?: string;
  leading?: React.ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  /** Suppresses the separator under the final row of a group. */
  last?: boolean;
  style?: ViewStyle;
}) {
  const { colors, spacing } = useTheme();

  const body = (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        paddingVertical: spacing.md,
        paddingHorizontal: spacing.lg,
        minHeight: 52,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: colors.border,
        ...style,
      }}
    >
      {leading}
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={1}>{title}</Text>
        {subtitle ? (
          <Text variant="caption" muted numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="caption" muted>
          {value}
        </Text>
      ) : null}
      {onPress ? (
        <Text variant="body" color={colors.textMuted} style={{ fontSize: 18 }}>
          ›
        </Text>
      ) : null}
    </View>
  );

  if (!onPress && !onLongPress) {
    return body;
  }

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed, hovered }: any) => ({
        backgroundColor: pressed || hovered ? colors.surfaceAlt : colors.surface,
      })}
    >
      {body}
    </Pressable>
  );
}

/**
 * The rounded card a run of rows sits in.
 *
 * Wraps one row at a time rather than the whole run, because the rows are
 * rendered by a virtualized list and never exist together. `first` and `last`
 * say which corners to round, so a sequence of these still reads as one group.
 */
export function RowGroup({
  title,
  children,
  first = true,
  last = true,
}: {
  title?: string;
  children: React.ReactNode;
  first?: boolean;
  last?: boolean;
}) {
  const { colors, radius, spacing } = useTheme();

  return (
    <View style={{ gap: title ? spacing.xs : 0 }}>
      {title ? (
        <Text variant="caption" muted style={{ textTransform: "uppercase", letterSpacing: 1, paddingHorizontal: spacing.xs }}>
          {title}
        </Text>
      ) : null}
      <View
        style={{
          backgroundColor: colors.surface,
          borderTopLeftRadius: first ? radius.lg : 0,
          borderTopRightRadius: first ? radius.lg : 0,
          borderBottomLeftRadius: last ? radius.lg : 0,
          borderBottomRightRadius: last ? radius.lg : 0,
          overflow: "hidden",
        }}
      >
        {children}
      </View>
    </View>
  );
}

/** The little colour disc that stands in for a tag's colour in a list. */
export function ColorDot({ color, emoji }: { color: string; emoji?: string | null }) {
  if (emoji) {
    return <Text style={{ fontSize: 20 }}>{emoji}</Text>;
  }
  return <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: color }} />;
}
