import * as SQLite from "expo-sqlite";
import { SCHEMA_V1 } from "./schema";
import { seedDefaults } from "./seeds";

/** Bump whenever a migration step is added below. */
export const SCHEMA_VERSION = 4;

let _db: SQLite.SQLiteDatabase | null = null;
let _initPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (_db) return _db;
  if (_initPromise) return _initPromise;
  _initPromise = (async () => {
    const db = await SQLite.openDatabaseAsync("packlist.db");
    await db.execAsync("PRAGMA foreign_keys = ON;");
    await migrate(db);
    _db = db;
    return db;
  })();
  return _initPromise;
}

async function hasColumn(db: SQLite.SQLiteDatabase, table: string, column: string): Promise<boolean> {
  const cols = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
  return cols.some((c) => c.name === column);
}

async function migrate(db: SQLite.SQLiteDatabase) {
  const row = await db.getFirstAsync<{ user_version: number }>("PRAGMA user_version");
  const v = row?.user_version ?? 0;

  if (v < 1) {
    // Fresh install: SCHEMA_V1 already carries every later column.
    await db.execAsync(SCHEMA_V1);
    await seedDefaults(db);
    await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION};`);
    return;
  }

  if (v < 2) {
    if (!(await hasColumn(db, "trips", "locked_at"))) {
      await db.execAsync("ALTER TABLE trips ADD COLUMN locked_at INTEGER;");
    }
    // Existing trips are treated as already locked so users aren't bounced into review.
    await db.runAsync("UPDATE trips SET locked_at = COALESCE(completed_at, created_at) WHERE locked_at IS NULL");
    await db.execAsync("PRAGMA user_version = 2;");
  }

  if (v < 3) {
    // Per-day quantity scaling.
    if (!(await hasColumn(db, "items", "per_day"))) {
      await db.execAsync("ALTER TABLE items ADD COLUMN per_day REAL;");
    }
    if (!(await hasColumn(db, "packing_entries", "quantity_locked"))) {
      await db.execAsync("ALTER TABLE packing_entries ADD COLUMN quantity_locked INTEGER NOT NULL DEFAULT 0;");
      // A quantity that still matches its item's default was never touched, so
      // leave it free to rescale. Anything that differs was chosen by the user
      // and must survive the first rescale.
      await db.execAsync(`
        UPDATE packing_entries SET quantity_locked = 1
        WHERE quantity <> (SELECT default_quantity FROM items WHERE items.id = packing_entries.item_id);
      `);
    }
    await db.execAsync("PRAGMA user_version = 3;");
  }

  if (v < 4) {
    // Item photos.
    if (!(await hasColumn(db, "items", "photo_uri"))) {
      await db.execAsync("ALTER TABLE items ADD COLUMN photo_uri TEXT;");
    }
    await db.execAsync("PRAGMA user_version = 4;");
  }
}
