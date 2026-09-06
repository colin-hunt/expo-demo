import { useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { TagPicker } from "@/components/tag-picker";
import { QuantityField } from "@/components/quantity-field";
import { useTheme } from "@/components/theme-provider";
import { createItem } from "@/db/queries/items";
import { parsePerDay } from "@/domain/quantity";

export default function NewItemScreen() {
  const router = useRouter();
  const { spacing } = useTheme();
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [qty, setQty] = useState("1");
  // null = fixed quantity; a string = an amount per trip day.
  const [perDay, setPerDay] = useState<string | null>(null);
  const [tags, setTags] = useState<string[]>([]);

  // Per-day mode with an unusable amount would otherwise save silently as a
  // fixed item, quietly discarding what the user chose.
  const perDayInvalid = perDay !== null && parsePerDay(perDay) === null;

  const submit = async () => {
    if (!name.trim() || perDayInvalid) return;
    const parsedQty = Math.max(1, parseInt(qty, 10) || 1);
    await createItem({
      name: name.trim(),
      notes: notes.trim() || null,
      default_quantity: parsedQty,
      per_day: perDay === null ? null : parsePerDay(perDay),
      tag_slugs: tags,
    });
    router.back();
  };

  return (
    <Screen>
      <View style={{ gap: spacing.lg }}>
        <Input label="Name" value={name} onChangeText={setName} autoFocus />
        <Input label="Notes" value={notes} onChangeText={setNotes} multiline numberOfLines={3} style={{ minHeight: 80 }} />
        <QuantityField quantity={qty} onQuantity={setQty} perDay={perDay} onPerDay={setPerDay} />
        <View style={{ gap: spacing.sm }}>
          <Text variant="label" muted>Tags</Text>
          <TagPicker selected={tags} onChange={setTags} />
        </View>
        <Button title="Save item" onPress={submit} disabled={!name.trim() || perDayInvalid} />
      </View>
    </Screen>
  );
}
