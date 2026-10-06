import { getDb } from "../index";

export const BACKUP_VERSION = 3;

type Row = Record<string, unknown>;

export type BackupFile = {
  /**
   * Left as `packlist-backup` on purpose: it is the compatibility key an
   * import checks, so renaming it would reject every backup already on disk.
   */
  format: "packlist-backup";
  version: number;
  schema_version: number;
  exported_at: number;
  tables: {
    tags: Row[];
    tag_implications: Row[];
    items: Row[];
    item_tags: Row[];
    trips: Row[];
    trip_tags: Row[];
    packing_entries: Row[];
    settings: Row[];
  };
};

const TABLE_ORDER: (keyof BackupFile["tables"])[] = [
  "tags",
  "tag_implications",
  "items",
  "item_tags",
  "trips",
  "trip_tags",
  "packing_entries",
  "settings",
];

/**
 * Fallbacks for NOT NULL columns absent from older backups. Without these a
 * version-1 file would try to insert NULL into packing_entries.quantity_locked
 * and the whole import would roll back.
 */
const COLUMN_DEFAULTS: Record<string, Record<string, unknown>> = {
  packing_entries: { quantity_locked: 1 },
};

const TABLE_COLUMNS: Record<keyof BackupFile["tables"], string[]> = {
  tags: ["slug", "display_name", "description", "emoji", "color", "is_system", "archived", "created_at", "last_used_at"],
  tag_implications: ["source_tag", "implied_tag"],
  items: ["id", "name", "notes", "photo_uri", "default_quantity", "per_day", "archived", "created_at", "updated_at"],
  item_tags: ["item_id", "tag_slug"],
  trips: ["id", "name", "start_date", "end_date", "completed_at", "locked_at", "created_at", "updated_at"],
  trip_tags: ["trip_id", "tag_slug"],
  packing_entries: ["trip_id", "item_id", "quantity", "quantity_locked", "packed", "added_at"],
  settings: ["key", "value"],
};

export async function exportData(): Promise<BackupFile> {
  const db = await getDb();
  const schema_version = (await db.getFirstAsync<{ user_version: number }>("PRAGMA user_version"))?.user_version ?? 0;
  const tables = {} as BackupFile["tables"];
  for (const name of TABLE_ORDER) {
    tables[name] = await db.getAllAsync<Row>(`SELECT * FROM ${name}`);
  }
  return {
    format: "packlist-backup",
    version: BACKUP_VERSION,
    schema_version,
    exported_at: Date.now(),
    tables,
  };
}

export function validateBackup(data: unknown): asserts data is BackupFile {
  if (!data || typeof data !== "object") throw new Error("Invalid backup: not an object");
  const d = data as Record<string, unknown>;
  if (d.format !== "packlist-backup") throw new Error("Invalid backup: wrong format");
  if (typeof d.version !== "number") throw new Error("Invalid backup: missing version");
  if (d.version > BACKUP_VERSION) throw new Error(`Backup version ${d.version} is newer than supported (${BACKUP_VERSION})`);
  if (!d.tables || typeof d.tables !== "object") throw new Error("Invalid backup: missing tables");
  const t = d.tables as Record<string, unknown>;
  for (const name of TABLE_ORDER) {
    if (!Array.isArray(t[name])) throw new Error(`Invalid backup: missing table "${name}"`);
  }
}

export async function importData(data: BackupFile): Promise<{
  tags: number;
  items: number;
  trips: number;
  packing_entries: number;
}> {
  validateBackup(data);
  const db = await getDb();

  await db.execAsync("BEGIN");
  try {
    await db.execAsync("PRAGMA foreign_keys = OFF;");
    for (const name of [...TABLE_ORDER].reverse()) {
      await db.execAsync(`DELETE FROM ${name}`);
    }

    for (const name of TABLE_ORDER) {
      const cols = TABLE_COLUMNS[name];
      const rows = data.tables[name];
      if (!rows.length) continue;
      const placeholders = cols.map(() => "?").join(",");
      const defaults = COLUMN_DEFAULTS[name] ?? {};
      const sql = `INSERT INTO ${name} (${cols.join(",")}) VALUES (${placeholders})`;
      for (const row of rows) {
        const values = cols.map((c) => {
          const v = (row as Row)[c];
          if (v === undefined || v === null) {
            return (c in defaults ? defaults[c] : null) as any;
          }
          return v as any;
        });
        await db.runAsync(sql, ...values);
      }
    }

    await db.execAsync("PRAGMA foreign_keys = ON;");
    await db.execAsync("COMMIT");
  } catch (e) {
    await db.execAsync("ROLLBACK");
    await db.execAsync("PRAGMA foreign_keys = ON;");
    throw e;
  }

  return {
    tags: data.tables.tags.length,
    items: data.tables.items.length,
    trips: data.tables.trips.length,
    packing_entries: data.tables.packing_entries.length,
  };
}

export function backupFileName(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `packlist-backup-${yyyy}-${mm}-${dd}.json`;
}
