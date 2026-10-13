import { BottomSheet, Column, Icon as NativeIcon } from "@expo/ui";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { Observe } from "expo-observe";
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Alert, FlatList, Platform, Pressable, TextInput, View } from "react-native";

import { TagChip } from "@/components/tag-chip";
import { useTheme } from "@/components/theme-provider";
import { ActionRow } from "@/components/ui/form";
import { EDIT_TOOLBAR_CLEARANCE, EditToolbar } from "@/components/ui/edit-toolbar";
import { EmptyState } from "@/components/ui/empty-state";
import { HeaderButton, HeaderIconButton } from "@/components/ui/header-button";
import { Icon } from "@/components/ui/icon";
import { ListScreen } from "@/components/ui/list-screen";
import { Pill } from "@/components/ui/pill";
import { ROW_HEIGHT, Row, SectionHeader } from "@/components/ui/row";
import { Segmented } from "@/components/ui/segmented";
import { Sheet } from "@/components/ui/sheet";
import { SwipeToDelete } from "@/components/ui/swipe-to-delete";
import { Text } from "@/components/ui/text";
import { RADIUS, ROW_INSET, SPACING } from "@/constants/theme";
import { createItem, listItems } from "@/db/queries/items";
import {
  addEntry,
  addItemTags,
  deleteTrip,
  getTrip,
  getTripTags,
  itemTripTagOverlap,
  listPackingEntries,
  removeEntry,
  removeTripTag,
  resetEntryQuantity,
  setEntryQuantity,
  setTripCompleted,
  setTripLocked,
  togglePacked,
} from "@/db/queries/trips";
import type { Item, PackingRow, Tag, Trip } from "@/db/types";
import { formatDays, formatPerDay, isPerDay, tripDays } from "@/domain/quantity";
import { useMarkInteractive } from "@/hooks/use-mark-interactive";
import { useSelection } from "@/hooks/use-selection";

