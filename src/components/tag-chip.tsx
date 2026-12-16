import { Platform, Pressable, View, type ViewStyle } from "react-native";

import { paletteColor } from "@/constants/palette";
import { RADIUS, SPACING } from "@/constants/theme";
import type { Tag } from "@/db/types";
import { useTheme } from "./theme-provider";
import { Text } from "./ui/text";

/**
 * Alpha of the tag's own colour used to fill an unselected chip. Low enough
 * that a row of chips reads as one quiet band rather than twelve competing
 * blocks of colour.
 */
const FILL_ALPHA = { light: "1f", dark: "2b" } as const;

/**
 * A tag, as a pill.
 *
 * Filled, never outlined. A ring in the tag's colour around a wash of the same
 * colour doubles every edge in a chip row and is a big part of what made the
 * tag strips look busy — the fill alone carries the colour just as well.
 */
export function TagChip({
  tag,
  onPress,
  onLongPress,
  small,
  selected,
  style,
}: {
  tag: Pick<Tag, "slug" | "display_name" | "emoji" | "color">;
  onPress?: () => void;
  onLongPress?: () => void;
  small?: boolean;
  selected?: boolean;
  style?: ViewStyle;
}) {
  const { scheme } = useTheme();
  const color = paletteColor(tag.color, scheme);
  const base: ViewStyle = {
    backgroundColor: selected ? color : color + FILL_ALPHA[scheme],
    borderRadius: RADIUS.pill,
    paddingHorizontal: small ? 9 : SPACING.md,
    paddingVertical: small ? 4 : 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
    ...style,
  };

  const inner = (
    <>
      {tag.emoji ? (
        <Text style={{ fontSize: small ? 11 : 13 }}>{tag.emoji}</Text>
      ) : null}
      <Text
        variant="caption"
        style={{ fontSize: small ? 12 : 13, fontWeight: "600", letterSpacing: -0.1 }}
        color={selected ? pickReadable(scheme) : color}>
        {tag.display_name}
      </Text>
    </>
  );

  if (onPress || onLongPress) {
    return (
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress}
        accessibilityLabel={tag.display_name}
        {...(onPress ? toggleA11y(!!selected) : removeA11y(onLongPress))}
        style={({ pressed }: any) => ({ ...base, opacity: pressed ? 0.65 : 1 })}>
        {inner}
      </Pressable>
    );
  }
  return <View style={base}>{inner}</View>;
}

/**
 * Label colour on a selected chip, which is filled with the tag's colour at
 * full strength. The palette's light values are dark enough to need white and
 * its dark values light enough to need near-black.
 */
function pickReadable(scheme: "light" | "dark") {
  return scheme === "light" ? "#ffffff" : "#101112";
}

export function TagChipRow({
  tags,
  max,
  small,
  inline,
}: {
  tags: Pick<Tag, "slug" | "display_name" | "emoji" | "color">[];
  max?: number;
  small?: boolean;
  /**
   * Keeps the chips on one line and clips the overflow. Used on a list row,
   * where wrapping would make the row taller than the others and throw off the
   * virtualized list's height estimate.
   */
  inline?: boolean;
}) {
  const visible = max ? tags.slice(0, max) : tags;
  const overflow = max && tags.length > max ? tags.length - max : 0;

  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: inline ? "nowrap" : "wrap",
        overflow: inline ? "hidden" : "visible",
        gap: SPACING.xs,
        alignItems: "center",
      }}>
      {visible.map((t) => (
        <TagChip key={t.slug} tag={t} small={small} />
      ))}
      {overflow > 0 ? (
        <Text variant="caption" faint style={{ paddingHorizontal: 2 }}>
          +{overflow}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * A chip with `onPress` toggles a tag. React Native Web drops
 * `accessibilityState.selected`, so web gets `aria-pressed` instead.
 */
function toggleA11y(selected: boolean) {
  return Platform.OS === "web"
    ? { accessibilityRole: "button" as const, "aria-pressed": selected }
    : { accessibilityRole: "button" as const, accessibilityState: { selected } };
}

/** A long-press-only chip removes its tag; expose that as a named action. */
function removeA11y(onLongPress?: () => void) {
  return {
    accessibilityActions: [{ name: "longpress", label: "Remove tag" }],
    onAccessibilityAction: onLongPress,
  };
}
