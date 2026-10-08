import { useCallback, useEffect, useMemo, useState } from "react";
import { View, Pressable, Modal, TextInput, FlatList, Alert, Platform, ScrollView } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter, Stack } from "expo-router";
import * as Haptics from "expo-haptics";
import { Observe } from "expo-observe";
import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { Button, IconButton } from "@/components/ui/button";
import { TagChip } from "@/components/tag-chip";
import { TagPicker } from "@/components/tag-picker";
import { EmptyState } from "@/components/ui/empty-state";
import { Segmented } from "@/components/ui/segmented";
import { DatePicker } from "@/components/ui/date-picker";
import { KeyboardAvoider } from "@/components/ui/keyboard-avoider";
import { useTheme } from "@/components/theme-provider";
import {
  addEntry, addItemTags, deleteTrip, getTrip, getTripTags, itemTripTagOverlap, listPackingEntries,
  removeEntry, removeTripTag, resetEntryQuantity, setEntryQuantity, setTripCompleted, setTripLocked,
  togglePacked, updateTrip,
} from "@/db/queries/trips";
import { createItem, getItemTags, listItems, updateItem } from "@/db/queries/items";
import type { PackingRow, Tag, Trip, Item } from "@/db/types";
import { formatDays, formatPerDay, isPerDay, tripDays } from "@/domain/quantity";
import { useMarkInteractive } from "@/hooks/use-mark-interactive";

function toDate(n: number | null | undefined) {
  return n ? new Date(n) : null;
}

function fmtDate(n: number | null) {
  if (!n) return "";
  return new Date(n).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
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
  if (row.quantity_locked) return `${rate} \u00b7 set by hand`;
  const span = formatDays(days);
  return span ? `${rate} \u00d7 ${span}` : `${rate} \u00b7 add trip dates to scale`;
}

