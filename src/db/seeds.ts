import type * as SQLite from "expo-sqlite";
import * as Crypto from "expo-crypto";
import { PALETTE_KEYS } from "@/constants/palette";

type SeedTag = { slug: string; name: string; emoji: string; color: string };

export const SEED_TAGS: SeedTag[] = [
  { slug: "business-trip", name: "Business Trip", emoji: "💼", color: "slate" },
  { slug: "beach", name: "Beach", emoji: "🏖️", color: "ocean" },
  { slug: "hiking", name: "Hiking", emoji: "🥾", color: "forest" },
  { slug: "camping", name: "Camping", emoji: "⛺", color: "sage" },
  { slug: "city", name: "City", emoji: "🏙️", color: "slate" },
  { slug: "road-trip", name: "Road Trip", emoji: "🚗", color: "marigold" },
  { slug: "ski", name: "Ski", emoji: "🎿", color: "sky" },
  { slug: "festival", name: "Festival", emoji: "🎪", color: "plum" },
  { slug: "day-trip", name: "Day Trip", emoji: "🌅", color: "marigold" },
  { slug: "cold-weather", name: "Cold Weather", emoji: "🥶", color: "sky" },
  { slug: "warm-weather", name: "Warm Weather", emoji: "☀️", color: "marigold" },
  { slug: "rainy", name: "Rainy", emoji: "🌧️", color: "ocean" },
  { slug: "tropical", name: "Tropical", emoji: "🌴", color: "forest" },
  { slug: "swimming", name: "Swimming", emoji: "🏊", color: "ocean" },
  { slug: "running", name: "Running", emoji: "🏃", color: "coral" },
  { slug: "work", name: "Work", emoji: "💻", color: "slate" },
  { slug: "photography", name: "Photography", emoji: "📷", color: "plum" },
  { slug: "cycling", name: "Cycling", emoji: "🚴", color: "sage" },
  { slug: "air-travel", name: "Air Travel", emoji: "✈️", color: "sky" },
  { slug: "international", name: "International", emoji: "🌍", color: "ocean" },
  { slug: "multi-day", name: "Multi-Day", emoji: "📅", color: "sand" },
  { slug: "hotel", name: "Hotel", emoji: "🏨", color: "lilac" },
  { slug: "family", name: "Family", emoji: "👨‍👩‍👧", color: "rose" },
  { slug: "outdoor", name: "Outdoor", emoji: "🌲", color: "forest" },
  { slug: "gym", name: "Gym", emoji: "🏋️", color: "coral" },
  { slug: "formal", name: "Formal", emoji: "👔", color: "plum" },
  { slug: "casual", name: "Casual", emoji: "👕", color: "sand" },
  { slug: "kids", name: "Kids", emoji: "🧒", color: "rose" },
  { slug: "pets", name: "Pets", emoji: "🐶", color: "terracotta" },
  { slug: "food", name: "Food", emoji: "🍎", color: "terracotta" },
];

export const SEED_IMPLICATIONS: Record<string, string[]> = {
  "business-trip": ["air-travel", "work", "hotel", "formal"],
  ski: ["cold-weather", "multi-day", "outdoor"],
  beach: ["warm-weather", "swimming"],
  camping: ["outdoor", "multi-day"],
  hiking: ["outdoor"],
  festival: ["multi-day", "casual"],
  "road-trip": ["multi-day"],
};

type SeedItem = { name: string; qty?: number; perDay?: number; tags: string[]; notes?: string };

