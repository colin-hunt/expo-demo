import { useCallback, useState } from "react";
import { View, Pressable } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter, Stack } from "expo-router";
import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { TagPicker } from "@/components/tag-picker";
import { useTheme } from "@/components/theme-provider";
import { PALETTE_KEYS, paletteColor } from "@/constants/palette";
import { getTag, getImpliedTags, setImpliedTags, tagUsageStats, updateTag } from "@/db/queries/tags";

export default function TagDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const { scheme, spacing, colors } = useTheme();
  const [displayName, setDisplayName] = useState("");
  const [desc, setDesc] = useState("");
  const [emoji, setEmoji] = useState("");
  const [color, setColor] = useState<string>("slate");
  const [archived, setArchived] = useState(false);
  const [implied, setImplied] = useState<string[]>([]);
  const [stats, setStats] = useState({ items: 0, trips: 0 });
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
    setLoaded(true);
  }, [slug]);

  // On focus rather than on mount: editing tags from another screen would
  // otherwise leave these fields showing what the row held on the way in.
  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (!loaded) return <Screen><Text muted>Loading…</Text></Screen>;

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

  const toggleArchive = async () => {
    await updateTag(slug!, { archived: archived ? 0 : 1 });
    setArchived(!archived);
  };

  return (
    <>
      <Stack.Screen options={{ title: displayName || "Tag" }} />
      <Screen>
        <View style={{ gap: spacing.lg }}>
          <Input label="Display name" value={displayName} onChangeText={setDisplayName} />
          <Input label="Description" value={desc} onChangeText={setDesc} multiline numberOfLines={2} style={{ minHeight: 60 }} />
          <Input label="Emoji" value={emoji} onChangeText={setEmoji} maxLength={4} />
          <View style={{ gap: spacing.sm }}>
            <Text variant="label" muted>Color</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {PALETTE_KEYS.map((k) => {
                const c = paletteColor(k, scheme);
                return (
                  <Pressable
                    key={k}
                    onPress={() => setColor(k)}
                    style={{
                      width: 40, height: 40, borderRadius: 20, backgroundColor: c,
                      borderWidth: 3, borderColor: color === k ? colors.text : "transparent",
                    }}
                  />
                );
              })}
            </View>
          </View>
          <View style={{ gap: spacing.sm }}>
            <Text variant="label" muted>This tag implies…</Text>
            <TagPicker selected={implied} onChange={setImplied} placeholder="Add implied tags…" />
          </View>
          <Text variant="caption" muted>Used by {stats.items} item{stats.items === 1 ? "" : "s"}, {stats.trips} trip{stats.trips === 1 ? "" : "s"}</Text>
          <Button title="Save" onPress={save} disabled={!displayName.trim()} />
          <Button title={archived ? "Unarchive" : "Archive"} variant="ghost" onPress={toggleArchive} />
        </View>
      </Screen>
    </>
  );
}
