import * as Crypto from "expo-crypto";
import { getDb } from "../index";
import type { Trip, TripWithTags, Tag, PackingRow } from "../types";
import { expandTags, touchTagsLastUsed } from "./tags";
import { rescaleTripEntries, resolveEntryQuantity } from "./quantities";
import { scaledQuantity, tripDays } from "@/domain/quantity";

export async function listTrips(): Promise<TripWithTags[]> {
  const db = await getDb();
  const trips = await db.getAllAsync<Trip>(
    "SELECT * FROM trips ORDER BY created_at DESC"
  );
  if (!trips.length) return [];
  const ids = trips.map((t) => t.id);
  const placeholders = ids.map(() => "?").join(",");
  const tagRows = await db.getAllAsync<Tag & { trip_id: string }>(
    `SELECT t.*, tt.trip_id FROM trip_tags tt
     JOIN tags t ON t.slug = tt.tag_slug
     WHERE tt.trip_id IN (${placeholders})`,
    ...ids
  );
  const tagMap = new Map<string, Tag[]>();
  for (const r of tagRows) {
    const { trip_id, ...tag } = r as any;
    const list = tagMap.get(trip_id) ?? [];
    list.push(tag);
    tagMap.set(trip_id, list);
  }
  const counts = await db.getAllAsync<{ trip_id: string; packed: number; total: number }>(
    `SELECT trip_id, SUM(packed) as packed, COUNT(*) as total
     FROM packing_entries WHERE trip_id IN (${placeholders}) GROUP BY trip_id`,
    ...ids
  );
  const countMap = new Map<string, { packed: number; total: number }>();
  for (const c of counts) countMap.set(c.trip_id, { packed: c.packed ?? 0, total: c.total ?? 0 });
  return trips.map((t) => ({
    ...t,
    tags: tagMap.get(t.id) ?? [],
    packed: countMap.get(t.id)?.packed ?? 0,
    total: countMap.get(t.id)?.total ?? 0,
  }));
}

export async function getTrip(id: string): Promise<Trip | null> {
  const db = await getDb();
  return (await db.getFirstAsync<Trip>("SELECT * FROM trips WHERE id = ?", id)) ?? null;
}

export async function getTripTags(id: string): Promise<Tag[]> {
  const db = await getDb();
  return db.getAllAsync<Tag>(
    `SELECT t.* FROM tags t JOIN trip_tags tt ON t.slug = tt.tag_slug
     WHERE tt.trip_id = ? ORDER BY tt.rowid`,
    id
  );
}

export async function getTripTagSlugsOrdered(id: string): Promise<string[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ tag_slug: string }>(
    "SELECT tag_slug FROM trip_tags WHERE trip_id = ? ORDER BY rowid", id
  );
  return rows.map((r) => r.tag_slug);
}

export async function createTrip(input: {
  name: string;
  start_date?: number | null;
  end_date?: number | null;
  tag_slugs: string[];
}): Promise<string> {
  const db = await getDb();
  const id = Crypto.randomUUID();
  const now = Date.now();
  await db.runAsync(
    `INSERT INTO trips (id, name, start_date, end_date, completed_at, locked_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, NULL, NULL, ?, ?)`,
    id, input.name, input.start_date ?? null, input.end_date ?? null, now, now
  );

  const expanded = await expandTags(input.tag_slugs);
  // Insert original tags first (to preserve order), then implied ones
  const directSet = new Set(input.tag_slugs);
  const ordered = [...input.tag_slugs, ...expanded.filter((t) => !directSet.has(t))];
  for (const slug of ordered) {
    await db.runAsync(
      "INSERT OR IGNORE INTO trip_tags (trip_id, tag_slug) VALUES (?, ?)", id, slug
    );
  }
  await touchTagsLastUsed(ordered);

  // Seed packing entries: all non-archived items with any matching tag.
  // Per-day items are scaled to the trip's length here rather than at read time,
  // so the stored quantity is the one the user reviews and packs against.
  if (ordered.length) {
    const days = tripDays(input.start_date ?? null, input.end_date ?? null);
    const placeholders = ordered.map(() => "?").join(",");
    const matchedItems = await db.getAllAsync<{ id: string; default_quantity: number; per_day: number | null }>(
      `SELECT DISTINCT i.id, i.default_quantity, i.per_day FROM items i
       JOIN item_tags it ON it.item_id = i.id
       WHERE i.archived = 0 AND it.tag_slug IN (${placeholders})`,
      ...ordered
    );
    for (const m of matchedItems) {
      await db.runAsync(
        `INSERT OR IGNORE INTO packing_entries (trip_id, item_id, quantity, quantity_locked, packed, added_at)
         VALUES (?, ?, ?, 0, 0, ?)`,
        id, m.id, scaledQuantity(m, days), now
      );
    }
  }

  return id;
}

