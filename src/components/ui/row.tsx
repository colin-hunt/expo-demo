import { Pressable, View, type ViewStyle } from "react-native";

import { useTheme } from "@/components/theme-provider";
import { HAIRLINE, ROW_INSET, SPACING } from "@/constants/theme";
import { Chevron, Icon } from "./icon";
import { Text } from "./text";

/** The height a row settles at with a title and a subtitle. */
export const ROW_HEIGHT = 60;

/**
 * A list row.
 *
 * Rows sit directly on the page. There is no card behind them and no outline
 * around them — only a hairline underneath, inset to start where the title
 * starts. That inset is the whole trick: a separator that runs the full width
 * reads as a table in a spreadsheet, and one that starts at the text reads as
 * a native list.
 *
 * The type is a real two-tier split — a 17pt title over a 14pt faint subtitle —
 * rather than two weights of the same size, which is what made every row look
 * equally important and none of them look intentional.
 */
export function Row({
  title,
  subtitle,
  value,
  leading,
  leadingWidth = 28,
  accessory,
  chevron,
  onPress,
  onLongPress,
  last,
  dimmed,
  strikethrough,
  subtitleContent,
  /** Adds a selection circle before `leading`. */
  selectable,
  selected,
  style,
  testID,
}: {
  title: string;
  subtitle?: string;
  /** Richer second line — tag chips, a progress bar. Wins over `subtitle`. */
  subtitleContent?: React.ReactNode;
  value?: string;
  leading?: React.ReactNode;
  /** Width of `leading`, so the separator inset lines up with the title. */
  leadingWidth?: number;
  /** Replaces the chevron — a stepper, a pill, a switch. */
  accessory?: React.ReactNode;
  /** Forces the disclosure chevron on or off. Defaults to on when pressable. */
  chevron?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  /** Suppresses the separator under the final row of a group. */
  last?: boolean;
  dimmed?: boolean;
  strikethrough?: boolean;
  selectable?: boolean;
  selected?: boolean;
  style?: ViewStyle;
  /**
   * Identifier for UI automation (Expo Explore setup steps). A pressable row
   * reads as one element whose label joins all of its text, so its title alone
   * cannot find it.
   */
  testID?: string;
}) {
  const { colors } = useTheme();
  const showChevron = chevron ?? (!!onPress && !accessory && !selectable);
  // In edit mode the mark is added *beside* whatever the row already led with,
  // not instead of it — a tag row that swapped its colour dot for a circle
  // would lose the only thing distinguishing it while being selected.
  const lead =
    selectable || leading ? (
      <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING.sm }}>
        {selectable ? <SelectionMark selected={!!selected} /> : null}
        {leading}
      </View>
    ) : null;
  const leadWidth = (selectable ? 28 : 0) + (leading ? leadingWidth : 0) + (selectable && leading ? SPACING.sm : 0);

  const body = (pressed: boolean) => (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: SPACING.md,
        paddingLeft: ROW_INSET,
        paddingRight: SPACING.md,
        paddingVertical: SPACING.md - 1,
        minHeight: subtitle || subtitleContent ? ROW_HEIGHT : 52,
        backgroundColor: pressed ? colors.surfaceAlt : "transparent",
        ...style,
      }}>
      {lead}
      <View style={{ flex: 1, gap: 2 }}>
        <Text
          numberOfLines={1}
          muted={dimmed}
          style={strikethrough ? { textDecorationLine: "line-through" } : undefined}>
          {title}
        </Text>
        {subtitleContent ??
          (subtitle ? (
            <Text variant="subtitle" faint numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null)}
      </View>
      {value ? (
        <Text variant="subtitle" faint style={{ fontVariant: ["tabular-nums"] }}>
          {value}
        </Text>
      ) : null}
      {accessory}
      {showChevron ? <Chevron /> : null}
      {/* Absolute rather than a `borderBottomWidth`, so the inset is a real
          offset from the row's left edge and the hairline does not move when
          the row's own padding changes. */}
      {last ? null : (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: lead ? ROW_INSET + leadWidth + SPACING.md : ROW_INSET,
            right: 0,
            bottom: 0,
            height: HAIRLINE,
            backgroundColor: colors.separator,
          }}
        />
      )}
    </View>
  );

  if (!onPress && !onLongPress) {
    return body(false);
  }

  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} testID={testID}>
      {({ pressed, hovered }: any) => body(pressed || hovered)}
    </Pressable>
  );
}

/** The filled circle a row shows while the list is in edit mode. */
function SelectionMark({ selected }: { selected: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: 28, alignItems: "center" }}>
      <Icon
        ios={selected ? "checkmark.circle.fill" : "circle"}
        android={selected ? "check_circle" : "radio_button_unchecked"}
        size={22}
        color={selected ? colors.accent : colors.textFaint}
        weight="regular"
      />
    </View>
  );
}

/**
 * A section heading.
 *
 * Sentence case at 13pt semibold. The uppercase, letterspaced version this
 * replaces is the single most corporate thing a list app can do to its own
 * type — Things, Bear, and Reminders all set their headers in sentence case.
 */
export function SectionHeader({ title, detail }: { title: string; detail?: string }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "baseline",
        gap: SPACING.sm,
        paddingHorizontal: ROW_INSET,
        paddingTop: SPACING.xl,
        paddingBottom: SPACING.sm,
      }}>
      <Text variant="section" color={colors.textMuted}>
        {title}
      </Text>
      {detail ? (
        <Text variant="caption" faint style={{ fontVariant: ["tabular-nums"] }}>
          {detail}
        </Text>
      ) : null}
    </View>
  );
}

/** The little colour disc that stands in for a tag's colour in a list. */
export function ColorDot({ color, emoji }: { color: string; emoji?: string | null }) {
  if (emoji) {
    return (
      <View style={{ width: 28, alignItems: "center" }}>
        <Text style={{ fontSize: 19 }}>{emoji}</Text>
      </View>
    );
  }
  return (
    <View style={{ width: 28, alignItems: "center" }}>
      <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: color }} />
    </View>
  );
}
