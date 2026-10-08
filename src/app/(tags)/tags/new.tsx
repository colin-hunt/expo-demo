import { FieldGroup } from "@expo/ui";
import { useRouter } from "expo-router";
import { useState } from "react";

import { TagSwatches } from "@/components/tag-swatches";
import {
  ActionRow,
  Form,
  NativeContent,
  SectionNote,
  TextField,
} from "@/components/ui/form";
import { PALETTE_KEYS } from "@/constants/palette";
import { createTag, makeSlug, titleCase } from "@/db/queries/tags";
import { useMarkInteractive } from "@/hooks/use-mark-interactive";

export default function NewTagScreen() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("");
  const [color, setColor] = useState<string>(PALETTE_KEYS[0]);

  // A form with nothing to load — usable on mount.
  useMarkInteractive();

  const submit = async () => {
    if (!name.trim()) return;
    await createTag({
      display_name: titleCase(name),
      slug: makeSlug(name),
      emoji: emoji.trim() || null,
      color,
    });
    router.back();
  };

  return (
    <Form>
      <FieldGroup.Section title="Tag">
        <TextField label="Name" onChangeText={setName} autoFocus placeholder="Beach" />
        <TextField label="Emoji" onChangeText={setEmoji} maxLength={4} placeholder="Optional" />
        <FieldGroup.SectionFooter>
          <SectionNote>{name.trim() ? `Saved as "${makeSlug(name)}".` : " "}</SectionNote>
        </FieldGroup.SectionFooter>
      </FieldGroup.Section>

      <FieldGroup.Section title="Colour">
        <NativeContent>
          <TagSwatches value={color} onChange={setColor} />
        </NativeContent>
      </FieldGroup.Section>

      <FieldGroup.Section>
        <ActionRow label="Create tag" disabled={!name.trim()} onPress={submit} />
      </FieldGroup.Section>
    </Form>
  );
}