function fmtDate(n: number | null) {
  if (!n) return "";
  return new Date(n).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function tactile() {
  if (Platform.OS !== "web") Haptics.selectionAsync().catch(() => {});
}

/**
 * Explains where a row's quantity came from: a per-day rate applied to the trip
 * length, or a number the user typed. Returns null when there is nothing worth
 * saying (a plain fixed quantity).
 */
function qtyCaption(row: PackingRow, days: number | null): string | null {
  // A fixed quantity explains itself — only per-day items need a caption, to
  // show the rate and why it did or did not scale.
  if (!isPerDay(row)) return null;
  const rate = formatPerDay(row.per_day!);
  if (row.quantity_locked) return `${rate} · set by hand`;
  const span = formatDays(days);
  return span ? `${rate} × ${span}` : `${rate} · add trip dates to scale`;
}

/**
 * Menu icons. `Icon.select` rather than a bare SF Symbol string, so the Android
 * bundle gets the Material vector and neither platform carries the other's
 * asset — the pattern the developer screens already use.
 */
const ICON_DATES = NativeIcon.select({
  ios: "calendar",
  android: import("@expo/material-symbols/calendar_month.xml"),
});
const ICON_COMPLETE = NativeIcon.select({
  ios: "checkmark.circle",
  android: import("@expo/material-symbols/check_circle.xml"),
});
const ICON_REVIEW = NativeIcon.select({
  ios: "arrow.uturn.backward",
  android: import("@expo/material-symbols/undo.xml"),
});
const ICON_DELETE = NativeIcon.select({
  ios: "trash",
  android: import("@expo/material-symbols/delete.xml"),
});
const ICON_COPY = NativeIcon.select({
  ios: "doc.on.doc",
  android: import("@expo/material-symbols/content_copy.xml"),
});

/**
 * The packing list is one virtualized run: a meta block, then a heading and a
 * set of rows per tag. It used to be a `ScrollView` of nested `map`s, which
 * rendered every row on every trip whether it was on screen or not.
 */
type Entry =
  | { kind: "header"; key: string; tag: Tag | null; count: number }
  | {
      kind: "row";
      key: string;
      row: PackingRow;
      last: boolean;
      /**
       * Edit mode and the selection ride on the entry, not on a closure inside
       * `renderItem`. A virtualized list decides what to re-render from its
       * data, so state held outside the data never reaches rows that are
       * already mounted.
       */
      editing: boolean;
      selected: boolean;
    };

export default function TripDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [tags, setTags] = useState<Tag[]>([]);
  const [entries, setEntries] = useState<PackingRow[]>([]);
  const [filter, setFilter] = useState<"all" | "unpacked">("all");
  const [showAdd, setShowAdd] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const sel = useSelection<string>();

  const reload = useCallback(async () => {
    if (!id) return;
    const [t, tg, e] = await Promise.all([getTrip(id), getTripTags(id), listPackingEntries(id)]);
    setTrip(t);
    setTags(tg);
    setEntries(e);
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  const completed = !!trip?.completed_at;
  const locked = !!trip?.locked_at;
  const days = tripDays(trip?.start_date ?? null, trip?.end_date ?? null);
  const hasPerDayItems = entries.some(isPerDay);
  const filtered = useMemo(
    () => (locked && filter === "unpacked" ? entries.filter((e) => !e.packed) : entries),
    [entries, filter, locked]
  );

  const grouped = useMemo(() => {
    const map = new Map<string, PackingRow[]>();
    for (const e of filtered) {
      const key = e.source_tag ?? "__other__";
      const arr = map.get(key) ?? [];
      arr.push(e);
      map.set(key, arr);
    }
    const order = tags.map((t) => t.slug);
    const orderedKeys = [
      ...order.filter((k) => map.has(k)),
      ...(map.has("__other__") ? ["__other__"] : []),
    ];
    return orderedKeys.map((k) => ({
      key: k,
      tag: tags.find((t) => t.slug === k) ?? null,
      items: map.get(k)!,
    }));
  }, [filtered, tags]);

  const listEntries = useMemo<Entry[]>(() => {
    const out: Entry[] = [];
    for (const g of grouped) {
      out.push({ kind: "header", key: `h-${g.key}`, tag: g.tag, count: g.items.length });
      g.items.forEach((row, i) => {
        out.push({
          kind: "row",
          key: row.item_id,
          row,
          last: i === g.items.length - 1,
          editing: sel.editing,
          selected: sel.isSelected(row.item_id),
        });
      });
    }
    return out;
  }, [grouped, sel]);

  const tripTagSlugs = useMemo(() => new Set(tags.map((t) => t.slug)), [tags]);
  const visibleIds = useMemo(() => filtered.map((e) => e.item_id), [filtered]);
  const packedCount = entries.filter((e) => e.packed).length;

  useMarkInteractive(!!trip);

  const onComplete = async () => {
    if (!trip) return;
    setMenuOpen(false);
    await setTripCompleted(trip.id, true);
    Observe.logEvent("trip.completed", { attributes: { itemCount: entries.length, packedCount } });
    reload();
  };

  const onReopen = async () => {
    if (!trip) return;
    await setTripCompleted(trip.id, false);
    reload();
  };

  // Hand the whole list off as plain text — headed with the trip and the tag it
  // leans on most, then a bullet per item — so it drops cleanly into Notes or a
  // message to whoever else is packing.
  const onCopy = () => {
    if (!trip) return;
    setMenuOpen(false);
    const heading = `${trip.name} — #${tags[0].display_name}`;
    const lines = entries.map(
      (e) => `• ${e.name}${e.quantity > 1 ? ` ×${e.quantity}` : ""}`
    );
    Clipboard.setStringAsync([heading, "", ...lines].join("\n"));
    tactile();
  };

  const onLock = async () => {
    if (!trip) return;
    sel.stop();
    await setTripLocked(trip.id, true);
    Observe.logEvent("trip.locked", { attributes: { itemCount: entries.length } });
    reload();
  };

  const onUnlock = () => {
    if (!trip) return;
    setMenuOpen(false);
    const go = async () => {
      await setTripLocked(trip.id, false);
      reload();
    };
    if (Platform.OS === "web") {
      if (confirm("Return to review? You can prune the list again.")) go();
    } else {
      Alert.alert("Return to review?", "You can prune the list again before locking back in.", [
        { text: "Cancel", style: "cancel" },
        { text: "Review", onPress: go },
      ]);
    }
  };

  const onDelete = () => {
    if (!trip) return;
    setMenuOpen(false);
    const go = async () => {
      await deleteTrip(trip.id);
      router.back();
    };
    if (Platform.OS === "web") {
      if (confirm("Delete this trip?")) go();
    } else {
      Alert.alert("Delete trip?", "This cannot be undone.", [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: go },
      ]);
    }
  };

  /**
   * Pruning an item offers to retag it as well, because removing it from this
   * trip alone leaves it being suggested for the next one. Three buttons in a
   * native alert, rather than the bespoke dialog this replaces.
   */
  const onPrune = useCallback(
    (row: PackingRow) => {
      if (!trip) return;
      const justRemove = async () => {
        await removeEntry(trip.id, row.item_id);
        reload();
      };
      const removeAndEdit = async () => {
        await removeEntry(trip.id, row.item_id);
        reload();
        router.push({
          pathname: "/trips/edit-item-tags",
          params: { itemId: row.item_id, name: row.name },
        });
      };
      if (Platform.OS === "web") {
        justRemove();
        return;
      }
      Alert.alert(
        `Remove “${row.name}”?`,
        "Remove it from this trip, or also edit its tags so it stops being suggested for future ones.",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Remove & Edit Tags", onPress: removeAndEdit },
          { text: "Remove", style: "destructive", onPress: justRemove },
        ]
      );
    },
    [trip, reload, router]
  );

  const removeSelected = useCallback(async () => {
    if (!trip) return;
    const ids = Array.from(sel.selected);
    if (!ids.length) return;
    // Sequential rather than one statement: `removeEntry` is the only path that
    // keeps the trip's `updated_at` and its grouping consistent.
    for (const itemId of ids) {
      await removeEntry(trip.id, itemId);
    }
    sel.stop();
    reload();
  }, [trip, sel, reload]);

  if (!trip) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, padding: SPACING.lg }}>
        <Text faint>Loading…</Text>
      </View>
    );
  }

  const reviewing = !completed && !locked;

  return (
    <>
      <Stack.Screen
        options={{
          title: trip.name,
          // Only declared while editing. Declaring `headerLeft` at all replaces
          // the native back button, so an always-present one that happens to
          // render nothing would strand the user on this screen.
          ...(sel.editing
            ? {
                headerLeft: () => <HeaderButton label="Done" prominent onPress={sel.stop} />,
                headerBackVisible: false,
              }
            : null),
          headerRight: () =>
            sel.editing ? null : (
              <View style={{ flexDirection: "row", gap: SPACING.lg, alignItems: "center" }}>
                {reviewing && entries.length > 0 ? (
                  <HeaderButton label="Select" onPress={sel.start} />
                ) : null}
                <HeaderIconButton
                  ios="ellipsis.circle"
                  android="more_horiz"
                  label="Trip actions"
                  onPress={() => setMenuOpen(true)}
                />
              </View>
            ),
        }}
      />

      <ListScreen
        data={completed ? [] : listEntries}
        estimatedItemSize={ROW_HEIGHT}
        keyExtractor={(entry) => entry.key}
        extraBottomInset={sel.editing ? EDIT_TOOLBAR_CLEARANCE : 0}
        renderItem={({ item }) =>
          item.kind === "header" ? (
            <TagHeading tag={item.tag} count={item.count} />
          ) : reviewing ? (
            <SwipeToDelete onDelete={() => onPrune(item.row)} disabled={item.editing}>
              <ReviewRow
                row={item.row}
                days={days}
                last={item.last}
                editing={item.editing}
                selected={item.selected}
                onPress={() =>
                  item.editing ? sel.toggle(item.row.item_id) : onPrune(item.row)
                }
                onLongPress={() => {
                  if (item.editing) return;
                  sel.start();
                  sel.toggle(item.row.item_id);
                }}
              />
            </SwipeToDelete>
          ) : (
            <SwipeToDelete
              onDelete={async () => {
                await removeEntry(trip.id, item.row.item_id);
                reload();
              }}>
              <PackingRowItem
                row={item.row}
                days={days}
                last={item.last}
                onToggle={async () => {
                  tactile();
                  await togglePacked(trip.id, item.row.item_id);
                  reload();
                }}
                onQty={async (q) => {
                  await setEntryQuantity(trip.id, item.row.item_id, q);
                  reload();
                }}
                onResetQty={async () => {
                  await resetEntryQuantity(trip.id, item.row.item_id);
                  reload();
                }}
              />
            </SwipeToDelete>
          )
        }
        ListHeaderComponent={
          <TripMeta
            trip={trip}
            tags={tags}
            days={days}
            completed={completed}
            locked={locked}
            reviewing={reviewing}
            hasPerDayItems={hasPerDayItems}
            packed={packedCount}
            total={entries.length}
            filter={filter}
            onFilter={setFilter}
            onEditDates={() =>
              router.push({ pathname: "/trips/edit-dates", params: { id: trip.id } })
            }
            onRemoveTag={async (slug) => {
              await removeTripTag(trip.id, slug);
              reload();
            }}
          />
        }
        ListEmptyComponent={
          completed ? (
            <CompletedSummary entries={entries} onReopen={onReopen} />
          ) : (
            <EmptyState
              title={entries.length === 0 ? "Nothing here yet" : "All packed"}
              body={
                entries.length === 0
                  ? "Add items from your catalogue to start this trip's list."
                  : "Every item on this trip is checked off."
              }
              actionLabel={entries.length === 0 ? "Add Item" : undefined}
              onAction={entries.length === 0 ? () => setShowAdd(true) : undefined}
            />
          )
        }
        ListFooterComponent={
          completed || sel.editing ? null : (
            <TripFooter
              reviewing={reviewing}
              count={entries.length}
              onAdd={() => setShowAdd(true)}
              onLock={onLock}
            />
          )
        }
      />

      {sel.editing ? (
        <EditToolbar
          count={sel.count}
          allSelected={visibleIds.length > 0 && visibleIds.every((i) => sel.isSelected(i))}
          onSelectAll={() => sel.selectAll(visibleIds)}
          onDelete={removeSelected}
          deleteLabel="Remove"
        />
      ) : null}

      <TripMenu
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        completed={completed}
        locked={locked}
        onEditDates={() => {
          setMenuOpen(false);
          router.push({ pathname: "/trips/edit-dates", params: { id: trip.id } });
        }}
        onComplete={onComplete}
        onUnlock={onUnlock}
        onCopy={onCopy}
        onDelete={onDelete}
      />

      <AddItemSheet
        visible={showAdd}
        onClose={() => setShowAdd(false)}
        tripId={trip.id}
        tripTags={tags}
        tripTagSlugs={tripTagSlugs}
        excludeIds={new Set(entries.map((e) => e.item_id))}
        onAdded={reload}
      />
    </>
  );
}

