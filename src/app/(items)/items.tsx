import { Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ScrollView, View } from "react-native";

import { ItemThumb, THUMB_EDGE } from "@/components/item-photo";
import { TagChip, TagChipRow } from "@/components/tag-chip";
import { useTheme } from "@/components/theme-provider";
import { confirmDestructive } from "@/components/ui/confirm";
import { EDIT_TOOLBAR_CLEARANCE, EditToolbar } from "@/components/ui/edit-toolbar";
import { EmptyState } from "@/components/ui/empty-state";
import { HeaderActions } from "@/components/ui/header-button";
import { ListScreen } from "@/components/ui/list-screen";
import { Pill } from "@/components/ui/pill";
import { ROW_HEIGHT, Row, SectionHeader } from "@/components/ui/row";
import { SwipeToDelete } from "@/components/ui/swipe-to-delete";
import { Text } from "@/components/ui/text";
import { ROW_INSET, SPACING } from "@/constants/theme";
import {
  deleteItem,
  deleteItems,
  itemTripCount,
  itemsTripCount,
  listItemsWithTags,
  setItemsArchived,
} from "@/db/queries/items";
import { listTags } from "@/db/queries/tags";
import type { ItemWithTags, Tag } from "@/db/types";
import { formatPerDay, isPerDay } from "@/domain/quantity";
import { useMarkInteractive } from "@/hooks/use-mark-interactive";
import { useSelection } from "@/hooks/use-selection";

/** Tags shown inline on a row before the rest collapse into a "+n". */
const TAGS_PER_ROW = 3;

/**
 * The catalogue is one virtualized run of rows with letter headings in it, the
 * way Contacts and Music draw a long alphabetical list. Headings are entries
 * rather than a separate component so the list still recycles them.
 *
 * Edit mode and the selection ride *on the entry* rather than being read from a
 * closure inside `renderItem`. A virtualized list decides what to re-render
 * from its data, so state held outside the data never reaches rows that are
 * already mounted: turning Edit on raised the toolbar and left every row
 * looking exactly as it had.
 */
type Entry =
  | { kind: "header"; key: string; title: string }
  | {
      kind: "item";
      key: string;
      item: ItemWithTags;
      last: boolean;
      editing: boolean;
      selected: boolean;
    };

