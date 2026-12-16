import { useEffect, useState } from "react";
import { Pressable, TextInput, View } from "react-native";

import { RADIUS, SPACING } from "@/constants/theme";
import { createTag, listTags, makeSlug, titleCase } from "@/db/queries/tags";
import type { Tag } from "@/db/types";
import { TagChip } from "./tag-chip";
import { useTheme } from "./theme-provider";
import { Text } from "./ui/text";

/** How many suggestions to offer at once. */
const MAX_SUGGESTIONS = 8;

/**
 * Picks tags, and creates one if nothing matches.
 *
 * The order of the three parts is load-bearing: selected chips, then
 * suggestions, then the input **last**. When the input is focused the keyboard
 * covers everything below it and the form scrolls the input to sit just above
 * the keyboard — so anything rendered under the input is exactly what cannot be
 * seen. Suggestions below the field meant typing to filter tags hid the tags
 * being filtered. Above the field, they stay in view the entire time.
 */
export function TagPicker({
  selected,
  onChange,
  placeholder = "Type to add tag…",
}: {
  selected: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
}) {
  const { colors } = useTheme();
  const [all, setAll] = useState<Tag[]>([]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    listTags().then(setAll);
  }, []);

  const refresh = async () => setAll(await listTags());

  const selectedTags = all.filter((t) => selected.includes(t.slug));
  const q = query.trim().toLowerCase();
  const suggestions = all
    .filter(
      (t) =>
        !selected.includes(t.slug) &&
        (!q || t.display_name.toLowerCase().includes(q) || t.slug.includes(q))
    )
    .slice(0, MAX_SUGGESTIONS);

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

  const canCreate = !!query.trim() && !exactMatch;

  return (
    <View style={{ gap: SPACING.sm, paddingVertical: SPACING.xs }}>
      {selectedTags.length > 0 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs }}>
          {selectedTags.map((t) => (
            <TagChip key={t.slug} tag={t} selected onPress={() => toggle(t.slug)} />
          ))}
        </View>
      ) : null}

      {suggestions.length > 0 || canCreate ? (
        <View style={{ gap: SPACING.xs }}>
          {selectedTags.length > 0 ? (
            <Text variant="caption" faint>
              {q ? "Matching" : "Suggestions"}
            </Text>
          ) : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs }}>
            {suggestions.map((t) => (
              <TagChip key={t.slug} tag={t} onPress={() => toggle(t.slug)} />
            ))}
            {canCreate ? (
              <Pressable
                onPress={commitNew}
                style={({ pressed }: any) => ({
                  paddingHorizontal: SPACING.md,
                  paddingVertical: 6,
                  borderRadius: RADIUS.pill,
                  backgroundColor: colors.accentSoft,
                  opacity: pressed ? 0.65 : 1,
                })}>
                <Text
                  variant="caption"
                  color={colors.accent}
                  style={{ fontWeight: "600", letterSpacing: -0.1 }}>
                  Create &ldquo;{titleCase(query)}&rdquo;
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : q ? (
        <Text variant="caption" faint>
          No tags match &ldquo;{query.trim()}&rdquo;.
        </Text>
      ) : null}

      {/* Filled, not outlined — an outline here would be the one border in the
          app drawn in a hue that is not the background. */}
      <TextInput
        value={query}
        onChangeText={setQuery}
        onSubmitEditing={commitNew}
        placeholder={placeholder}
        accessibilityLabel="Add tag"
        placeholderTextColor={colors.textFaint}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="done"
        style={{
          backgroundColor: colors.fill,
          color: colors.text,
          borderRadius: RADIUS.sm,
          paddingHorizontal: SPACING.md,
          paddingVertical: 10,
          fontSize: 17,
          minHeight: 40,
        }}
      />
    </View>
  );
}