/** The block above the rows: dates, tags, and the progress of the trip. */
function TripMeta({
  trip,
  tags,
  days,
  completed,
  locked,
  reviewing,
  hasPerDayItems,
  packed,
  total,
  filter,
  onFilter,
  onEditDates,
  onRemoveTag,
}: {
  trip: Trip;
  tags: Tag[];
  days: number | null;
  completed: boolean;
  locked: boolean;
  reviewing: boolean;
  hasPerDayItems: boolean;
  packed: number;
  total: number;
  filter: "all" | "unpacked";
  onFilter: (f: "all" | "unpacked") => void;
  onEditDates: () => void;
  onRemoveTag: (slug: string) => void;
}) {
  const { colors } = useTheme();
  const hasDates = !!(trip.start_date || trip.end_date);

  return (
    <View style={{ paddingHorizontal: ROW_INSET, paddingBottom: SPACING.md, gap: SPACING.md }}>
      <Pressable
        onPress={completed ? undefined : onEditDates}
        accessibilityRole="button"
        accessibilityLabel="Edit trip dates"
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: SPACING.xs,
          opacity: pressed ? 0.6 : 1,
        })}>
        <Icon ios="calendar" android="calendar_month" size={14} color={colors.textFaint} />
        <Text variant="subtitle" faint={hasDates} color={hasDates ? undefined : colors.accent}>
          {hasDates
            ? `${fmtDate(trip.start_date)}${trip.start_date && trip.end_date ? " – " : ""}${fmtDate(trip.end_date)}${days != null ? ` · ${formatDays(days)}` : ""}`
            : "Add dates"}
        </Text>
      </Pressable>

      {days == null && hasPerDayItems && !completed ? (
        <Text variant="caption" color={colors.accent}>
          This trip has per-day items. Add a start and end date to scale them.
        </Text>
      ) : null}

      {tags.length > 0 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs }}>
          {tags.map((t) => (
            <TagChip
              key={t.slug}
              tag={t}
              small
              onLongPress={
                completed || locked
                  ? undefined
                  : () => {
                      const ask = () => onRemoveTag(t.slug);
                      if (Platform.OS === "web") {
                        if (confirm(`Remove tag #${t.display_name}?`)) ask();
                      } else {
                        Alert.alert("Remove tag?", `Remove #${t.display_name} from this trip?`, [
                          { text: "Cancel", style: "cancel" },
                          { text: "Remove", style: "destructive", onPress: ask },
                        ]);
                      }
                    }
              }
            />
          ))}
        </View>
      ) : null}

      {reviewing && total > 0 ? (
        <Text variant="subtitle" faint>
          Remove anything you won&rsquo;t pack, then lock the list in to start checking items off.
        </Text>
      ) : null}

      {locked && !completed && total > 0 ? (
        <View style={{ gap: SPACING.sm }}>
          <ProgressBar packed={packed} total={total} />
          <Segmented
            value={filter}
            onChange={onFilter}
            options={[
              { label: "All", value: "all" },
              { label: "Unpacked", value: "unpacked" },
            ]}
          />
        </View>
      ) : null}
    </View>
  );
}

