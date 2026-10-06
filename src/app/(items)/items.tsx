import { useFocusEffect, useRouter, Stack } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView } from "react-native";

import { ItemThumb } from "@/components/item-photo";
import { TagChip } from "@/components/tag-chip";
import { useTheme } from "@/components/theme-provider";
import { confirmDestructive } from "@/components/ui/confirm";
import { EmptyState } from "@/components/ui/empty-state";
import { ListScreen } from "@/components/ui/list-screen";
import { Row, RowGroup } from "@/components/ui/row";
import { SwipeToDelete } from "@/components/ui/swipe-to-delete";
import { Text } from "@/components/ui/text";
import { deleteItem, itemTripCount, listItemsWithTags } from "@/db/queries/items";
import { listTags } from "@/db/queries/tags";
import type { ItemWithTags, Tag } from "@/db/types";
import { formatPerDay, isPerDay } from "@/domain/quantity";
import { useMarkInteractive } from "@/hooks/use-mark-interactive";

/** Row height LegendList assumes before it has measured one. */
const ESTIMATED_ROW = 64;

export default function ItemsIndex() {
  const router = useRouter();
  const { colors, spacing } = useTheme();
  const [items, setItems] = useState<ItemWithTags[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(() => {
    Promise.all([
      listItemsWithTags().then(setItems),
      listTags().then(setTags),
    ]).finally(() => setLoaded(true));
  }, []);

  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  useMarkInteractive(loaded);

  const filtered = useMemo(() => {
    return items.filter((it) => {
      const ql = q.trim().toLowerCase();
      const matchQ = !ql ||
        it.name.toLowerCase().includes(ql) ||
        it.tags.some((t) => t.slug.includes(ql) || t.display_name.toLowerCase().includes(ql));
      const matchF = filter.length === 0 || it.tags.some((t) => filter.includes(t.slug));
      return matchQ && matchF;
    });
  }, [items, q, filter]);

  const remove = useCallback(async (item: ItemWithTags) => {
    const trips = await itemTripCount(item.id);
    const ok = await confirmDestructive(
      `Delete "${item.name}"?`,
      trips > 0
        ? `It is on ${trips} trip${trips === 1 ? "" : "s"} and will be removed from all of them, past ones included. Archive it instead to keep it where it already is.`
        : "This cannot be undone.",
      "Delete"
    );
    if (!ok) return;
    await deleteItem(item.id);
    reload();
  }, [reload]);

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable onPress={() => router.push("/items/new")} hitSlop={8}>
              <Text variant="label" color={colors.accent}>New</Text>
            </Pressable>
          ),
          // The native search bar, rather than a text field drawn into the
          // content. It tucks under the large title and pins itself while
          // scrolling, the way Mail and Settings do.
          headerSearchBarOptions: {
            placeholder: "Search items and tags",
            onChangeText: (event) => setQ(event.nativeEvent.text),
            hideWhenScrolling: false,
          },
        }}
      />
      <ListScreen
        data={filtered}
        estimatedItemSize={ESTIMATED_ROW}
        keyExtractor={(item) => item.id}
        renderItem={({ item, index }) => (
          <RowGroup first={index === 0} last={index === filtered.length - 1}>
            <SwipeToDelete onDelete={() => remove(item)}>
              <Row
                title={item.name}
                leading={item.photo_uri ? <ItemThumb photo={item.photo_uri} /> : undefined}
                subtitle={item.tags.map((t) => t.display_name).join(", ") || undefined}
                value={
                  isPerDay(item)
                    ? formatPerDay(item.per_day!)
                    : item.default_quantity > 1
                      ? `× ${item.default_quantity}`
                      : undefined
                }
                onPress={() => router.push(`/items/${item.id}`)}
                last={index === filtered.length - 1}
              />
            </SwipeToDelete>
          </RowGroup>
        )}
        ListHeaderComponent={
          tags.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: spacing.xs, paddingBottom: spacing.md }}
            >
              {tags.map((t) => (
                <TagChip
                  key={t.slug}
                  tag={t}
                  small
                  selected={filter.includes(t.slug)}
                  onPress={() => setFilter((cur) => cur.includes(t.slug) ? cur.filter((s) => s !== t.slug) : [...cur, t.slug])}
                />
              ))}
            </ScrollView>
          ) : null
        }
        ListEmptyComponent={
          loaded ? (
            <EmptyState
              emoji="📦"
              title={items.length === 0 ? "No items yet" : "No matches"}
              body={items.length === 0 ? "Add your first item to start building your catalogue." : "Try a different search."}
              actionLabel={items.length === 0 ? "New Item" : undefined}
              onAction={items.length === 0 ? () => router.push("/items/new") : undefined}
            />
          ) : null
        }
      />
    </>
  );
}
