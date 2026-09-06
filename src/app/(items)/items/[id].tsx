import { useCallback, useState } from "react";
import { View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter, Stack } from "expo-router";
import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { TagPicker } from "@/components/tag-picker";
import { QuantityField } from "@/components/quantity-field";
import { useTheme } from "@/components/theme-provider";
import { getItemWithTags, itemTripCount, updateItem } from "@/db/queries/items";
import { parsePerDay } from "@/domain/quantity";

export default function ItemDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { spacing } = useTheme();
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [qty, setQty] = useState("1");
  // null = fixed quantity; a string = an amount per trip day.
  const [perDay, setPerDay] = useState<string | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [archived, setArchived] = useState(false);
  const [tripCount, setTripCount] = useState(0);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    const item = await getItemWithTags(id);
    if (!item) return;
    setName(item.name);
    setNotes(item.notes ?? "");
    setQty(String(item.default_quantity));
    setPerDay(item.per_day == null ? null : String(item.per_day));
    setTags(item.tags.map((t) => t.slug));
    setArchived(!!item.archived);
    setTripCount(await itemTripCount(id));
    setLoaded(true);
  }, [id]);

  // On focus rather than on mount: editing tags from another screen would
  // otherwise leave these fields showing what the row held on the way in.
  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (!loaded) return <Screen><Text muted>Loading…</Text></Screen>;

  // Per-day mode with an unusable amount would otherwise save silently as a
  // fixed item, quietly discarding what the user chose.
  const perDayInvalid = perDay !== null && parsePerDay(perDay) === null;

  const save = async () => {
    if (perDayInvalid) return;
    await updateItem(id!, {
      name: name.trim(),
      notes: notes.trim() || null,
      default_quantity: Math.max(1, parseInt(qty, 10) || 1),
      per_day: perDay === null ? null : parsePerDay(perDay),
      tag_slugs: tags,
    });
    router.back();
  };

  const toggleArchive = async () => {
    await updateItem(id!, { archived: archived ? 0 : 1 });
    setArchived(!archived);
  };

  return (
    <>
      <Stack.Screen options={{ title: name || "Item" }} />
      <Screen>
        <View style={{ gap: spacing.lg }}>
          <Input label="Name" value={name} onChangeText={setName} />
          <Input label="Notes" value={notes} onChangeText={setNotes} multiline numberOfLines={3} style={{ minHeight: 80 }} />
          <QuantityField quantity={qty} onQuantity={setQty} perDay={perDay} onPerDay={setPerDay} />
          <View style={{ gap: spacing.sm }}>
            <Text variant="label" muted>Tags</Text>
            <TagPicker selected={tags} onChange={setTags} />
          </View>
          <Text variant="caption" muted>On {tripCount} past trip{tripCount === 1 ? "" : "s"}</Text>
          <Button title="Save" onPress={save} disabled={!name.trim() || perDayInvalid} />
          <Button title={archived ? "Unarchive" : "Archive"} variant="ghost" onPress={toggleArchive} />
        </View>
      </Screen>
    </>
  );
}