function ProgressBar({ packed, total }: { packed: number; total: number }) {
  const { colors } = useTheme();
  const fraction = total > 0 ? Math.min(1, packed / total) : 0;
  const done = total > 0 && packed >= total;

  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: SPACING.xs }}>
        <Text variant="label" color={done ? colors.accent : colors.text}>
          {packed} of {total} packed
        </Text>
      </View>
      <View
        style={{
          height: 4,
          borderRadius: RADIUS.pill,
          backgroundColor: colors.fill,
          overflow: "hidden",
        }}>
        <View
          style={{
            width: `${fraction * 100}%`,
            height: "100%",
            borderRadius: RADIUS.pill,
            backgroundColor: colors.accent,
          }}
        />
      </View>
    </View>
  );
}

/** A tag's heading above the rows it pulled in. */
function TagHeading({ tag, count }: { tag: Tag | null; count: number }) {
  return <SectionHeader title={tag ? tag.display_name : "Other"} detail={String(count)} />;
}

function ReviewRow({
  row,
  days,
  last,
  editing,
  selected,
  onPress,
  onLongPress,
}: {
  row: PackingRow;
  days: number | null;
  last: boolean;
  editing: boolean;
  selected: boolean;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const { colors } = useTheme();
  const caption = qtyCaption(row, days) ?? row.notes ?? undefined;

  return (
    <Row
      title={row.name}
      subtitle={caption}
      accessory={
        editing ? undefined : (
          <>
            {row.quantity > 1 ? <Pill label={`×${row.quantity}`} /> : null}
            <Icon ios="minus.circle" android="delete" size={20} color={colors.danger} />
          </>
        )
      }
      chevron={false}
      selectable={editing}
      selected={selected}
      onPress={onPress}
      onLongPress={onLongPress}
      last={last}
    />
  );
}

function PackingRowItem({
  row,
  days,
  last,
  onToggle,
  onQty,
  onResetQty,
}: {
  row: PackingRow;
  days: number | null;
  last: boolean;
  onToggle: () => void;
  onQty: (q: number) => void;
  onResetQty: () => void;
}) {
  const caption = qtyCaption(row, days) ?? row.notes ?? undefined;

  const longPress = () => {
    if (Platform.OS === "web" || !row.quantity_locked) return;
    Alert.alert(row.name, undefined, [
      { text: "Cancel", style: "cancel" },
      {
        text: isPerDay(row) ? "Use per-day amount" : "Reset to default quantity",
        onPress: onResetQty,
      },
    ]);
  };

  return (
    <Row
      title={row.name}
      subtitle={caption}
      leading={<Checkbox checked={!!row.packed} onPress={onToggle} />}
      accessory={<Stepper value={row.quantity} onChange={onQty} />}
      chevron={false}
      dimmed={!!row.packed}
      strikethrough={!!row.packed}
      onPress={onToggle}
      onLongPress={longPress}
      last={last}
    />
  );
}

/** The packing checkbox. A real symbol, at the size iOS draws its own. */
function Checkbox({ checked, onPress }: { checked: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      style={({ pressed }) => ({ width: 28, alignItems: "center", opacity: pressed ? 0.5 : 1 })}>
      <Icon
        ios={checked ? "checkmark.circle.fill" : "circle"}
        android={checked ? "check_circle" : "radio_button_unchecked"}
        size={24}
        color={checked ? colors.accent : colors.textFaint}
        weight="regular"
      />
    </Pressable>
  );
}

/**
 * The quantity stepper.
 *
 * One filled capsule with the number between the two controls, rather than two
 * free-floating circles — it reads as a single control and takes less width on
 * a row that already has a title, a caption, and a checkbox.
 */
function Stepper({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const { colors } = useTheme();

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: colors.fill,
        borderRadius: RADIUS.pill,
      }}>
      <Pressable
        hitSlop={6}
        onPress={() => onChange(Math.max(1, value - 1))}
        disabled={value <= 1}
        accessibilityRole="button"
        accessibilityLabel="Decrease quantity"
        style={({ pressed }) => ({
          width: 30,
          height: 30,
          alignItems: "center",
          justifyContent: "center",
          opacity: value <= 1 ? 0.35 : pressed ? 0.5 : 1,
        })}>
        <Icon ios="minus" android="remove" size={13} color={colors.text} />
      </Pressable>
      <Text
        variant="caption"
        style={{ minWidth: 16, textAlign: "center", fontWeight: "600", fontVariant: ["tabular-nums"] }}>
        {value}
      </Text>
      <Pressable
        hitSlop={6}
        onPress={() => onChange(value + 1)}
        accessibilityRole="button"
        accessibilityLabel="Increase quantity"
        style={({ pressed }) => ({
          width: 30,
          height: 30,
          alignItems: "center",
          justifyContent: "center",
          opacity: pressed ? 0.5 : 1,
        })}>
        <Icon ios="plus" android="add" size={13} color={colors.text} />
      </Pressable>
    </View>
  );
}

