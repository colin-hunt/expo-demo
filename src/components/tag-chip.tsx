import { Pressable, View, type ViewStyle } from "react-native";
import { useTheme } from "./theme-provider";
import { Text } from "./ui/text";
import { paletteColor } from "@/constants/palette";
import type { Tag } from "@/db/types";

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
  const { scheme, radius, spacing } = useTheme();
  const color = paletteColor(tag.color, scheme);
  const base: ViewStyle = {
    backgroundColor: selected ? color : color + (scheme === "dark" ? "33" : "22"),
    borderRadius: radius.pill,
    paddingHorizontal: small ? spacing.sm : spacing.md,
    paddingVertical: small ? 4 : 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    borderColor: color,
    alignSelf: "flex-start",
    ...style,
  };
  const inner = (
    <>
      {tag.emoji && <Text variant="caption" style={{ fontSize: small ? 12 : 14 }}>{tag.emoji}</Text>}
      <Text
        variant="caption"
        style={{ fontSize: small ? 12 : 13, fontWeight: "600" }}
        color={selected ? "#fff" : color}
      >
        {tag.display_name}
      </Text>
    </>
  );
  if (onPress || onLongPress) {
    return (
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress}
        style={({ pressed }: any) => ({ ...base, opacity: pressed ? 0.7 : 1 })}
      >
        {inner}
      </Pressable>
    );
  }
  return <View style={base}>{inner}</View>;
}

export function TagChipRow({ tags, max, small }: { tags: Tag[]; max?: number; small?: boolean }) {
  const { spacing } = useTheme();
  const visible = max ? tags.slice(0, max) : tags;
  const overflow = max && tags.length > max ? tags.length - max : 0;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
      {visible.map((t) => <TagChip key={t.slug} tag={t} small={small} />)}
      {overflow > 0 && (
        <View style={{ paddingHorizontal: 8, paddingVertical: 4, justifyContent: "center" }}>
          <Text variant="caption" muted>+{overflow}</Text>
        </View>
      )}
    </View>
  );
}
