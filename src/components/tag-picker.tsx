import { useEffect, useState } from "react";
import { View, Pressable, TextInput } from "react-native";
import { useTheme } from "./theme-provider";
import { Text } from "./ui/text";
import { TagChip } from "./tag-chip";
import { createTag, listTags, makeSlug, titleCase } from "@/db/queries/tags";
import type { Tag } from "@/db/types";

export function TagPicker({
  selected,
  onChange,
  placeholder = "Type to add tag…",
}: {
  selected: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
}) {
  const { colors, radius, spacing } = useTheme();
  const [all, setAll] = useState<Tag[]>([]);
  const [query, setQuery] = useState("");

  useEffect(() => { listTags().then(setAll); }, []);

  const refresh = async () => setAll(await listTags());

  const selectedTags = all.filter((t) => selected.includes(t.slug));
  const suggestions = query.trim()
    ? all.filter((t) =>
        !selected.includes(t.slug) &&
        (t.display_name.toLowerCase().includes(query.toLowerCase()) ||
         t.slug.includes(query.toLowerCase()))
      ).slice(0, 8)
    : all.filter((t) => !selected.includes(t.slug)).slice(0, 8);

  const querySlug = makeSlug(query);
  const exactMatch = all.find((t) => t.slug === querySlug);

  const commitNew = async () => {
    if (!query.trim()) return;
    if (exactMatch) {
      if (!selected.includes(exactMatch.slug)) onChange([...selected, exactMatch.slug]);
    } else {
      const t = await createTag({ display_name: titleCase(query) });
      await refresh();
      if (!selected.includes(t.slug)) onChange([...selected, t.slug]);
    }
    setQuery("");
  };

  const toggle = (slug: string) => {
    if (selected.includes(slug)) onChange(selected.filter((s) => s !== slug));
    else onChange([...selected, slug]);
    setQuery("");
  };

  return (
    <View style={{ gap: spacing.sm }}>
      {selectedTags.length > 0 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
          {selectedTags.map((t) => (
            <TagChip key={t.slug} tag={t} selected onPress={() => toggle(t.slug)} />
          ))}
        </View>
      )}
      <TextInput
        value={query}
        onChangeText={setQuery}
        onSubmitEditing={commitNew}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        style={{
          backgroundColor: colors.surface,
          color: colors.text,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: colors.border,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.md,
          fontSize: 16,
          minHeight: 44,
        }}
      />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
        {suggestions.map((t) => (
          <TagChip key={t.slug} tag={t} onPress={() => toggle(t.slug)} />
        ))}
        {query.trim() && !exactMatch && (
          <Pressable
            onPress={commitNew}
            style={({ pressed }: any) => ({
              paddingHorizontal: spacing.md,
              paddingVertical: 6,
              borderRadius: radius.pill,
              borderWidth: 1,
              borderColor: colors.accent,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Text variant="caption" color={colors.accent}>+ Create &ldquo;{titleCase(query)}&rdquo;</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}