function TripFooter({
  reviewing,
  count,
  onAdd,
  onLock,
}: {
  reviewing: boolean;
  count: number;
  onAdd: () => void;
  onLock: () => void;
}) {
  const { colors } = useTheme();

  return (
    <View style={{ paddingTop: SPACING.xl, paddingHorizontal: ROW_INSET, gap: SPACING.md }}>
      <Pressable
        onPress={onAdd}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: SPACING.sm,
          opacity: pressed ? 0.6 : 1,
        })}>
        <Icon ios="plus.circle.fill" android="add" size={20} color={colors.accent} />
        <Text color={colors.accent}>Add item</Text>
      </Pressable>

      {reviewing && count > 0 ? (
        <Pressable
          onPress={onLock}
          style={({ pressed }) => ({
            backgroundColor: colors.accent,
            borderRadius: RADIUS.md,
            paddingVertical: 13,
            alignItems: "center",
            opacity: pressed ? 0.8 : 1,
          })}>
          <Text variant="label" color={colors.accentText}>
            Lock in list ({count})
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function CompletedSummary({
  entries,
  onReopen,
}: {
  entries: PackingRow[];
  onReopen: () => void;
}) {
  const { colors } = useTheme();
  const packed = entries.filter((e) => e.packed);

  return (
    <View style={{ paddingHorizontal: ROW_INSET, gap: SPACING.md }}>
      <Text variant="heading">Completed</Text>
      <Text faint>
        {packed.length} of {entries.length} items packed.
      </Text>
      <View style={{ gap: SPACING.xs }}>
        {packed.map((e) => (
          <Text key={e.item_id} variant="subtitle" muted>
            {e.name}
            {e.quantity > 1 ? ` × ${e.quantity}` : ""}
          </Text>
        ))}
      </View>
      <Pressable
        onPress={onReopen}
        style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1, paddingTop: SPACING.sm })}>
        <Text color={colors.accent}>Reopen trip</Text>
      </Pressable>
    </View>
  );
}