export default function ItemsIndex() {
  const router = useRouter();
  const [items, setItems] = useState<ItemWithTags[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const sel = useSelection<string>();

  const reload = useCallback(() => {
    Promise.all([listItemsWithTags().then(setItems), listTags().then(setTags)]).finally(() =>
      setLoaded(true)
    );
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  useMarkInteractive(loaded);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((it) => {
      const matchQ =
        !q ||
        it.name.toLowerCase().includes(q) ||
        (it.notes ?? "").toLowerCase().includes(q) ||
        it.tags.some((t) => t.slug.includes(q) || t.display_name.toLowerCase().includes(q));
      const matchF = filter.length === 0 || it.tags.some((t) => filter.includes(t.slug));
      return matchQ && matchF;
    });
  }, [items, query, filter]);

  // Letter headings only on the full catalogue. While searching or filtering
  // the result is short and grouping it by initial just adds chrome to a list
  // the user is already scanning as one block.
  const grouped = !query.trim() && filter.length === 0;

  const entries = useMemo<Entry[]>(() => {
    const sorted = [...filtered].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
    );
    if (!grouped) {
      return sorted.map((item, i) => ({
        kind: "item" as const,
        key: item.id,
        item,
        last: i === sorted.length - 1,
        editing: sel.editing,
        selected: sel.isSelected(item.id),
      }));
    }

    const out: Entry[] = [];
    let letter: string | null = null;
    sorted.forEach((item, i) => {
      const initial = initialOf(item.name);
      if (initial !== letter) {
        letter = initial;
        // No count beside the letter. "B 4" reads as a label; Contacts and
        // Music show the letter alone, and the number is not what the user is
        // scanning for.
        out.push({ kind: "header", key: `h-${initial}`, title: initial });
      }
      const next = sorted[i + 1];
      out.push({
        kind: "item",
        key: item.id,
        item,
        // Last of its letter group, so the hairline stops before the heading.
        last: !next || initialOf(next.name) !== initial,
        editing: sel.editing,
        selected: sel.isSelected(item.id),
      });
    });
    return out;
  }, [filtered, grouped, sel]);

  const visibleIds = useMemo(() => filtered.map((i) => i.id), [filtered]);

  const removeOne = useCallback(
    async (item: ItemWithTags) => {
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
    },
    [reload]
  );

  const removeSelected = useCallback(async () => {
    const ids = Array.from(sel.selected);
    if (!ids.length) return;
    const trips = await itemsTripCount(ids);
    const ok = await confirmDestructive(
      `Delete ${ids.length} item${ids.length === 1 ? "" : "s"}?`,
      trips > 0
        ? `They are on ${trips} trip${trips === 1 ? "" : "s"} and will be removed from all of them, past ones included. Archiving keeps them where they already are.`
        : "This cannot be undone.",
      "Delete"
    );
    if (!ok) return;
    await deleteItems(ids);
    sel.stop();
    reload();
  }, [sel, reload]);

  // The non-destructive half of the advice every delete confirmation gives:
  // an archived item stays on the trips it is already on.
  const archiveSelected = useCallback(async () => {
    const ids = Array.from(sel.selected);
    if (!ids.length) return;
    await setItemsArchived(ids, true);
    sel.stop();
    reload();
  }, [sel, reload]);

  return (
    <>
      <HeaderActions
        placement="left"
        actions={[
          sel.editing
            ? { label: "Done", prominent: true, onPress: sel.stop }
            : items.length > 0 && { label: "Edit", onPress: sel.start },
        ]}
      />
      <HeaderActions
        placement="right"
        actions={[
          !sel.editing && {
            label: "New item",
            icon: { ios: "plus", android: "add" },
            onPress: () => router.push("/items/new"),
          },
        ]}
      />
      <Stack.Screen
        options={{
          // The native search bar, rather than a text field drawn into the
          // content. It tucks under the large title and pins itself while
          // scrolling, the way Mail and Settings do.
          headerSearchBarOptions: {
            placeholder: "Search items, tags, and notes",
            onChangeText: (event) => setQuery(event.nativeEvent.text),
            hideWhenScrolling: false,
          },
        }}
      />
      <ListScreen
        data={entries}
        estimatedItemSize={ROW_HEIGHT}
        keyExtractor={(entry) => entry.key}
        extraBottomInset={sel.editing ? EDIT_TOOLBAR_CLEARANCE : 0}
        renderItem={({ item: entry }) =>
          entry.kind === "header" ? (
            <SectionHeader title={entry.title} />
          ) : (
            <SwipeToDelete onDelete={() => removeOne(entry.item)} disabled={entry.editing}>
              <ItemRow
                item={entry.item}
                last={entry.last}
                editing={entry.editing}
                selected={entry.selected}
                // `entry.editing`, not `sel.editing`, for the same reason the
                // flag is on the entry at all: this handler is captured when
                // the row renders, and the entry is the only thing guaranteed
                // to be current.
                onPress={() =>
                  entry.editing ? sel.toggle(entry.item.id) : router.push(`/items/${entry.item.id}`)
                }
                onLongPress={() => {
                  if (entry.editing) return;
                  sel.start();
                  sel.toggle(entry.item.id);
                }}
              />
            </SwipeToDelete>
          )
        }
        ListHeaderComponent={
          tags.length > 0 && !sel.editing ? (
            <TagFilterStrip
              tags={tags}
              filter={filter}
              onToggle={(slug) =>
                setFilter((cur) =>
                  cur.includes(slug) ? cur.filter((s) => s !== slug) : [...cur, slug]
                )
              }
              onClear={() => setFilter([])}
            />
          ) : null
        }
        ListEmptyComponent={
          loaded ? (
            items.length === 0 ? (
              <EmptyState
                emoji="📦"
                title="No items yet"
                body="Add your first item to start building your catalogue."
                actionLabel="New Item"
                onAction={() => router.push("/items/new")}
              />
            ) : (
              <EmptyState
                title="No matches"
                body={
                  query.trim()
                    ? `Nothing matches “${query.trim()}”.`
                    : "No items carry all of the selected tags."
                }
                actionLabel={filter.length ? "Clear filter" : undefined}
                onAction={filter.length ? () => setFilter([]) : undefined}
              />
            )
          ) : null
        }
        ListFooterComponent={
          filtered.length > 0 ? (
            <View style={{ paddingTop: SPACING.lg, paddingHorizontal: ROW_INSET }}>
              <Text variant="caption" faint>
                {filtered.length} of {items.length} item{items.length === 1 ? "" : "s"}
              </Text>
            </View>
          ) : null
        }
      />
      {sel.editing ? (
        <EditToolbar
          count={sel.count}
          allSelected={visibleIds.length > 0 && visibleIds.every((id) => sel.isSelected(id))}
          onSelectAll={() => sel.selectAll(visibleIds)}
          onArchive={archiveSelected}
          onDelete={removeSelected}
        />
      ) : null}
    </>
  );
}