export async function removeTripTag(tripId: string, slug: string): Promise<void> {
  const db = await getDb();
  await db.runAsync("DELETE FROM trip_tags WHERE trip_id = ? AND tag_slug = ?", tripId, slug);
}

export async function setTripCompleted(tripId: string, completed: boolean): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    "UPDATE trips SET completed_at = ?, updated_at = ? WHERE id = ?",
    completed ? Date.now() : null, Date.now(), tripId
  );
}

export async function setTripLocked(tripId: string, locked: boolean): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    "UPDATE trips SET locked_at = ?, updated_at = ? WHERE id = ?",
    locked ? Date.now() : null, Date.now(), tripId
  );
}

export async function addItemTags(itemId: string, slugs: string[]): Promise<void> {
  if (!slugs.length) return;
  const db = await getDb();
  const now = Date.now();
  for (const slug of slugs) {
    await db.runAsync("INSERT OR IGNORE INTO item_tags (item_id, tag_slug) VALUES (?, ?)", itemId, slug);
  }
  await db.runAsync("UPDATE items SET updated_at = ? WHERE id = ?", now, itemId);
}

/** Returns the slugs (from the trip's tag set) that the given item is already tagged with. */
export async function itemTripTagOverlap(itemId: string, tripId: string): Promise<string[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ tag_slug: string }>(
    `SELECT it.tag_slug FROM item_tags it
     JOIN trip_tags tt ON tt.tag_slug = it.tag_slug AND tt.trip_id = ?
     WHERE it.item_id = ?`,
    tripId, itemId
  );
  return rows.map((r) => r.tag_slug);
}

export async function deleteTrip(tripId: string): Promise<void> {
  const db = await getDb();
  await db.runAsync("DELETE FROM trips WHERE id = ?", tripId);
}

export async function updateTrip(tripId: string, patch: { name?: string; start_date?: number | null; end_date?: number | null }): Promise<void> {
  const db = await getDb();
  const cur = await getTrip(tripId);
  if (!cur) return;
  const nextStart = patch.start_date === undefined ? cur.start_date : patch.start_date;
  const nextEnd = patch.end_date === undefined ? cur.end_date : patch.end_date;
  await db.runAsync(
    "UPDATE trips SET name = ?, start_date = ?, end_date = ?, updated_at = ? WHERE id = ?",
    patch.name ?? cur.name, nextStart, nextEnd, Date.now(), tripId
  );
  // A different number of days means different per-day quantities.
  if (nextStart !== cur.start_date || nextEnd !== cur.end_date) {
    await rescaleTripEntries(tripId);
  }
}

export async function listPackingEntries(tripId: string): Promise<PackingRow[]> {
  const db = await getDb();
  const orderedTagSlugs = await getTripTagSlugsOrdered(tripId);
  const rows = await db.getAllAsync<{
    trip_id: string; item_id: string; quantity: number; quantity_locked: number;
    packed: number; added_at: number;
    name: string; notes: string | null; default_quantity: number; per_day: number | null;
  }>(
    `SELECT pe.*, i.name, i.notes, i.default_quantity, i.per_day
     FROM packing_entries pe JOIN items i ON i.id = pe.item_id
     WHERE pe.trip_id = ? ORDER BY i.name COLLATE NOCASE`,
    tripId
  );

  // For each item, find its tags and pick the source tag = earliest in trip tag order
  const itemIds = rows.map((r) => r.item_id);
  let itemTagMap = new Map<string, string[]>();
  if (itemIds.length) {
    const placeholders = itemIds.map(() => "?").join(",");
    const itRows = await db.getAllAsync<{ item_id: string; tag_slug: string }>(
      `SELECT item_id, tag_slug FROM item_tags WHERE item_id IN (${placeholders})`,
      ...itemIds
    );
    for (const r of itRows) {
      const list = itemTagMap.get(r.item_id) ?? [];
      list.push(r.tag_slug);
      itemTagMap.set(r.item_id, list);
    }
  }
  const tripIdx = new Map<string, number>();
  orderedTagSlugs.forEach((s, i) => tripIdx.set(s, i));

  return rows.map((r) => {
    const tags = itemTagMap.get(r.item_id) ?? [];
    let bestIdx = Infinity;
    let bestTag: string | null = null;
    for (const t of tags) {
      const i = tripIdx.get(t);
      if (i !== undefined && i < bestIdx) {
        bestIdx = i;
        bestTag = t;
      }
    }
    return { ...r, source_tag: bestTag };
  });
}