export const SEED_ITEMS: SeedItem[] = [
  { name: "Toothbrush", tags: [] },
  { name: "Toothpaste", tags: [] },
  { name: "Deodorant", tags: [] },
  { name: "Phone", tags: [] },
  { name: "Phone charger", tags: [] },
  { name: "Headphones", tags: [] },
  { name: "Wallet", tags: [] },
  { name: "Passport", tags: ["international", "air-travel"] },
  { name: "ID card", tags: [] },
  { name: "Sunglasses", tags: ["warm-weather"] },
  { name: "Water bottle", tags: ["outdoor", "hiking", "running"] },
  { name: "Reusable bag", tags: [] },
  { name: "Medication", perDay: 1, tags: [] },
  { name: "Hair brush", tags: [] },
  { name: "Sunscreen", tags: ["beach", "warm-weather", "outdoor"] },
  { name: "Hiking boots", tags: ["hiking", "outdoor"] },
  { name: "Hiking socks", qty: 3, perDay: 1, tags: ["hiking", "outdoor"] },
  { name: "Trekking poles", tags: ["hiking"] },
  { name: "Daypack", tags: ["hiking", "day-trip", "outdoor"] },
  { name: "Swimsuit", tags: ["swimming", "beach"] },
  { name: "Beach towel", tags: ["beach", "swimming"] },
  { name: "Flip flops", tags: ["beach", "warm-weather"] },
  { name: "Snorkel", tags: ["beach", "tropical", "swimming"] },
  { name: "Laptop", tags: ["work", "business-trip"] },
  { name: "Laptop charger", tags: ["work", "business-trip"] },
  { name: "Notebook", tags: ["work", "business-trip"] },
  { name: "Business cards", tags: ["business-trip", "work"] },
  { name: "Sleeping bag", tags: ["camping"] },
  { name: "Tent", tags: ["camping"] },
  { name: "Camp stove", tags: ["camping"] },
  { name: "Headlamp", tags: ["camping", "hiking", "outdoor"] },
  { name: "Lighter", tags: ["camping"] },
  { name: "Bug spray", tags: ["camping", "tropical", "outdoor"] },
  { name: "Insect repellent", tags: ["camping", "tropical"] },
  { name: "Ski jacket", tags: ["ski", "cold-weather"] },
  { name: "Ski pants", tags: ["ski", "cold-weather"] },
  { name: "Ski goggles", tags: ["ski"] },
  { name: "Ski gloves", tags: ["ski", "cold-weather"] },
  { name: "Thermal base layer", qty: 2, perDay: 0.5, tags: ["ski", "cold-weather"] },
  { name: "Beanie", tags: ["cold-weather"] },
  { name: "Wool socks", qty: 4, perDay: 1, tags: ["cold-weather"] },
  { name: "Camera", tags: ["photography"] },
  { name: "Camera charger", tags: ["photography"] },
  { name: "Extra SD card", tags: ["photography"] },
  { name: "Tripod", tags: ["photography"] },
  { name: "Helmet", tags: ["cycling"] },
  { name: "Cycling shorts", perDay: 1, tags: ["cycling"] },
  { name: "Running shoes", tags: ["running", "gym"] },
  { name: "Running shorts", perDay: 0.5, tags: ["running"] },
  { name: "Gym clothes", perDay: 0.5, tags: ["gym"] },
  { name: "Formal shoes", tags: ["formal", "business-trip"] },
  { name: "Dress shirt", qty: 2, perDay: 1, tags: ["formal", "business-trip"] },
  { name: "Tie", tags: ["formal"] },
  { name: "Suit", tags: ["formal", "business-trip"] },
  { name: "Rain jacket", tags: ["rainy", "outdoor"] },
  { name: "Umbrella", tags: ["rainy", "city"] },
  { name: "Underwear", qty: 5, perDay: 1, tags: [] },
  { name: "Socks", qty: 5, perDay: 1, tags: [] },
  { name: "T-shirts", qty: 4, perDay: 1, tags: ["casual"] },
  { name: "Jeans", tags: ["casual"] },
  { name: "Pajamas", tags: [] },
  { name: "Travel pillow", tags: ["air-travel"] },
  { name: "Eye mask", tags: ["air-travel"] },
  { name: "Earplugs", tags: ["air-travel", "festival"] },
  { name: "Power adapter", tags: ["international", "air-travel"] },
  { name: "Snacks", perDay: 1, tags: ["road-trip", "hiking", "day-trip"] },
  { name: "First aid kit", tags: ["hiking", "camping", "outdoor"] },
  { name: "Pet food", perDay: 1, tags: ["pets"] },
  { name: "Pet leash", tags: ["pets"] },
  { name: "Kids snacks", perDay: 2, tags: ["kids", "family"] },
  { name: "Diapers", perDay: 6, tags: ["kids"] },
  { name: "Stuffed animal", tags: ["kids"] },
];

export async function seedDefaults(db: SQLite.SQLiteDatabase) {
  const existing = await db.getFirstAsync<{ c: number }>("SELECT COUNT(*) as c FROM tags");
  if ((existing?.c ?? 0) > 0) return;
  const now = Date.now();

  for (let i = 0; i < SEED_TAGS.length; i++) {
    const t = SEED_TAGS[i];
    const color = t.color in { forest: 1, ocean: 1, coral: 1, marigold: 1, lilac: 1, terracotta: 1, sage: 1, sky: 1, plum: 1, rose: 1, slate: 1, sand: 1 }
      ? t.color
      : PALETTE_KEYS[i % PALETTE_KEYS.length];
    await db.runAsync(
      `INSERT INTO tags (slug, display_name, description, emoji, color, is_system, archived, created_at, last_used_at)
       VALUES (?, ?, NULL, ?, ?, 1, 0, ?, NULL)`,
      t.slug, t.name, t.emoji, color, now
    );
  }

  for (const [source, implied] of Object.entries(SEED_IMPLICATIONS)) {
    for (const imp of implied) {
      await db.runAsync(
        `INSERT OR IGNORE INTO tag_implications (source_tag, implied_tag) VALUES (?, ?)`,
        source, imp
      );
    }
  }

  for (const it of SEED_ITEMS) {
    const id = Crypto.randomUUID();
    await db.runAsync(
      `INSERT INTO items (id, name, notes, default_quantity, per_day, archived, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
      id, it.name, it.notes ?? null, it.qty ?? 1, it.perDay ?? null, now, now
    );
    for (const t of it.tags) {
      await db.runAsync(
        `INSERT OR IGNORE INTO item_tags (item_id, tag_slug) VALUES (?, ?)`,
        id, t
      );
    }
  }
}
