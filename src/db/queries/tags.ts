import { getDb } from "../index";
import type { Tag } from "../types";
import { PALETTE_KEYS } from "@/constants/palette";

export async function listTags(includeArchived = false): Promise<Tag[]> {
  const db = await getDb();
  if (includeArchived) {
    return db.getAllAsync<Tag>("SELECT * FROM tags ORDER BY display_name COLLATE NOCASE");
  }
  return db.getAllAsync<Tag>(
    "SELECT * FROM tags WHERE archived = 0 ORDER BY display_name COLLATE NOCASE"
  );
}

export async function getTag(slug: string): Promise<Tag | null> {
  const db = await getDb();
  return (await db.getFirstAsync<Tag>("SELECT * FROM tags WHERE slug = ?", slug)) ?? null;
}

export function makeSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export function titleCase(input: string): string {
  return input
    .trim()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

export async function createTag(input: {
  slug?: string;
  display_name: string;
  description?: string | null;
  emoji?: string | null;
  color?: string | null;
}): Promise<Tag> {
  const db = await getDb();
  const slug = input.slug ?? makeSlug(input.display_name);
  if (!slug) throw new Error("Invalid tag name");
  const existing = await getTag(slug);
  if (existing) return existing;
  const count = (await db.getFirstAsync<{ c: number }>("SELECT COUNT(*) as c FROM tags"))?.c ?? 0;
  const color = input.color ?? PALETTE_KEYS[count % PALETTE_KEYS.length];
  const now = Date.now();
  await db.runAsync(
    `INSERT INTO tags (slug, display_name, description, emoji, color, is_system, archived, created_at, last_used_at)
     VALUES (?, ?, ?, ?, ?, 0, 0, ?, NULL)`,
    slug, input.display_name, input.description ?? null, input.emoji ?? null, color, now
  );
  return (await getTag(slug))!;
}

export async function updateTag(slug: string, patch: Partial<Pick<Tag, "display_name" | "description" | "emoji" | "color" | "archived">>): Promise<void> {
  const db = await getDb();
  const cur = await getTag(slug);
  if (!cur) return;
  await db.runAsync(
    `UPDATE tags SET display_name = ?, description = ?, emoji = ?, color = ?, archived = ? WHERE slug = ?`,
    patch.display_name ?? cur.display_name,
    patch.description ?? cur.description,
    patch.emoji ?? cur.emoji,
    patch.color ?? cur.color,
    patch.archived ?? cur.archived,
    slug
  );
}

export async function getImpliedTags(slug: string): Promise<string[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ implied_tag: string }>(
    "SELECT implied_tag FROM tag_implications WHERE source_tag = ?", slug
  );
  return rows.map((r) => r.implied_tag);
}

export async function setImpliedTags(slug: string, implied: string[]): Promise<void> {
  const db = await getDb();
  await db.runAsync("DELETE FROM tag_implications WHERE source_tag = ?", slug);
  for (const imp of implied) {
    if (imp === slug) continue;
    await db.runAsync(
      "INSERT OR IGNORE INTO tag_implications (source_tag, implied_tag) VALUES (?, ?)",
      slug, imp
    );
  }
}

export async function expandTags(initial: string[]): Promise<string[]> {
  const db = await getDb();
  const visited = new Set<string>();
  const queue = [...initial];
  while (queue.length) {
    const t = queue.shift()!;
    if (visited.has(t)) continue;
    visited.add(t);
    const rows = await db.getAllAsync<{ implied_tag: string }>(
      "SELECT implied_tag FROM tag_implications WHERE source_tag = ?", t
    );
    for (const r of rows) {
      if (!visited.has(r.implied_tag)) queue.push(r.implied_tag);
    }
  }
  return Array.from(visited);
}

export async function tagUsageStats(slug: string): Promise<{ items: number; trips: number }> {
  const db = await getDb();
  const items = (await db.getFirstAsync<{ c: number }>("SELECT COUNT(*) as c FROM item_tags WHERE tag_slug = ?", slug))?.c ?? 0;
  const trips = (await db.getFirstAsync<{ c: number }>("SELECT COUNT(*) as c FROM trip_tags WHERE tag_slug = ?", slug))?.c ?? 0;
  return { items, trips };
}

/**
 * Counts the distinct, non-archived items a trip tagged with only this tag
 * would bring in: items carrying the tag or any tag it implies, through chains.
 */
