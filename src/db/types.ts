export type Tag = {
  slug: string;
  display_name: string;
  description: string | null;
  emoji: string | null;
  color: string;
  is_system: number;
  archived: number;
  created_at: number;
  last_used_at: number | null;
};

export type Item = {
  id: string;
  name: string;
  notes: string | null;
  /** A downscaled JPEG as a `data:` URI, or null when the item has no photo. */
  photo_uri: string | null;
  /** Fixed quantity, and the fallback when per_day cannot be applied. */
  default_quantity: number;
  /** Amount per trip day; null means this item does not scale with trip length. */
  per_day: number | null;
  archived: number;
  created_at: number;
  updated_at: number;
};

export type ItemWithTags = Item & { tags: Tag[] };

export type Trip = {
  id: string;
  name: string;
  start_date: number | null;
  end_date: number | null;
  completed_at: number | null;
  locked_at: number | null;
  created_at: number;
  updated_at: number;
};

export type TripWithTags = Trip & { tags: Tag[]; packed: number; total: number };

export type PackingEntry = {
  trip_id: string;
  item_id: string;
  quantity: number;
  /** 1 once the user edited the quantity by hand, pinning it against rescaling. */
  quantity_locked: number;
  packed: number;
  added_at: number;
};

export type PackingRow = PackingEntry & {
  name: string;
  notes: string | null;
  default_quantity: number;
  per_day: number | null;
  source_tag: string | null;
};