/** First letter a name sorts under. Anything non-alphabetic groups under "#". */
function initialOf(name: string): string {
  const c = name.trim().charAt(0).toUpperCase();
  return /[A-Z]/.test(c) ? c : "#";
}

/**
 * The row of tags above the list.
 *
 * A horizontal strip of the app's own chips rather than a dropdown: the tags
 * *are* colours, and picking one should show that colour. Multiple tags widen
 * the match rather than narrowing it, which is what makes "Beach or Hiking" a
 * single gesture.
 */
function TagFilterStrip({
  tags,
  filter,
  onToggle,
  onClear,
}: {
  tags: Tag[];
  filter: string[];
  onToggle: (slug: string) => void;
  onClear: () => void;
}) {
  const { colors } = useTheme();
  const active = filter.length > 0;

  return (
    <View style={{ gap: SPACING.xs, paddingBottom: SPACING.sm }}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: SPACING.xs, paddingHorizontal: ROW_INSET }}>
        {tags.map((t) => (
          <TagChip
            key={t.slug}
            tag={t}
            small
            selected={filter.includes(t.slug)}
            onPress={() => onToggle(t.slug)}
          />
        ))}
      </ScrollView>
      {active ? (
        <View style={{ paddingHorizontal: ROW_INSET }}>
          <Text variant="caption" color={colors.accent} onPress={onClear}>
            Clear filter
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function ItemRow({
  item,
  last,
  editing,
  selected,
  onPress,
  onLongPress,
}: {
  item: ItemWithTags;
  last: boolean;
  editing: boolean;
  selected: boolean;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const quantity = isPerDay(item)
    ? formatPerDay(item.per_day!)
    : item.default_quantity > 1
      ? `×${item.default_quantity}`
      : null;

  return (
    <Row
      title={item.name}
      // Item ids are random, so automation finds a row by its name: "Beach towel" -> item-row-beach-towel.
      testID={`item-row-${item.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
      leading={item.photo_uri ? <ItemThumb photo={item.photo_uri} /> : undefined}
      leadingWidth={THUMB_EDGE}
      // The tags are the item's colour and the reason it lands on a trip, so
      // they are drawn as chips rather than flattened into a grey
      // comma-separated line.
      subtitleContent={
        item.tags.length > 0 ? (
          <TagChipRow tags={item.tags} max={TAGS_PER_ROW} small inline />
        ) : (
          <Text variant="subtitle" faint>
            Untagged
          </Text>
        )
      }
      accessory={quantity ? <Pill label={quantity} /> : undefined}
      chevron={!editing}
      selectable={editing}
      selected={selected}
      onPress={onPress}
      onLongPress={onLongPress}
      last={last}
      dimmed={!!item.archived}
    />
  );
}
