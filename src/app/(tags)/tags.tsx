import { useFocusEffect, useRouter, Stack } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";

import { useTheme } from "@/components/theme-provider";
import { confirmDestructive } from "@/components/ui/confirm";
import { EmptyState } from "@/components/ui/empty-state";
import { ListScreen } from "@/components/ui/list-screen";
import { ColorDot, Row, RowGroup } from "@/components/ui/row";
import { SwipeToDelete } from "@/components/ui/swipe-to-delete";
import { Text } from "@/components/ui/text";
import { paletteColor } from "@/constants/palette";
import { deleteTag, listTags, tagUsageStats } from "@/db/queries/tags";
import type { Tag } from "@/db/types";
import { useMarkInteractive } from "@/hooks/use-mark-interactive";

/** Row height LegendList assumes before it has measured one. */
const ESTIMATED_ROW = 53;

export default function TagsIndex() {
  const router = useRouter();
  const { scheme, colors, spacing } = useTheme();
  const [tags, setTags] = useState<Tag[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(() => {
    listTags(true).then(setTags).finally(() => setLoaded(true));
  }, []);

  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  useMarkInteractive(loaded);

  const visible = tags.filter((t) => showArchived || !t.archived);

  const remove = useCallback(async (tag: Tag) => {
    const stats = await tagUsageStats(tag.slug);
    const used = stats.items > 0 || stats.trips > 0;
    const ok = await confirmDestructive(
      `Delete "${tag.display_name}"?`,
      used
        ? `It is on ${stats.items} item${stats.items === 1 ? "" : "s"} and ${stats.trips} trip${stats.trips === 1 ? "" : "s"}, and will be removed from all of them. Archive it instead to keep it where it already is.`
        : "This cannot be undone.",
      "Delete"
    );
    if (!ok) return;
    await deleteTag(tag.slug);
    reload();
  }, [reload]);

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable onPress={() => router.push("/tags/new")} hitSlop={8}>
              <Text variant="label" color={colors.accent}>New</Text>
            </Pressable>
          ),
        }}
      />
      <ListScreen
        data={visible}
        estimatedItemSize={ESTIMATED_ROW}
        keyExtractor={(tag) => tag.slug}
        // One rounded group around the whole list: the first and last rows get
        // the corners, so the group has to be drawn by the rows themselves
        // rather than by a container the list sits inside.
        renderItem={({ item, index }) => (
          <RowGroup first={index === 0} last={index === visible.length - 1}>
            <SwipeToDelete onDelete={() => remove(item)}>
              <Row
                title={item.display_name}
                subtitle={item.archived ? "Archived" : undefined}
                leading={<ColorDot color={paletteColor(item.color, scheme)} emoji={item.emoji} />}
                onPress={() => router.push(`/tags/${item.slug}`)}
                last={index === visible.length - 1}
              />
            </SwipeToDelete>
          </RowGroup>
        )}
        ListEmptyComponent={
          loaded ? (
            <EmptyState
              emoji="🏷️"
              title="No tags yet"
              body="Tags are how a packing list builds itself. Tag your items, then tag a trip the same way."
              actionLabel="New Tag"
              onAction={() => router.push("/tags/new")}
            />
          ) : null
        }
        ListFooterComponent={
          visible.length > 0 ? (
            <View style={{ paddingTop: spacing.md }}>
              <Pressable onPress={() => setShowArchived((v) => !v)} hitSlop={8}>
                <Text variant="caption" color={colors.accent}>
                  {showArchived ? "Hide archived" : "Show archived"}
                </Text>
              </Pressable>
            </View>
          ) : null
        }
      />
    </>
  );
}
