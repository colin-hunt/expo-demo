export const SCHEMA_V1 = `
CREATE TABLE tags (
  slug TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  description TEXT,
  emoji TEXT,
  color TEXT NOT NULL,
  is_system INTEGER NOT NULL DEFAULT 0,
  archived INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  last_used_at INTEGER
);

CREATE TABLE tag_implications (
  source_tag TEXT NOT NULL REFERENCES tags(slug) ON DELETE CASCADE,
  implied_tag TEXT NOT NULL REFERENCES tags(slug) ON DELETE CASCADE,
  PRIMARY KEY (source_tag, implied_tag)
);

CREATE TABLE items (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  notes TEXT,
  -- A downscaled JPEG held inline as a data: URI, not a path to a file. The
  -- picker hands back a cache URI the system is free to sweep, expo-file-system
  -- has no web build, and a blob: URL dies on reload — so the bytes live in the
  -- row, where they also ride along in the JSON backup for free.
  photo_uri TEXT,
  default_quantity INTEGER NOT NULL DEFAULT 1,
  -- Amount to pack per trip day. NULL means a fixed quantity that does not
  -- scale with trip length; see src/domain/quantity.ts.
  per_day REAL,
  archived INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE item_tags (
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  tag_slug TEXT NOT NULL REFERENCES tags(slug) ON DELETE CASCADE,
  PRIMARY KEY (item_id, tag_slug)
);

CREATE TABLE trips (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  start_date INTEGER,
  end_date INTEGER,
  completed_at INTEGER,
  locked_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE trip_tags (
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  tag_slug TEXT NOT NULL REFERENCES tags(slug) ON DELETE CASCADE,
  PRIMARY KEY (trip_id, tag_slug)
);

CREATE TABLE packing_entries (
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL DEFAULT 1,
  -- Set once the user edits this quantity by hand, which pins it against
  -- later rescaling when the trip dates or the item's per-day rate change.
  quantity_locked INTEGER NOT NULL DEFAULT 0,
  packed INTEGER NOT NULL DEFAULT 0,
  added_at INTEGER NOT NULL,
  PRIMARY KEY (trip_id, item_id)
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX idx_item_tags_tag ON item_tags(tag_slug);
CREATE INDEX idx_trip_tags_tag ON trip_tags(tag_slug);
CREATE INDEX idx_packing_entries_trip ON packing_entries(trip_id);
`;
