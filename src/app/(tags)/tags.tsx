import { useCallback, useState } from "react";
import { View, Pressable } from "react-native";
import { useFocusEffect, useRouter, Stack } from "expo-router";
import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { EmptyState } from "@/components/ui/empty-state";
import { useTheme } from "@/components/theme-provider";
import { listTags } from "@/db/queries/tags";
import { paletteColor } from "@/constants/palette";
import type { Tag } from "@/db/types";
import { useMarkInteractive } from "@/hooks/use-mark-interactive";

export default function TagsIndex() {
  const router = useRouter();
  const { scheme, colors, spacing, radius } = useTheme();
  const [tags, setTags] = useState<Tag[]>([]);
  const [showArchived, setShowArchived] = useState(false);

  const [loaded, setLoaded] = useState(false);

  useFocusEffect(useCallback(() => {
    listTags(true).then(setTags).finally(() => setLoaded(true));
  }, []));

  useMarkInteractive(loaded);

  const visible = tags.filter((t) => showArchived || !t.archived);

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable onPress={() => router.push("/tags/new")} style={{ paddingHorizontal: 12 }}>
              <Text variant="label" color={colors.accent}>+ New</Text>
            </Pressable>
          ),
        }}
      />
      <Screen>
        <View style={{ gap: spacing.md }}>
          <Pressable onPress={() => setShowArchived((v) => !v)} style={{ alignSelf: "flex-start" }}>
            <Text variant="caption" color={colors.accent}>{showArchived ? "Hide archived" : "Show archived"}</Text>
          </Pressable>
          {visible.length === 0 ? (
            <EmptyState emoji="🏷️" title="No tags" actionLabel="New Tag" onAction={() => router.push("/tags/new")} />
          ) : (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {visible.map((t) => {
                const color = paletteColor(t.color, scheme);
                return (
                  <Pressable
                    key={t.slug}
                    onPress={() => router.push(`/tags/${t.slug}`)}
                    style={({ pressed, hovered }: any) => ({
                      backgroundColor: color + (scheme === "dark" ? "33" : "22"),
                      borderRadius: radius.md, borderWidth: 1, borderColor: color,
                      padding: spacing.md, minWidth: 140, opacity: pressed ? 0.7 : 1,
                      transform: hovered ? [{ translateY: -1 }] : [],
                    })}
                  >
                    <View style={{ gap: 4 }}>
                      {t.emoji && <Text style={{ fontSize: 24 }}>{t.emoji}</Text>}
                      <Text variant="label" color={color}>{t.display_name}</Text>
                      {t.archived ? <Text variant="caption" muted>archived</Text> : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      </Screen>
    </>
  );
}