/**
 * The trip's action menu.
 *
 * `@expo/ui`'s `BottomSheet` with native rows inside, rather than a transparent
 * `Modal` full of `Pressable`s: this is exactly the case the universal sheet
 * exists for, and it brings the platform's own presentation, drag-to-dismiss,
 * and sizing-to-content with it.
 *
 * No `Host` and no `Form` around it. `BottomSheet` already renders its own
 * absolutely-positioned `Host`, and a `Form` inside would be a third nested
 * host whose grouped list would fight the sheet's fit-to-content sizing.
 */
function TripMenu({
  open,
  onClose,
  completed,
  locked,
  onEditDates,
  onComplete,
  onUnlock,
  onCopy,
  onDelete,
}: {
  open: boolean;
  onClose: () => void;
  completed: boolean;
  locked: boolean;
  onEditDates: () => void;
  onComplete: () => void;
  onUnlock: () => void;
  onCopy: () => void;
  onDelete: () => void;
}) {
  const { colors } = useTheme();

  return (
    <BottomSheet isPresented={open} onDismiss={onClose}>
      <Column alignment="start" spacing={SPACING.xs}>
        {!completed ? (
          <ActionRow icon={ICON_DATES} label="Edit dates" onPress={onEditDates} />
        ) : null}
        <ActionRow icon={ICON_COPY} label="Copy list" onPress={onCopy} />
        {!completed && locked ? (
          <ActionRow icon={ICON_COMPLETE} label="Complete trip" onPress={onComplete} />
        ) : null}
        {!completed && locked ? (
          <ActionRow icon={ICON_REVIEW} label="Return to review" onPress={onUnlock} />
        ) : null}
        <ActionRow icon={ICON_DELETE} label="Delete trip" onPress={onDelete} tone={colors.danger} />
      </Column>
    </BottomSheet>
  );
}

