/**
 * Quantity scaling.
 *
 * An item is either a *fixed* count (one toothbrush, however long the trip) or
 * an amount *per day* (one t-shirt a day). Per-day items resolve to a concrete
 * quantity only once a trip supplies a length, so all the arithmetic lives here
 * rather than in the queries or the screens.
 */

export const MS_PER_DAY = 86_400_000;

export type Scalable = {
  default_quantity: number;
  per_day: number | null;
};

function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/**
 * Inclusive length of a trip in days — Friday to Sunday is 3 days, not 2.
 *
 * Returns null when a date is missing or the range is inverted: per-day scaling
 * then has nothing to scale by, and callers fall back to the fixed quantity.
 * Both ends are floored to local midnight so a 09:00 departure and a 21:00
 * return still count as whole days.
 */
export function tripDays(start: number | null, end: number | null): number | null {
  if (!start || !end) return null;
  const days = Math.round((startOfDay(end) - startOfDay(start)) / MS_PER_DAY) + 1;
  return days >= 1 ? days : null;
}

/** True when this item's quantity tracks trip length. */
export function isPerDay(item: Scalable): boolean {
  return item.per_day != null && item.per_day > 0;
}

/**
 * The quantity an item should default to on a trip of `days` days.
 *
 * Rounds up, so 0.5/day over a 3-day trip packs 2, not 1.5. A per-day item on a
 * trip with no usable dates keeps its fixed quantity instead of collapsing to 1.
 */
export function scaledQuantity(item: Scalable, days: number | null): number {
  const fixed = Math.max(1, Math.round(item.default_quantity || 1));
  if (!isPerDay(item) || days == null) return fixed;
  return Math.max(1, Math.ceil(item.per_day! * days));
}

/** "1/day", "0.5/day" — at most two decimals, no trailing zeroes. */
export function formatPerDay(perDay: number): string {
  return `${Math.round(perDay * 100) / 100}/day`;
}

/** "3 days" / "1 day", or null when the trip has no usable date range. */
export function formatDays(days: number | null): string | null {
  if (days == null) return null;
  return `${days} day${days === 1 ? "" : "s"}`;
}

/**
 * Parse a per-day amount typed by hand. Returns null for empty or unusable
 * input, which the caller stores as "not a per-day item".
 */
export function parsePerDay(text: string): number | null {
  const n = parseFloat(text.replace(",", "."));
  if (!isFinite(n) || n <= 0) return null;
  return Math.round(n * 100) / 100;
}