export default function TripDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors, spacing, radius } = useTheme();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [tags, setTags] = useState<Tag[]>([]);
  const [entries, setEntries] = useState<PackingRow[]>([]);
  const [filter, setFilter] = useState<"all" | "unpacked">("all");
  const [showAdd, setShowAdd] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [pruneTarget, setPruneTarget] = useState<PackingRow | null>(null);
  const [editTagsFor, setEditTagsFor] = useState<{ id: string; name: string } | null>(null);
  const [showDates, setShowDates] = useState(false);

  const reload = useCallback(async () => {
    if (!id) return;
    const [t, tg, e] = await Promise.all([getTrip(id), getTripTags(id), listPackingEntries(id)]);
    setTrip(t);
    setTags(tg);
    setEntries(e);
  }, [id]);

  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  const completed = !!trip?.completed_at;
  const locked = !!trip?.locked_at;
  const days = tripDays(trip?.start_date ?? null, trip?.end_date ?? null);
  const hasPerDayItems = entries.some(isPerDay);
  const filtered = filter === "unpacked" ? entries.filter((e) => !e.packed) : entries;

  const grouped = useMemo(() => {
    const map = new Map<string, PackingRow[]>();
    for (const e of filtered) {
      const key = e.source_tag ?? "__other__";
      const arr = map.get(key) ?? [];
      arr.push(e);
      map.set(key, arr);
    }
    const order = tags.map((t) => t.slug);
    const orderedKeys = [...order.filter((k) => map.has(k)), ...(map.has("__other__") ? ["__other__"] : [])];
    return orderedKeys.map((k) => ({ key: k, tag: tags.find((t) => t.slug === k) ?? null, items: map.get(k)! }));
  }, [filtered, tags]);

  const tripTagSlugs = useMemo(() => new Set(tags.map((t) => t.slug)), [tags]);

  useMarkInteractive(!!trip);

  if (!trip) return <Screen><Text muted>Loading…</Text></Screen>;

  const onComplete = async () => {
    await setTripCompleted(trip.id, true);
    Observe.logEvent("trip.completed", {
      attributes: { itemCount: entries.length, packedCount: entries.filter((e) => e.packed).length },
    });
    await reload();
    setMenuOpen(false);
  };

  const onReopen = async () => {
    await setTripCompleted(trip.id, false);
    await reload();
  };

  const onLock = async () => {
    await setTripLocked(trip.id, true);
    Observe.logEvent("trip.locked", { attributes: { itemCount: entries.length } });
    await reload();
  };

  const onUnlock = async () => {
    setMenuOpen(false);
    const go = async () => { await setTripLocked(trip.id, false); reload(); };
    if (Platform.OS === "web") { if (confirm("Return to review? You can prune the list again.")) go(); }
    else Alert.alert("Return to review?", "You can prune the list again before locking back in.", [
      { text: "Cancel", style: "cancel" },
      { text: "Review", onPress: go },
    ]);
  };

  const onDelete = () => {
    setMenuOpen(false);
    const go = async () => { await deleteTrip(trip.id); router.back(); };
    if (Platform.OS === "web") { if (confirm("Delete this trip?")) go(); }
    else Alert.alert("Delete trip?", "This cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: go },
    ]);
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: trip.name,
          headerRight: () => (
            <Pressable onPress={() => setMenuOpen(true)} style={{ paddingHorizontal: 12 }}>
              <Text variant="label" color={colors.accent}>⋯</Text>
            </Pressable>
          ),
        }}
      />
      <Screen>
        <View style={{ gap: spacing.lg }}>
          <View style={{ gap: spacing.sm }}>
            <Pressable
              onPress={completed ? undefined : () => setShowDates(true)}
              accessibilityRole="button"
              accessibilityLabel="Edit trip dates"
            >
              {trip.start_date || trip.end_date ? (
                <Text variant="caption" muted>
                  {fmtDate(trip.start_date)}{trip.start_date && trip.end_date ? " – " : ""}{fmtDate(trip.end_date)}
                  {days != null ? ` · ${formatDays(days)}` : ""}
                </Text>
              ) : (
                !completed && <Text variant="caption" color={colors.accent}>+ Add dates</Text>
              )}
            </Pressable>
            {days == null && hasPerDayItems && !completed && (
              <Text variant="caption" color={colors.accent}>
                This trip has per-day items. Add a start and end date to scale them.
              </Text>
            )}
            {tags.length > 0 && (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
                {tags.map((t) => (
                  <TagChip
                    key={t.slug}
                    tag={t}
                    onLongPress={completed || locked ? undefined : () => {
                      const ask = async () => { await removeTripTag(trip.id, t.slug); reload(); };
                      if (Platform.OS === "web") { if (confirm(`Remove tag #${t.display_name}?`)) ask(); }
                      else Alert.alert("Remove tag?", `Remove #${t.display_name} from this trip?`, [
                        { text: "Cancel", style: "cancel" },
                        { text: "Remove", style: "destructive", onPress: ask },
                      ]);
                    }}
                  />
                ))}
              </View>
            )}
          </View>

          {completed ? (
            <View style={{ gap: spacing.md }}>
              <Text variant="heading">Completed Trip</Text>
              <Text muted>
                {entries.filter((e) => e.packed).length} of {entries.length} items packed.
              </Text>
              <View style={{ gap: spacing.xs }}>
                {entries.filter((e) => e.packed).map((e) => (
                  <Text key={e.item_id}>• {e.name}{e.quantity > 1 ? ` × ${e.quantity}` : ""}</Text>
                ))}
              </View>
              <Button title="Reopen trip" variant="secondary" onPress={onReopen} />
            </View>
          ) : !locked ? (
            <ReviewMode
              entries={entries}
              days={days}
              grouped={grouped}
              onRemove={(row) => setPruneTarget(row)}
              onLock={onLock}
              onAdd={() => setShowAdd(true)}
            />
          ) : (
            <>
              <Segmented
                value={filter}
                onChange={setFilter}
                options={[{ label: "All", value: "all" }, { label: "Unpacked", value: "unpacked" }]}
              />

              {entries.length === 0 ? (
                <EmptyState title="Nothing here yet" body="Add items from the catalogue below." actionLabel="+ Add item" onAction={() => setShowAdd(true)} />
              ) : (
                <View style={{ gap: spacing.lg }}>
                  {grouped.map((g) => (
                    <View key={g.key} style={{ gap: spacing.sm }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                        {g.tag ? <TagChip tag={g.tag} small /> : <Text variant="label" muted>Other</Text>}
                      </View>
                      <View style={{ gap: spacing.xs }}>
                        {g.items.map((row) => (
                          <PackingRowItem
                            key={row.item_id}
                            row={row}
                            days={days}
                            onToggle={async () => { tactile(); await togglePacked(trip.id, row.item_id); reload(); }}
                            onQty={async (q) => { await setEntryQuantity(trip.id, row.item_id, q); reload(); }}
                            onResetQty={async () => { await resetEntryQuantity(trip.id, row.item_id); reload(); }}
                            onRemove={async () => { await removeEntry(trip.id, row.item_id); reload(); }}
                          />
                        ))}
                      </View>
                    </View>
                  ))}
                </View>
              )}

              <Button title="+ Add item" variant="secondary" onPress={() => setShowAdd(true)} />
            </>
          )}
        </View>
      </Screen>

      <AddItemSheet
        visible={showAdd}
        onClose={() => setShowAdd(false)}
        tripId={trip.id}
        tripTags={tags}
        tripTagSlugs={tripTagSlugs}
        excludeIds={new Set(entries.map((e) => e.item_id))}
        onAdded={reload}
      />

      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "center", padding: 24 }} onPress={() => setMenuOpen(false)}>
          <Pressable onPress={() => {}} style={{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm }}>
            {!completed && (
              <Button title="Edit dates" variant="secondary" onPress={() => { setMenuOpen(false); setShowDates(true); }} />
            )}
            {!completed && locked && <Button title="Complete trip" onPress={onComplete} />}
            {!completed && locked && <Button title="Return to review" variant="secondary" onPress={onUnlock} />}
            <Button title="Delete trip" variant="danger" onPress={onDelete} />
            <Button title="Cancel" variant="ghost" onPress={() => setMenuOpen(false)} />
          </Pressable>
        </Pressable>
      </Modal>

      <PruneConfirmModal
        target={pruneTarget}
        onCancel={() => setPruneTarget(null)}
        onRemove={async () => {
          if (!pruneTarget) return;
          await removeEntry(trip.id, pruneTarget.item_id);
          setPruneTarget(null);
          reload();
        }}
        onRemoveAndEdit={async () => {
          if (!pruneTarget) return;
          const t = pruneTarget;
          await removeEntry(trip.id, t.item_id);
          setPruneTarget(null);
          setEditTagsFor({ id: t.item_id, name: t.name });
          reload();
        }}
      />

      <EditItemTagsModal
        target={editTagsFor}
        onClose={() => setEditTagsFor(null)}
      />

      <EditDatesModal
        trip={showDates ? trip : null}
        onClose={() => setShowDates(false)}
        onSaved={() => { setShowDates(false); reload(); }}
      />
    </>
  );
}