function AddItemSheet({
  visible,
  onClose,
  tripId,
  tripTags,
  tripTagSlugs,
  excludeIds,
  onAdded,
}: {
  visible: boolean;
  onClose: () => void;
  tripId: string;
  tripTags: Tag[];
  tripTagSlugs: Set<string>;
  excludeIds: Set<string>;
  onAdded: () => void;
}) {
  const { colors } = useTheme();
  const [items, setItems] = useState<Item[]>([]);
  const [q, setQ] = useState("");
  const [tagPrompt, setTagPrompt] = useState<{ itemId: string; itemName: string } | null>(null);

  const load = useCallback(() => {
    listItems().then(setItems);
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (visible) load();
    }, [visible, load])
  );

  const query = q.trim().toLowerCase();
  const filtered = items
    .filter((i) => !excludeIds.has(i.id))
    .filter((i) => !query || i.name.toLowerCase().includes(query))
    .slice(0, 50);

  const exactMatch = items.some((i) => i.name.toLowerCase() === query);

  // Add an item to the trip. If it shares no tags with the trip, ask the user to
  // tag it. The quantity is not passed along: addEntry derives it from the
  // item's per-day rate and this trip's length.
  const addWithTagCheck = async (itemId: string, name: string) => {
    if (tripTagSlugs.size > 0) {
      const overlap = await itemTripTagOverlap(itemId, tripId);
      if (overlap.length === 0) {
        setTagPrompt({ itemId, itemName: name });
        return;
      }
    }
    await addEntry(tripId, itemId);
    onAdded();
  };

  const createAndAdd = async () => {
    if (!q.trim()) return;
    const it = await createItem({ name: q.trim() });
    setQ("");
    load();
    await addWithTagCheck(it.id, it.name);
  };

  return (
    <>
      <Sheet visible={visible} title="Add item" onClose={onClose}>
        <View style={{ paddingHorizontal: ROW_INSET, paddingBottom: SPACING.md }}>
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Search your catalogue"
            placeholderTextColor={colors.textFaint}
            autoCorrect={false}
            style={{
              backgroundColor: colors.fill,
              color: colors.text,
              borderRadius: RADIUS.sm,
              paddingHorizontal: SPACING.md,
              paddingVertical: 10,
              fontSize: 17,
              minHeight: 40,
            }}
          />
        </View>
        <FlatList
          data={filtered}
          keyExtractor={(i) => i.id}
          keyboardShouldPersistTaps="handled"
          style={{ maxHeight: 340 }}
          ListEmptyComponent={
            <View style={{ paddingHorizontal: ROW_INSET, paddingVertical: SPACING.md }}>
              <Text faint>{query ? "No matches." : "Your catalogue is empty."}</Text>
            </View>
          }
          // Creating from the search text lives at the bottom of the results,
          // where it only appears once nothing already matches what was typed.
          ListFooterComponent={
            q.trim() && !exactMatch ? (
              <Row
                title={`Create “${q.trim()}”`}
                subtitle="Adds it to your catalogue and to this trip"
                leading={
                  <View style={{ width: 28, alignItems: "center" }}>
                    <Icon ios="plus.circle.fill" android="add" size={20} color={colors.accent} />
                  </View>
                }
                chevron={false}
                onPress={createAndAdd}
                last
              />
            ) : null
          }
          renderItem={({ item, index }) => (
            <Row
              title={item.name}
              subtitle={isPerDay(item) ? formatPerDay(item.per_day!) : undefined}
              accessory={
                <Icon ios="plus.circle" android="add" size={20} color={colors.accent} />
              }
              chevron={false}
              onPress={() => addWithTagCheck(item.id, item.name)}
              last={index === filtered.length - 1}
            />
          )}
        />
      </Sheet>

      <TagPromptSheet
        prompt={tagPrompt}
        tripTags={tripTags}
        onCancel={async () => {
          if (!tagPrompt) return;
          // User skipped tagging — still add the item to the trip.
          await addEntry(tripId, tagPrompt.itemId);
          setTagPrompt(null);
          onAdded();
        }}
        onConfirm={async (slugs) => {
          if (!tagPrompt) return;
          if (slugs.length) await addItemTags(tagPrompt.itemId, slugs);
          await addEntry(tripId, tagPrompt.itemId);
          setTagPrompt(null);
          onAdded();
        }}
      />
    </>
  );
}

