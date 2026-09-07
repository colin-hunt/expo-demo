import { useFocusEffect, useRouter, Stack } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";

import { useTheme } from "@/components/theme-provider";
import { confirmDestructive } from "@/components/ui/confirm";
import { EmptyState } from "@/components/ui/empty-state";
import { ColorDot, Row, RowGroup } from "@/components/ui/row";
import { Screen } from "@/components/ui/screen";
import { SwipeToDelete } from "@/components/ui/swipe-to-delete";
import { Text } from "@/components/ui/text";
import { paletteColor } from "@/constants/palette";
import { deleteTag, listTags, tagUsageStats } from "@/db/queries/tags";
import type { Tag } from "@/db/types";
import { useMarkInteractive } from "@/hooks/use-mark-interactive";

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

  const remove = async (tag: Tag) => {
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
  };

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
      <Screen>
        {visible.length === 0 ? (
          <EmptyState
            emoji="🏷️"
            title="No tags yet"
            body="Tags are how a packing list builds itself. Tag your items, then tag a trip the same way."
            actionLabel="New Tag"
            onAction={() => router.push("/tags/new")}
          />
        ) : (
          <View style={{ gap: spacing.lg }}>
            <RowGroup>
              {visible.map((tag, index) => (
                <SwipeToDelete key={tag.slug} onDelete={() => remove(tag)}>
                  <Row
                    title={tag.display_name}
                    subtitle={tag.archived ? "Archived" : undefined}
                    leading={<ColorDot color={paletteColor(tag.color, scheme)} emoji={tag.emoji} />}
                    onPress={() => router.push(`/tags/${tag.slug}`)}
                    last={index === visible.length - 1}
                  />
                </SwipeToDelete>
              ))}
            </RowGroup>

            <Pressable onPress={() => setShowArchived((v) => !v)} hitSlop={8}>
              <Text variant="caption" color={colors.accent}>
                {showArchived ? "Hide archived" : "Show archived"}
              </Text>
            </Pressable>
          </View>
        )}
      </Screen>
    </>
  );
}