/**
 * Sets the trip's date range. Saving reruns per-day scaling for every quantity
 * the user has not pinned by hand — see resetEntryQuantity for un-pinning one.
 */
function EditDatesModal({
  trip,
  onClose,
  onSaved,
}: {
  trip: Trip | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { colors, spacing, radius } = useTheme();
  const [start, setStart] = useState<Date | null>(toDate(trip?.start_date));
  const [end, setEnd] = useState<Date | null>(toDate(trip?.end_date));
  const [saving, setSaving] = useState(false);

  // The modal outlives the trip it was opened for, so the fields have to follow
  // whichever trip is current. Comparing against the last value during render is
  // React's supported way to reset state from a prop — an effect would render
  // one frame of the previous trip's dates first.
  const dateSignature = `${trip?.id}:${trip?.start_date}:${trip?.end_date}`;
  const [lastSignature, setLastSignature] = useState(dateSignature);
  if (dateSignature !== lastSignature) {
    setLastSignature(dateSignature);
    setStart(toDate(trip?.start_date));
    setEnd(toDate(trip?.end_date));
  }

  const inverted = !!start && !!end && end.getTime() < start.getTime();
  const days = inverted ? null : tripDays(start?.getTime() ?? null, end?.getTime() ?? null);

  const save = async () => {
    if (!trip || inverted) return;
    setSaving(true);
    try {
      await updateTrip(trip.id, {
        start_date: start?.getTime() ?? null,
        end_date: end?.getTime() ?? null,
      });
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={!!trip} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "center", padding: spacing.lg }}>
        <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md }}>
          <Text variant="heading">Trip dates</Text>
          <View style={{ flexDirection: "row", gap: spacing.md }}>
            <View style={{ flex: 1 }}>
              <DatePicker label="Start" value={start} onChange={setStart} placeholder="Select start" />
            </View>
            <View style={{ flex: 1 }}>
              <DatePicker
                label="End"
                value={end}
                onChange={setEnd}
                placeholder="Select end"
                error={inverted ? "Before start" : undefined}
              />
            </View>
          </View>
          <Text variant="caption" muted>
            {inverted
              ? "The end date is before the start date."
              : days != null
                ? `${formatDays(days)}. Per-day items rescale to match; quantities you set by hand stay as they are.`
                : "Set both dates to scale per-day items to the trip's length."}
          </Text>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button title="Cancel" variant="ghost" onPress={onClose} />
            </View>
            <View style={{ flex: 1 }}>
              <Button title={saving ? "Saving…" : "Save"} onPress={save} disabled={saving || inverted} />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function PruneConfirmModal({
  target,
  onCancel,
  onRemove,
  onRemoveAndEdit,
}: {
  target: PackingRow | null;
  onCancel: () => void;
  onRemove: () => void;
  onRemoveAndEdit: () => void;
}) {
  const { colors, spacing, radius } = useTheme();
  return (
    <Modal visible={!!target} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "center", padding: 24 }} onPress={onCancel}>
        <Pressable onPress={() => {}} style={{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm }}>
          <Text variant="heading">Remove &ldquo;{target?.name}&rdquo;?</Text>
          <Text muted>
            You can just remove it from this trip, or also edit its tags so it isn&rsquo;t suggested for future trips.
          </Text>
          <Button title="Remove" variant="danger" onPress={onRemove} />
          <Button title="Remove & edit tags" onPress={onRemoveAndEdit} />
          <Button title="Cancel" variant="ghost" onPress={onCancel} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function EditItemTagsModal({
  target,
  onClose,
}: {
  target: { id: string; name: string } | null;
  onClose: () => void;
}) {
  const { colors, spacing } = useTheme();
  const [slugs, setSlugs] = useState<string[]>([]);
  const [original, setOriginal] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const targetId = target?.id;

  // The modal stays mounted between openings, so a new target has to clear the
  // previous item's tags before the fresh query lands.
  const [lastTargetId, setLastTargetId] = useState(targetId);
  if (targetId !== lastTargetId) {
    setLastTargetId(targetId);
    setSlugs([]);
    setOriginal([]);
    setLoading(true);
  }

  useEffect(() => {
    if (!targetId) return;
    let current = true;
    getItemTags(targetId).then((tags) => {
      if (!current) return;
      const s = tags.map((t) => t.slug);
      setSlugs(s);
      setOriginal(s);
      setLoading(false);
    });
    // Closing the modal unmounts this, so a late reply from the previous item
    // cannot land on the next one.
    return () => { current = false; };
  }, [targetId]);

  const save = async () => {
    if (!target) return;
    await updateItem(target.id, { tag_slugs: slugs });
    onClose();
  };

  const removed = original.filter((s) => !slugs.includes(s));

  return (
    <Modal visible={!!target} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoider style={{ backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" }}>
        <View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: spacing.lg, gap: spacing.md, maxHeight: "85%" }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text variant="heading">Edit tags</Text>
            <IconButton label="Close" onPress={onClose} />
          </View>
          <Text muted>
            Tap a tag on &ldquo;{target?.name}&rdquo; to remove it. Removed tags won&rsquo;t pull this item into future trips.
          </Text>
          {loading ? (
            <Text muted>Loading…</Text>
          ) : (
            <ScrollView style={{ maxHeight: 360 }}>
              <TagPicker selected={slugs} onChange={setSlugs} />
            </ScrollView>
          )}
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button title="Cancel" variant="ghost" onPress={onClose} />
            </View>
            <View style={{ flex: 1 }}>
              <Button title={removed.length ? `Save (-${removed.length})` : "Save"} onPress={save} />
            </View>
          </View>
        </View>
      </KeyboardAvoider>
    </Modal>
  );
}

function ReviewMode({
  entries,
  days,
  grouped,
  onRemove,
  onLock,
  onAdd,
}: {
  entries: PackingRow[];
  days: number | null;
  grouped: { key: string; tag: Tag | null; items: PackingRow[] }[];
  onRemove: (row: PackingRow) => void;
  onLock: () => void;
  onAdd: () => void;
}) {
  const { colors, spacing, radius } = useTheme();
  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{
        padding: spacing.md, backgroundColor: colors.surfaceAlt, borderRadius: radius.md,
        borderWidth: 1, borderColor: colors.border, gap: spacing.xs,
      }}>
        <Text variant="label">Review your list</Text>
        <Text variant="caption" muted>
          Remove anything you won&rsquo;t pack. Once you lock the list in, you can check items off as you pack.
        </Text>
      </View>

      {entries.length === 0 ? (
        <EmptyState title="No suggestions" body="Add items to your trip to get started." actionLabel="+ Add item" onAction={onAdd} />
      ) : (
        <View style={{ gap: spacing.lg }}>
          {grouped.map((g) => (
            <View key={g.key} style={{ gap: spacing.sm }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                {g.tag ? <TagChip tag={g.tag} small /> : <Text variant="label" muted>Other</Text>}
                <Text variant="caption" muted>{g.items.length}</Text>
              </View>
              <View style={{ gap: spacing.xs }}>
                {g.items.map((row) => (
                  <ReviewRowItem key={row.item_id} row={row} days={days} onRemove={() => onRemove(row)} />
                ))}
              </View>
            </View>
          ))}
        </View>
      )}

      <Button title="+ Add item" variant="secondary" onPress={onAdd} />
      <Button title={`Lock in list (${entries.length})`} onPress={onLock} disabled={entries.length === 0} />
    </View>
  );
}