export async function togglePacked(tripId: string, itemId: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    "UPDATE packing_entries SET packed = 1 - packed WHERE trip_id = ? AND item_id = ?",
    tripId, itemId
  );
}

/** A hand-set quantity is pinned, so later rescaling leaves it alone. */
export async function setEntryQuantity(tripId: string, itemId: string, quantity: number): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    "UPDATE packing_entries SET quantity = ?, quantity_locked = 1 WHERE trip_id = ? AND item_id = ?",
    Math.max(1, Math.floor(quantity)), tripId, itemId
  );
}

/** Unpin a quantity and recompute it from the item's rate and the trip length. */
export async function resetEntryQuantity(tripId: string, itemId: string): Promise<void> {
  const db = await getDb();
  const quantity = await resolveEntryQuantity(tripId, itemId);
  await db.runAsync(
    "UPDATE packing_entries SET quantity = ?, quantity_locked = 0 WHERE trip_id = ? AND item_id = ?",
    quantity, tripId, itemId
  );
}

export async function removeEntry(tripId: string, itemId: string): Promise<void> {
  const db = await getDb();
  await db.runAsync("DELETE FROM packing_entries WHERE trip_id = ? AND item_id = ?", tripId, itemId);
}

/**
 * Add an item to a trip at its trip-length-scaled quantity. The quantity is
 * derived here rather than passed in, so callers cannot drift from the rules in
 * src/domain/quantity.ts.
 */
export async function addEntry(tripId: string, itemId: string): Promise<void> {
  const db = await getDb();
  const quantity = await resolveEntryQuantity(tripId, itemId);
  await db.runAsync(
    `INSERT OR IGNORE INTO packing_entries (trip_id, item_id, quantity, quantity_locked, packed, added_at)
     VALUES (?, ?, ?, 0, 0, ?)`,
    tripId, itemId, quantity, Date.now()
  );
}

export async function getSuggestionPool(tripId: string): Promise<{ item_id: string; name: string; default_quantity: number; per_day: number | null; source_tag: string | null }[]> {
  const db = await getDb();
  const orderedTagSlugs = await getTripTagSlugsOrdered(tripId);
  if (!orderedTagSlugs.length) return [];
  const placeholders = orderedTagSlugs.map(() => "?").join(",");
  const rows = await db.getAllAsync<{ item_id: string; name: string; default_quantity: number; per_day: number | null }>(
    `SELECT DISTINCT i.id as item_id, i.name, i.default_quantity, i.per_day FROM items i
     JOIN item_tags it ON it.item_id = i.id
     WHERE i.archived = 0 AND it.tag_slug IN (${placeholders})
       AND NOT EXISTS (SELECT 1 FROM packing_entries pe WHERE pe.trip_id = ? AND pe.item_id = i.id)
     ORDER BY i.name COLLATE NOCASE`,
    ...orderedTagSlugs, tripId
  );
  if (!rows.length) return [];
  const itemIds = rows.map((r) => r.item_id);
  const ph2 = itemIds.map(() => "?").join(",");
  const itRows = await db.getAllAsync<{ item_id: string; tag_slug: string }>(
    `SELECT item_id, tag_slug FROM item_tags WHERE item_id IN (${ph2})`,
    ...itemIds
  );
  const map = new Map<string, string[]>();
  for (const r of itRows) {
    const list = map.get(r.item_id) ?? [];
    list.push(r.tag_slug);
    map.set(r.item_id, list);
  }
  const tripIdx = new Map<string, number>();
  orderedTagSlugs.forEach((s, i) => tripIdx.set(s, i));
  return rows.map((r) => {
    const tags = map.get(r.item_id) ?? [];
    let bestIdx = Infinity;
    let bestTag: string | null = null;
    for (const t of tags) {
      const i = tripIdx.get(t);
      if (i !== undefined && i < bestIdx) { bestIdx = i; bestTag = t; }
    }
    return { ...r, source_tag: bestTag };
  });
}