export async function tagTripItemCount(slug: string): Promise<number> {
  const db = await getDb();
  const slugs = await expandTags([slug]);
  const placeholders = slugs.map(() => "?").join(",");
  return (
    (
      await db.getFirstAsync<{ c: number }>(
        `SELECT COUNT(DISTINCT i.id) as c FROM items i
         JOIN item_tags it ON it.item_id = i.id
         WHERE i.archived = 0 AND it.tag_slug IN (${placeholders})`,
        ...slugs
      )
    )?.c ?? 0
  );
}

export async function touchTagsLastUsed(slugs: string[]): Promise<void> {
  if (!slugs.length) return;
  const db = await getDb();
  const now = Date.now();
  const placeholders = slugs.map(() => "?").join(",");
  await db.runAsync(`UPDATE tags SET last_used_at = ? WHERE slug IN (${placeholders})`, now, ...slugs);
}

/**
 * Deletes a tag outright.
 *
 * Every reference cascades: implications, the tag's place on items and trips,
 * and therefore the grouping of any packing entry that came from it. Archiving
 * is the non-destructive option — an archived tag stops being suggested but
 * stays on everything it is already attached to.
 */
export async function deleteTag(slug: string): Promise<void> {
  const db = await getDb();
  await db.runAsync("DELETE FROM tags WHERE slug = ?", slug);
}

/**
 * Deletes several tags in one transaction.
 *
 * A loop of `deleteTag` would leave the list half-cut if one row failed, and
 * would make the tags screen redraw between each. This is one statement.
 */
export async function deleteTags(slugs: string[]): Promise<void> {
  if (!slugs.length) return;
  const db = await getDb();
  const placeholders = slugs.map(() => "?").join(",");
  await db.runAsync(`DELETE FROM tags WHERE slug IN (${placeholders})`, ...slugs);
}

/**
 * Totals how many items and trips a set of tags is attached to.
 *
 * Counted with `DISTINCT` over the set rather than summed per tag, so an item
 * carrying two of the selected tags is warned about once instead of twice.
 */
export async function tagsUsageStats(slugs: string[]): Promise<{ items: number; trips: number }> {
  if (!slugs.length) return { items: 0, trips: 0 };
  const db = await getDb();
  const placeholders = slugs.map(() => "?").join(",");
  const items =
    (
      await db.getFirstAsync<{ c: number }>(
        `SELECT COUNT(DISTINCT item_id) as c FROM item_tags WHERE tag_slug IN (${placeholders})`,
        ...slugs
      )
    )?.c ?? 0;
  const trips =
    (
      await db.getFirstAsync<{ c: number }>(
        `SELECT COUNT(DISTINCT trip_id) as c FROM trip_tags WHERE tag_slug IN (${placeholders})`,
        ...slugs
      )
    )?.c ?? 0;
  return { items, trips };
}

/** Archives or unarchives several tags at once. */
export async function setTagsArchived(slugs: string[], archived: boolean): Promise<void> {
  if (!slugs.length) return;
  const db = await getDb();
  const placeholders = slugs.map(() => "?").join(",");
  await db.runAsync(
    `UPDATE tags SET archived = ? WHERE slug IN (${placeholders})`,
    archived ? 1 : 0,
    ...slugs
  );
}

export type TagWithUsage = Tag & {
  item_count: number;
  trip_count: number;
  /** Display names of the tags this tag directly implies, alphabetical, joined with ", ". */
  implied_names: string | null;
};

/**
 * Every tag, with how many items and trips carry it and the names of the
 * tags it implies.
 *
 * One query with three correlated subselects rather than a `tagUsageStats` call
 * per row: the tags list draws these counts on every row, and N+1 round trips
 * to SQLite is what would make scrolling it stutter.
 */
export async function listTagsWithUsage(includeArchived = false): Promise<TagWithUsage[]> {
  const db = await getDb();
  return db.getAllAsync<TagWithUsage>(`
    SELECT
      t.*,
      (SELECT COUNT(*) FROM item_tags WHERE tag_slug = t.slug) AS item_count,
      (SELECT COUNT(*) FROM trip_tags WHERE tag_slug = t.slug) AS trip_count,
      (SELECT group_concat(name, ', ') FROM (
        SELECT it.display_name AS name
        FROM tag_implications ti JOIN tags it ON it.slug = ti.implied_tag
        WHERE ti.source_tag = t.slug
        ORDER BY it.display_name COLLATE NOCASE
      )) AS implied_names
    FROM tags t
    ${includeArchived ? "" : "WHERE t.archived = 0"}
    ORDER BY t.display_name COLLATE NOCASE
  `);
}
