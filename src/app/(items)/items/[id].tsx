import { FieldGroup, Switch } from "@expo/ui";
import { useFocusEffect, useLocalSearchParams, useRouter, Stack } from "expo-router";
import { useCallback, useState } from "react";

import { useTheme } from "@/components/theme-provider";
import { PhotoSection } from "@/components/item-photo";
import { QuantitySection } from "@/components/quantity-field";
import { TagPicker } from "@/components/tag-picker";
import {
  ActionRow,
  Form,
  InfoRow,
  NativeContent,
  SectionNote,
  TextField,
} from "@/components/ui/form";
import { HeaderButton } from "@/components/ui/header-button";
import { confirmDestructive } from "@/components/ui/confirm";
import { deleteItem, getItemWithTags, itemTripCount, updateItem } from "@/db/queries/items";
import { parsePerDay } from "@/domain/quantity";
import { useMarkInteractive } from "@/hooks/use-mark-interactive";

export default function ItemDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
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
    setPhoto(item.photo_uri);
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

  useMarkInteractive(loaded);

  // The text fields seed themselves from `defaultValue` on mount, so the form
  // must not mount until the row has actually been read.
  if (!loaded) return <Form />;

  // Per-day mode with an unusable amount would otherwise save silently as a
  // fixed item, quietly discarding what the user chose.
  const perDayInvalid = perDay !== null && parsePerDay(perDay) === null;

  const save = async () => {
    if (perDayInvalid) return;
    await updateItem(id!, {
      name: name.trim(),
      notes: notes.trim() || null,
      photo_uri: photo,
      default_quantity: Math.max(1, parseInt(qty, 10) || 1),
      per_day: perDay === null ? null : parsePerDay(perDay),
      tag_slugs: tags,
    });
    router.back();
  };

  const remove = async () => {
    const ok = await confirmDestructive(
      `Delete "${name}"?`,
      tripCount > 0
        ? `It is on ${tripCount} trip${tripCount === 1 ? "" : "s"} and will be removed from all of them, past ones included. Archive it instead to keep it where it already is.`
        : "This cannot be undone.",
      "Delete"
    );
    if (!ok) return;
    await deleteItem(id!);
    router.back();
  };

  const toggleArchive = async (next: boolean) => {
    setArchived(next);
    await updateItem(id!, { archived: next ? 1 : 0 });
  };

  return (
    <>
      {/* Save in the navigation bar; Delete stays at the bottom of the form,
          which is where iOS puts a destructive row. */}
      <Stack.Screen
        options={{
          title: name || "Item",
          headerRight: () => (
            <HeaderButton
              label="Save"
              prominent
              disabled={!name.trim() || perDayInvalid}
              onPress={save}
            />
          ),
        }}
      />
      <Form>
        <FieldGroup.Section title="Item">
          <TextField label="Name" defaultValue={name} onChangeText={setName} />
          <TextField label="Notes" defaultValue={notes} onChangeText={setNotes} multiline numberOfLines={3} />
        </FieldGroup.Section>

        <PhotoSection photo={photo} onPhoto={setPhoto} />

        <QuantitySection quantity={qty} onQuantity={setQty} perDay={perDay} onPerDay={setPerDay} />

        <FieldGroup.Section title="Tags">
          <NativeContent>
            <TagPicker selected={tags} onChange={setTags} />
          </NativeContent>
        </FieldGroup.Section>

        <FieldGroup.Section title="Status">
          <Switch label="Archived" value={archived} onValueChange={toggleArchive} />
          <InfoRow label="Past trips" value={String(tripCount)} />
          <FieldGroup.SectionFooter>
            <SectionNote>
              An archived item stays on the trips it is already on, but stops being suggested for
              new ones.
            </SectionNote>
          </FieldGroup.SectionFooter>
        </FieldGroup.Section>

        <FieldGroup.Section>
          <ActionRow label="Delete item" onPress={remove} tone={colors.danger} />
          <FieldGroup.SectionFooter>
            <SectionNote>
              Deleting also removes it from every trip it has been on. Archiving does not.
            </SectionNote>
          </FieldGroup.SectionFooter>
        </FieldGroup.Section>
      </Form>
    </>
  );
}
