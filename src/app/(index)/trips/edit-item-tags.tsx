import { FieldGroup } from "@expo/ui";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";

import { TagPicker } from "@/components/tag-picker";
import { Form, NativeContent, SectionNote } from "@/components/ui/form";
import { HeaderActions } from "@/components/ui/header-button";
import { getItemTags, updateItem } from "@/db/queries/items";

/**
 * Retags one item, reached from the trip screen when the user prunes it.
 *
 * The point of the flow is to stop the item being suggested again, so it edits
 * the item's tags rather than the trip — and it is a modal route so Save is in
 * the navigation bar and the item's own detail screen is left alone.
 */
export default function EditItemTagsScreen() {
  const { itemId, name } = useLocalSearchParams<{ itemId: string; name?: string }>();
  const router = useRouter();
  const [slugs, setSlugs] = useState<string[]>([]);
  const [original, setOriginal] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!itemId) return;
    let current = true;
    getItemTags(itemId).then((tags) => {
      if (!current) return;
      const s = tags.map((t) => t.slug);
      setSlugs(s);
      setOriginal(s);
      setLoaded(true);
    });
    // Leaving the screen must not let a late reply land on a fresh mount.
    return () => {
      current = false;
    };
  }, [itemId]);

  const removed = original.filter((s) => !slugs.includes(s));

  const save = async () => {
    if (!itemId) return;
    await updateItem(itemId, { tag_slugs: slugs });
    router.back();
  };

  return (
    <>
      <Stack.Screen options={{ title: name || "Edit Tags" }} />
      <HeaderActions placement="left" actions={[{ label: "Cancel", onPress: () => router.back() }]} />
      <HeaderActions
        placement="right"
        actions={[
          {
            label: removed.length ? `Save (−${removed.length})` : "Save",
            prominent: true,
            disabled: !loaded,
            onPress: save,
          },
        ]}
      />
      <Form>
        <FieldGroup.Section title="Tags">
          {loaded ? (
            <NativeContent>
              <TagPicker selected={slugs} onChange={setSlugs} />
            </NativeContent>
          ) : null}
          <FieldGroup.SectionFooter>
            <SectionNote>
              Tap a selected tag to remove it. Removed tags stop pulling this item into future
              trips.
            </SectionNote>
          </FieldGroup.SectionFooter>
        </FieldGroup.Section>
      </Form>
    </>
  );
}
