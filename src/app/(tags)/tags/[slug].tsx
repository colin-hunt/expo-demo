import { FieldGroup, Switch } from "@expo/ui";
import { useFocusEffect, useLocalSearchParams, useRouter, Stack } from "expo-router";
import { useCallback, useState } from "react";

import { TagPicker } from "@/components/tag-picker";
import { useTheme } from "@/components/theme-provider";
import { TagSwatches } from "@/components/tag-swatches";
import {
  ActionRow,
  Form,
  InfoRow,
  NativeContent,
  SectionNote,
  TextField,
} from "@/components/ui/form";
import { confirmDestructive } from "@/components/ui/confirm";
import { HeaderActions } from "@/components/ui/header-button";
import { deleteTag, getTag, getImpliedTags, setImpliedTags, tagTripItemCount, tagUsageStats, updateTag } from "@/db/queries/tags";
import { useMarkInteractive } from "@/hooks/use-mark-interactive";

export default function TagDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const [displayName, setDisplayName] = useState("");
  const [desc, setDesc] = useState("");
  const [emoji, setEmoji] = useState("");
  const [color, setColor] = useState<string>("slate");
  const [archived, setArchived] = useState(false);
  const [implied, setImplied] = useState<string[]>([]);
  const [stats, setStats] = useState({ items: 0, trips: 0 });
  const [tripItems, setTripItems] = useState(0);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    if (!slug) return;
    const t = await getTag(slug);
    if (!t) return;
    setDisplayName(t.display_name);
    setDesc(t.description ?? "");
    setEmoji(t.emoji ?? "");
    setColor(t.color);
    setArchived(!!t.archived);
    setImplied(await getImpliedTags(slug));
    setStats(await tagUsageStats(slug));
    setTripItems(await tagTripItemCount(slug));
    setLoaded(true);
  }, [slug]);

  // On focus rather than on mount: editing tags from another screen would
  // otherwise leave these fields showing what the row held on the way in.
  useFocusEffect(useCallback(() => { load(); }, [load]));

  useMarkInteractive(loaded);

  // The text fields seed themselves from `defaultValue` on mount, so the form
  // must not mount until the row has actually been read.
  if (!loaded) return <Form />;

  const save = async () => {
    await updateTag(slug!, {
      display_name: displayName,
      description: desc.trim() || null,
      emoji: emoji.trim() || null,
      color,
    });
    await setImpliedTags(slug!, implied.filter((s) => s !== slug));
    router.back();
  };

  const remove = async () => {
    const used = stats.items > 0 || stats.trips > 0;
    const ok = await confirmDestructive(
      `Delete "${displayName}"?`,
      used
        ? `It is on ${stats.items} item${stats.items === 1 ? "" : "s"} and ${stats.trips} trip${stats.trips === 1 ? "" : "s"}, and will be removed from all of them. Archive it instead to keep it where it already is.`
        : "This cannot be undone.",
      "Delete"
    );
    if (!ok) return;
    await deleteTag(slug!);
    router.back();
  };

  const toggleArchive = async (next: boolean) => {
    setArchived(next);
    await updateTag(slug!, { archived: next ? 1 : 0 });
  };

  return (
    <>
      <Stack.Screen options={{ title: displayName || "Tag" }} />
      <HeaderActions
        placement="right"
        actions={[{ label: "Save", prominent: true, disabled: !displayName.trim(), onPress: save }]}
      />
      <Form>
        <FieldGroup.Section title="Tag">
          <TextField label="Display name" defaultValue={displayName} onChangeText={setDisplayName} />
          <TextField label="Description" defaultValue={desc} onChangeText={setDesc} multiline numberOfLines={2} />
          <TextField label="Emoji" defaultValue={emoji} onChangeText={setEmoji} maxLength={4} />
        </FieldGroup.Section>

        <FieldGroup.Section title="Colour">
          <NativeContent>
            <TagSwatches value={color} onChange={setColor} />
          </NativeContent>
        </FieldGroup.Section>

        <FieldGroup.Section title="Implies">
          <NativeContent>
            <TagPicker selected={implied} onChange={setImplied} placeholder="Add implied tags…" />
          </NativeContent>
          <FieldGroup.SectionFooter>
            <SectionNote>
              Tagging a trip with this tag also pulls in everything tagged with these.
            </SectionNote>
          </FieldGroup.SectionFooter>
        </FieldGroup.Section>

        <FieldGroup.Section title="Status">
          <Switch label="Archived" value={archived} onValueChange={toggleArchive} />
          <InfoRow label="Items" value={String(stats.items)} />
          <InfoRow label="Trips" value={String(stats.trips)} />
          <InfoRow label="On a trip" value={`${tripItems} item${tripItems === 1 ? "" : "s"}`} />
        </FieldGroup.Section>

        <FieldGroup.Section>
          <ActionRow label="Delete tag" onPress={remove} tone={colors.danger} />
          <FieldGroup.SectionFooter>
            <SectionNote>
              Deleting also removes it from every item and trip that uses it. Archiving does not.
            </SectionNote>
          </FieldGroup.SectionFooter>
        </FieldGroup.Section>
      </Form>
    </>
  );
}
