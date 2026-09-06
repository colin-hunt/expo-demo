import { getDb } from "../index";
import { scaledQuantity, tripDays } from "@/domain/quantity";

/**
 * Keeps packing quantities in step with per-day rates and trip length.
 *
 * Entries the user has edited by hand carry quantity_locked = 1 and are never
 * touched here. Completed trips are history and are left alone too.
 */

type TripDates = { start_date: number | null; end_date: number | null };

/** The quantity a freshly added entry should start at on this trip. */
export async function resolveEntryQuantity(tripId: string, itemId: string): Promise<number> {
  const db = await getDb();
  const [trip, item] = await Promise.all([
    db.getFirstAsync<TripDates>("SELECT start_date, end_date FROM trips WHERE id = ?", tripId),
    db.getFirstAsync<{ default_quantity: number; per_day: number | null }>(
      "SELECT default_quantity, per_day FROM items WHERE id = ?", itemId
    ),
  ]);
  if (!item) return 1;
  return scaledQuantity(item, tripDays(trip?.start_date ?? null, trip?.end_date ?? null));
}

/** Recompute every unlocked entry on one trip — call after its dates change. */
export async function rescaleTripEntries(tripId: string): Promise<void> {
  const db = await getDb();
  const trip = await db.getFirstAsync<TripDates>(
    "SELECT start_date, end_date FROM trips WHERE id = ?", tripId
  );
  if (!trip) return;
  const days = tripDays(trip.start_date, trip.end_date);
  const rows = await db.getAllAsync<{ item_id: string; default_quantity: number; per_day: number | null }>(
    `SELECT pe.item_id, i.default_quantity, i.per_day
     FROM packing_entries pe JOIN items i ON i.id = pe.item_id
     WHERE pe.trip_id = ? AND pe.quantity_locked = 0`,
    tripId
  );
  for (const r of rows) {
    await db.runAsync(
      "UPDATE packing_entries SET quantity = ? WHERE trip_id = ? AND item_id = ?",
      scaledQuantity(r, days), tripId, r.item_id
    );
  }
}

/**
 * Recompute unlocked entries for one item across every trip still in progress —
 * call after the item's per-day rate or fixed quantity changes.
 */
export async function rescaleItemEntries(itemId: string): Promise<void> {
  const db = await getDb();
  const item = await db.getFirstAsync<{ default_quantity: number; per_day: number | null }>(
    "SELECT default_quantity, per_day FROM items WHERE id = ?", itemId
  );
  if (!item) return;
  const rows = await db.getAllAsync<{ trip_id: string; start_date: number | null; end_date: number | null }>(
    `SELECT pe.trip_id, t.start_date, t.end_date
     FROM packing_entries pe JOIN trips t ON t.id = pe.trip_id
     WHERE pe.item_id = ? AND pe.quantity_locked = 0 AND t.completed_at IS NULL`,
    itemId
  );
  for (const r of rows) {
    await db.runAsync(
      "UPDATE packing_entries SET quantity = ? WHERE trip_id = ? AND item_id = ?",
      scaledQuantity(item, tripDays(r.start_date, r.end_date)), r.trip_id, itemId
    );
  }
}