function ReviewRowItem({ row, days, onRemove }: { row: PackingRow; days: number | null; onRemove: () => void }) {
  const { colors, radius, spacing } = useTheme();
  const caption = qtyCaption(row, days);
  return (
    <View style={{
      flexDirection: "row", alignItems: "center", gap: spacing.md,
      padding: spacing.md, backgroundColor: colors.surface, borderRadius: radius.md,
      borderWidth: 1, borderColor: colors.border,
    }}>
      <View style={{ flex: 1 }}>
        <Text>{row.name}{row.quantity > 1 ? ` × ${row.quantity}` : ""}</Text>
        {caption ? <Text variant="caption" muted>{caption}</Text> : null}
        {row.notes ? <Text variant="caption" muted numberOfLines={1}>{row.notes}</Text> : null}
      </View>
      <Pressable
        onPress={onRemove}
        hitSlop={8}
        style={({ pressed }: any) => ({
          paddingHorizontal: spacing.md, paddingVertical: 6,
          borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <Text variant="caption" muted>Remove</Text>
      </Pressable>
    </View>
  );
}

function PackingRowItem({ row, days, onToggle, onQty, onResetQty, onRemove }: {
  row: PackingRow; days: number | null;
  onToggle: () => void; onQty: (q: number) => void; onResetQty: () => void; onRemove: () => void;
}) {
  const { colors, radius, spacing } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const caption = qtyCaption(row, days);
  return (
    <>
      <Pressable
        onLongPress={() => setMenuOpen(true)}
        style={({ hovered }: any) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.md,
          padding: spacing.md,
          backgroundColor: hovered ? colors.surfaceAlt : colors.surface,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: colors.border,
        })}
      >
        <Pressable
          onPress={onToggle}
          hitSlop={10}
          style={{
            width: 28, height: 28, borderRadius: 14,
            borderWidth: 2, borderColor: row.packed ? colors.accent : colors.border,
            backgroundColor: row.packed ? colors.accent : "transparent",
            alignItems: "center", justifyContent: "center",
          }}
        >
          {row.packed ? <Text color={colors.accentText} style={{ fontSize: 14, fontWeight: "700" }}>✓</Text> : null}
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={{ textDecorationLine: row.packed ? "line-through" : "none" }} muted={!!row.packed}>{row.name}</Text>
          {caption ? <Text variant="caption" muted>{caption}</Text> : null}
          {row.notes ? <Text variant="caption" muted numberOfLines={1}>{row.notes}</Text> : null}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Pressable hitSlop={8} onPress={() => onQty(Math.max(1, row.quantity - 1))} style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center", borderRadius: 16, backgroundColor: colors.surfaceAlt }}>
            <Text>−</Text>
          </Pressable>
          <Text variant="label" style={{ minWidth: 24, textAlign: "center" }}>{row.quantity}</Text>
          <Pressable hitSlop={8} onPress={() => onQty(row.quantity + 1)} style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center", borderRadius: 16, backgroundColor: colors.surfaceAlt }}>
            <Text>+</Text>
          </Pressable>
        </View>
      </Pressable>
      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "center", padding: 24 }} onPress={() => setMenuOpen(false)}>
          <Pressable onPress={() => {}} style={{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm }}>
            <Text variant="heading">{row.name}</Text>
            {row.quantity_locked ? (
              <Button
                title={isPerDay(row) ? "Use per-day amount" : "Reset to default quantity"}
                variant="secondary"
                onPress={() => { onResetQty(); setMenuOpen(false); }}
              />
            ) : null}
            <Button title="Remove from trip" variant="danger" onPress={() => { onRemove(); setMenuOpen(false); }} />
            <Button title="Cancel" variant="ghost" onPress={() => setMenuOpen(false)} />
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

function AddItemSheet({ visible, onClose, tripId, tripTags, tripTagSlugs, excludeIds, onAdded }: {
  visible: boolean; onClose: () => void; tripId: string;
  tripTags: Tag[]; tripTagSlugs: Set<string>;
  excludeIds: Set<string>; onAdded: () => void;
}) {
  const { colors, radius, spacing } = useTheme();
  const [items, setItems] = useState<Item[]>([]);
  const [q, setQ] = useState("");
  const [newName, setNewName] = useState("");
  const [tagPrompt, setTagPrompt] = useState<{ itemId: string; itemName: string } | null>(null);

  const load = useCallback(() => { listItems().then(setItems); }, []);
  useFocusEffect(useCallback(() => { if (visible) load(); }, [visible, load]));

  const filtered = items
    .filter((i) => !excludeIds.has(i.id))
    .filter((i) => !q.trim() || i.name.toLowerCase().includes(q.toLowerCase()))
    .slice(0, 50);

  // Add an item to the trip. If it shares no tags with the trip, ask the user to tag it.
  // The quantity is not passed along: addEntry derives it from the item's per-day
  // rate and this trip's length.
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

  const addExisting = (item: Item) => addWithTagCheck(item.id, item.name);

  const createAndAdd = async () => {
    if (!newName.trim()) return;
    const it = await createItem({ name: newName.trim() });
    setNewName("");
    load();
    await addWithTagCheck(it.id, it.name);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoider style={{ backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" }}>
        <View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: spacing.lg, gap: spacing.md, maxHeight: "85%" }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text variant="heading">Add item</Text>
            <IconButton label="Close" onPress={onClose} />
          </View>
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Search catalogue…"
            placeholderTextColor={colors.textMuted}
            style={{
              backgroundColor: colors.surface, color: colors.text,
              borderRadius: radius.md, borderWidth: 1, borderColor: colors.border,
              paddingHorizontal: spacing.md, paddingVertical: spacing.md, fontSize: 16, minHeight: 44,
            }}
          />
          <FlatList
            data={filtered}
            keyExtractor={(i) => i.id}
            keyboardShouldPersistTaps="handled"
            style={{ maxHeight: 320 }}
            ListEmptyComponent={<Text muted style={{ padding: spacing.md }}>No matches.</Text>}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => addExisting(item)}
                style={({ hovered }: any) => ({
                  padding: spacing.md, borderRadius: radius.md,
                  backgroundColor: hovered ? colors.surfaceAlt : "transparent",
                  flexDirection: "row", justifyContent: "space-between",
                })}
              >
                <View style={{ flex: 1 }}>
                  <Text>{item.name}</Text>
                  {isPerDay(item) ? <Text variant="caption" muted>{formatPerDay(item.per_day!)}</Text> : null}
                </View>
                <Text color={colors.accent}>+ Add</Text>
              </Pressable>
            )}
          />
          <View style={{ gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md }}>
            <Text variant="label" muted>Or create new item</Text>
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              <TextInput
                value={newName}
                onChangeText={setNewName}
                placeholder="Item name"
                placeholderTextColor={colors.textMuted}
                style={{
                  flex: 1, backgroundColor: colors.surface, color: colors.text,
                  borderRadius: radius.md, borderWidth: 1, borderColor: colors.border,
                  paddingHorizontal: spacing.md, paddingVertical: spacing.md, fontSize: 16, minHeight: 44,
                }}
              />
              <Button title="Add" onPress={createAndAdd} disabled={!newName.trim()} />
            </View>
          </View>
        </View>
      </KeyboardAvoider>

      <TagPromptModal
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
    </Modal>
  );
}

