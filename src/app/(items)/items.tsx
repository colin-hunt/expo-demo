import { useCallback, useMemo, useState } from "react";
import { View, Pressable, TextInput, ScrollView } from "react-native";
import { useFocusEffect, useRouter, Stack } from "expo-router";
import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { Card } from "@/components/ui/card";
import { TagChip, TagChipRow } from "@/components/tag-chip";
import { EmptyState } from "@/components/ui/empty-state";
import { useTheme } from "@/components/theme-provider";
import { listItemsWithTags } from "@/db/queries/items";
import { formatPerDay, isPerDay } from "@/domain/quantity";
import { listTags } from "@/db/queries/tags";
import type { ItemWithTags, Tag } from "@/db/types";
import { useMarkInteractive } from "@/hooks/use-mark-interactive";

export default function ItemsIndex() {
  const router = useRouter();
  const { colors, spacing, radius } = useTheme();
  const [items, setItems] = useState<ItemWithTags[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<string[]>([]);

  const [loaded, setLoaded] = useState(false);

  useFocusEffect(useCallback(() => {
    Promise.all([
      listItemsWithTags().then(setItems),
      listTags().then(setTags),
    ]).finally(() => setLoaded(true));
  }, []));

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

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable onPress={() => router.push("/items/new")} style={{ paddingHorizontal: 12 }}>
              <Text variant="label" color={colors.accent}>+ New</Text>
            </Pressable>
          ),
        }}
      />
      <Screen>
        <View style={{ gap: spacing.md }}>
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Search items and tags…"
            placeholderTextColor={colors.textMuted}
            style={{
              backgroundColor: colors.surface, color: colors.text,
              borderRadius: radius.md, borderWidth: 1, borderColor: colors.border,
              paddingHorizontal: spacing.md, paddingVertical: spacing.md, fontSize: 16, minHeight: 44,
            }}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.xs, paddingVertical: 4 }}>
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

          {filtered.length === 0 ? (
            <EmptyState
              emoji="📦"
              title={items.length === 0 ? "No items yet" : "No matches"}
              body={items.length === 0 ? "Add your first item to start building your catalogue." : "Try a different search."}
              actionLabel={items.length === 0 ? "New Item" : undefined}
              onAction={items.length === 0 ? () => router.push("/items/new") : undefined}
            />
          ) : (
            <View style={{ gap: spacing.sm }}>
              {filtered.map((it) => (
                <Card key={it.id} onPress={() => router.push(`/items/${it.id}`)}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: spacing.md }}>
                    <View style={{ flex: 1, gap: 6 }}>
                      <Text variant="label">{it.name}</Text>
                      {it.tags.length > 0 && <TagChipRow tags={it.tags} max={4} small />}
                    </View>
                    {(isPerDay(it) || it.default_quantity > 1) && (
                      <View style={{
                        backgroundColor: colors.surfaceAlt, borderRadius: 999,
                        paddingHorizontal: 8, paddingVertical: 2,
                      }}>
                        <Text variant="caption" muted>
                          {isPerDay(it) ? formatPerDay(it.per_day!) : `× ${it.default_quantity}`}
                        </Text>
                      </View>
                    )}
                  </View>
                </Card>
              ))}
            </View>
          )}
        </View>
      </Screen>
    </>
  );
}
