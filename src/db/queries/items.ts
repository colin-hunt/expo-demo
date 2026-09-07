import * as Crypto from "expo-crypto";
import { getDb } from "../index";
import type { Item, ItemWithTags, Tag } from "../types";
import { rescaleItemEntries } from "./quantities";

export async function listItems(includeArchived = false): Promise<Item[]> {
  const db = await getDb();
  if (includeArchived) {
    return db.getAllAsync<Item>("SELECT * FROM items ORDER BY name COLLATE NOCASE");
  }
  return db.getAllAsync<Item>(
    "SELECT * FROM items WHERE archived = 0 ORDER BY name COLLATE NOCASE"
  );
}

export async function listItemsWithTags(): Promise<ItemWithTags[]> {
  const db = await getDb();
  const items = await listItems();
  if (!items.length) return [];
  const ids = items.map((i) => i.id);
  const placeholders = ids.map(() => "?").join(",");
  const rows = await db.getAllAsync<Tag & { item_id: string }>(
    `SELECT t.*, it.item_id FROM item_tags it
     JOIN tags t ON t.slug = it.tag_slug
     WHERE it.item_id IN (${placeholders})`,
    ...ids
  );
  const map = new Map<string, Tag[]>();
  for (const r of rows) {
    const { item_id, ...tag } = r as any;
    const list = map.get(item_id) ?? [];
    list.push(tag);
    map.set(item_id, list);
  }
  return items.map((i) => ({ ...i, tags: map.get(i.id) ?? [] }));
}

export async function getItem(id: string): Promise<Item | null> {
  const db = await getDb();
  return (await db.getFirstAsync<Item>("SELECT * FROM items WHERE id = ?", id)) ?? null;
}

export async function getItemWithTags(id: string): Promise<ItemWithTags | null> {
  const item = await getItem(id);
  if (!item) return null;
  const tags = await getItemTags(id);
  return { ...item, tags };
}

export async function getItemTags(id: string): Promise<Tag[]> {
  const db = await getDb();
  return db.getAllAsync<Tag>(
    `SELECT t.* FROM tags t JOIN item_tags it ON t.slug = it.tag_slug
     WHERE it.item_id = ? ORDER BY t.display_name`,
    id
  );
}

export async function createItem(input: {
  name: string;
  notes?: string | null;
  /** A downscaled JPEG as a `data:` URI; null or omitted means no photo. */
  photo_uri?: string | null;
  default_quantity?: number;
  /** Amount per trip day; null or omitted means a fixed quantity. */
  per_day?: number | null;
  tag_slugs?: string[];
}): Promise<Item> {
  const db = await getDb();
  const id = Crypto.randomUUID();
  const now = Date.now();
  await db.runAsync(
    `INSERT INTO items (id, name, notes, photo_uri, default_quantity, per_day, archived, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    id, input.name, input.notes ?? null, input.photo_uri ?? null,
    input.default_quantity ?? 1, input.per_day ?? null, now, now
  );
  for (const slug of input.tag_slugs ?? []) {
    await db.runAsync("INSERT OR IGNORE INTO item_tags (item_id, tag_slug) VALUES (?, ?)", id, slug);
  }
  return (await getItem(id))!;
}

export async function updateItem(id: string, patch: {
  name?: string;
  notes?: string | null;
  /** Pass null to clear the photo; omit to leave it unchanged. */
  photo_uri?: string | null;
  default_quantity?: number;
  /** Pass null to clear per-day scaling; omit to leave it unchanged. */
  per_day?: number | null;
  archived?: number;
  tag_slugs?: string[];
}): Promise<void> {
  const db = await getDb();
  const cur = await getItem(id);
  if (!cur) return;
  const now = Date.now();
  const nextPerDay = patch.per_day === undefined ? cur.per_day : patch.per_day;
  const nextQuantity = patch.default_quantity ?? cur.default_quantity;
  await db.runAsync(
    `UPDATE items SET name = ?, notes = ?, photo_uri = ?, default_quantity = ?, per_day = ?, archived = ?, updated_at = ? WHERE id = ?`,
    patch.name ?? cur.name,
    patch.notes === undefined ? cur.notes : patch.notes,
    patch.photo_uri === undefined ? cur.photo_uri : patch.photo_uri,
    nextQuantity,
    nextPerDay,
    patch.archived ?? cur.archived,
    now,
    id
  );
  // A changed rate must reach trips already being planned, or the list the user
  // is looking at silently disagrees with the item they just edited.
  if (nextPerDay !== cur.per_day || nextQuantity !== cur.default_quantity) {
    await rescaleItemEntries(id);
  }
  if (patch.tag_slugs) {
    await db.runAsync("DELETE FROM item_tags WHERE item_id = ?", id);
    for (const slug of patch.tag_slugs) {
      await db.runAsync("INSERT OR IGNORE INTO item_tags (item_id, tag_slug) VALUES (?, ?)", id, slug);
    }
  }
}

export async function itemTripCount(id: string): Promise<number> {
  const db = await getDb();
  const r = await db.getFirstAsync<{ c: number }>(
    "SELECT COUNT(DISTINCT trip_id) as c FROM packing_entries WHERE item_id = ? AND packed = 1",
    id
  );
  return r?.c ?? 0;
}

/**
 * Deletes an item outright.
 *
 * Its tags and its packing entries cascade, so the item also disappears from
 * the packing list of every trip it was ever on, past ones included. Archiving
 * is the non-destructive option.
 */
export async function deleteItem(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync("DELETE FROM items WHERE id = ?", id);
}

/**
 * Deletes several items in one transaction.
 *
 * One statement rather than a loop of `deleteItem`, so a failure part-way
 * through cannot leave the selection half-deleted.
 */
export async function deleteItems(ids: string[]): Promise<void> {
  if (!ids.length) return;
  const db = await getDb();
  const placeholders = ids.map(() => "?").join(",");
  await db.runAsync(`DELETE FROM items WHERE id IN (${placeholders})`, ...ids);
}

/**
 * How many trips a set of items appears on.
 *
 * `DISTINCT trip_id` over the whole set, so the warning counts trips affected
 * rather than the number of rows about to disappear.
 */
export async function itemsTripCount(ids: string[]): Promise<number> {
  if (!ids.length) return 0;
  const db = await getDb();
  const placeholders = ids.map(() => "?").join(",");
  const r = await db.getFirstAsync<{ c: number }>(
    `SELECT COUNT(DISTINCT trip_id) as c FROM packing_entries WHERE item_id IN (${placeholders})`,
    ...ids
  );
  return r?.c ?? 0;
}

/** Archives or unarchives several items at once. */
export async function setItemsArchived(ids: string[], archived: boolean): Promise<void> {
  if (!ids.length) return;
  const db = await getDb();
  const placeholders = ids.map(() => "?").join(",");
  await db.runAsync(
    `UPDATE items SET archived = ?, updated_at = ? WHERE id IN (${placeholders})`,
    archived ? 1 : 0,
    Date.now(),
    ...ids
  );
}