function TagPromptModal({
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
  const { colors, spacing, radius } = useTheme();
  const [selected, setSelected] = useState<string[]>([]);

  const visible = !!prompt;
  const key = prompt?.itemId ?? "";
  const [lastKey, setLastKey] = useState(key);
  if (key !== lastKey) {
    setLastKey(key);
    setSelected([]);
  }

  const toggle = (slug: string) => {
    setSelected((s) => s.includes(slug) ? s.filter((x) => x !== slug) : [...s, slug]);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: spacing.lg }}>
        <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md, maxHeight: "85%" }}>
          <Text variant="heading">Tag this item?</Text>
          <Text muted>
            &ldquo;{prompt?.itemName}&rdquo; doesn&rsquo;t match any of this trip&rsquo;s tags. Add tags from the trip so it&rsquo;s grouped correctly.
          </Text>
          <ScrollView style={{ maxHeight: 240 }} contentContainerStyle={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
            {tripTags.map((t) => (
              <TagChip
                key={t.slug}
                tag={t}
                selected={selected.includes(t.slug)}
                onPress={() => toggle(t.slug)}
              />
            ))}
          </ScrollView>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button title="Skip" variant="ghost" onPress={onCancel} />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                title={selected.length ? `Tag & add (${selected.length})` : "Add"}
                onPress={() => onConfirm(selected)}
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}