function TagPromptSheet({
  prompt,
  tripTags,
  onConfirm,
  onCancel,
}: {
  prompt: { itemId: string; itemName: string } | null;
  tripTags: Tag[];
  onConfirm: (slugs: string[]) => void;
  onCancel: () => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);

  // The sheet stays mounted between openings, so a new item has to clear the
  // previous one's selection. Comparing against the last value during render is
  // React's supported way to reset state from a prop.
  const key = prompt?.itemId ?? "";
  const [lastKey, setLastKey] = useState(key);
  if (key !== lastKey) {
    setLastKey(key);
    setSelected([]);
  }

  const toggle = (slug: string) =>
    setSelected((s) => (s.includes(slug) ? s.filter((x) => x !== slug) : [...s, slug]));

  return (
    <Sheet
      visible={!!prompt}
      title="Tag this item?"
      onClose={onCancel}
      confirmLabel={selected.length ? `Add (${selected.length})` : "Add"}
      onConfirm={() => onConfirm(selected)}>
      <View style={{ paddingHorizontal: ROW_INSET, gap: SPACING.md, paddingBottom: SPACING.md }}>
        <Text variant="subtitle" faint>
          &ldquo;{prompt?.itemName}&rdquo; carries none of this trip&rsquo;s tags. Add some so it
          groups with the rest and gets suggested next time.
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs }}>
          {tripTags.map((t) => (
            <TagChip
              key={t.slug}
              tag={t}
              selected={selected.includes(t.slug)}
              onPress={() => toggle(t.slug)}
            />
          ))}
        </View>
      </View>
    </Sheet>
  );
}
