import { useFocusEffect, useRouter, Stack } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

import { TagChip } from "@/components/tag-chip";
import { useTheme } from "@/components/theme-provider";
import { confirmDestructive } from "@/components/ui/confirm";
import { EmptyState } from "@/components/ui/empty-state";
import { Row, RowGroup } from "@/components/ui/row";
import { Screen } from "@/components/ui/screen";
import { SwipeToDelete } from "@/components/ui/swipe-to-delete";
import { Text } from "@/components/ui/text";
import { deleteItem, itemTripCount, listItemsWithTags } from "@/db/queries/items";
import { listTags } from "@/db/queries/tags";
import type { ItemWithTags, Tag } from "@/db/types";
import { formatPerDay, isPerDay } from "@/domain/quantity";
import { useMarkInteractive } from "@/hooks/use-mark-interactive";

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

  const remove = async (item: ItemWithTags) => {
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
  };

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
      <Screen>
        <View style={{ gap: spacing.md }}>
          {tags.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: spacing.xs, paddingVertical: 4 }}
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
          )}

          {filtered.length === 0 ? (
            <EmptyState
              emoji="📦"
              title={items.length === 0 ? "No items yet" : "No matches"}
              body={items.length === 0 ? "Add your first item to start building your catalogue." : "Try a different search."}
              actionLabel={items.length === 0 ? "New Item" : undefined}
              onAction={items.length === 0 ? () => router.push("/items/new") : undefined}
            />
          ) : (
            <RowGroup>
              {filtered.map((it, index) => (
                <SwipeToDelete key={it.id} onDelete={() => remove(it)}>
                  <Row
                    title={it.name}
                    subtitle={it.tags.map((t) => t.display_name).join(", ") || undefined}
                    value={
                      isPerDay(it)
                        ? formatPerDay(it.per_day!)
                        : it.default_quantity > 1
                          ? `× ${it.default_quantity}`
                          : undefined
                    }
                    onPress={() => router.push(`/items/${it.id}`)}
                    last={index === filtered.length - 1}
                  />
                </SwipeToDelete>
              ))}
            </RowGroup>
          )}
        </View>
      </Screen>
    </>
  );
}
