import { FieldGroup } from "@expo/ui";
import { Stack, useRouter } from "expo-router";
import { useState } from "react";

import { PhotoSection } from "@/components/item-photo";
import { QuantitySection } from "@/components/quantity-field";
import { TagPicker } from "@/components/tag-picker";
import { Form, NativeContent, SectionNote, TextField } from "@/components/ui/form";
import { HeaderButton } from "@/components/ui/header-button";
import { createItem } from "@/db/queries/items";
import { parsePerDay } from "@/domain/quantity";
import { useMarkInteractive } from "@/hooks/use-mark-interactive";

export default function NewItemScreen() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [qty, setQty] = useState("1");
  // null = fixed quantity; a string = an amount per trip day.
  const [perDay, setPerDay] = useState<string | null>(null);
  const [tags, setTags] = useState<string[]>([]);

  // A form with nothing to load — usable on mount.
  useMarkInteractive();

  // Per-day mode with an unusable amount would otherwise save silently as a
  // fixed item, quietly discarding what the user chose.
  const perDayInvalid = perDay !== null && parsePerDay(perDay) === null;

  const submit = async () => {
    if (!name.trim() || perDayInvalid) return;
    const parsedQty = Math.max(1, parseInt(qty, 10) || 1);
    await createItem({
      name: name.trim(),
      notes: notes.trim() || null,
      photo_uri: photo,
      default_quantity: parsedQty,
      per_day: perDay === null ? null : parsePerDay(perDay),
      tag_slugs: tags,
    });
    router.back();
  };

  return (
    <>
      {/* Save belongs in the modal's navigation bar. At the bottom of a scroll
          view it moves every time a section above it grows, and the user has to
          go looking for it. */}
      <Stack.Screen
        options={{
          headerLeft: () => <HeaderButton label="Cancel" onPress={() => router.back()} />,
          headerRight: () => (
            <HeaderButton
              label="Save"
              prominent
              disabled={!name.trim() || perDayInvalid}
              onPress={submit}
            />
          ),
        }}
      />
      <Form>
        <FieldGroup.Section title="Item">
          <TextField label="Name" onChangeText={setName} autoFocus placeholder="Toothbrush" />
          <TextField label="Notes" onChangeText={setNotes} multiline numberOfLines={3} />
        </FieldGroup.Section>

        <PhotoSection photo={photo} onPhoto={setPhoto} />

        <QuantitySection quantity={qty} onQuantity={setQty} perDay={perDay} onPerDay={setPerDay} />

        <FieldGroup.Section title="Tags">
          <NativeContent>
            <TagPicker selected={tags} onChange={setTags} />
          </NativeContent>
          <FieldGroup.SectionFooter>
            <SectionNote>Tags decide which trips this item is suggested for.</SectionNote>
          </FieldGroup.SectionFooter>
        </FieldGroup.Section>
      </Form>
    </>
  );
}
