import { useState } from "react";
import { View, Pressable } from "react-native";
import { useRouter } from "expo-router";
import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/components/theme-provider";
import { PALETTE_KEYS, paletteColor } from "@/constants/palette";
import { createTag, makeSlug, titleCase } from "@/db/queries/tags";

export default function NewTagScreen() {
  const router = useRouter();
  const { scheme, spacing, colors } = useTheme();
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("");
  const [color, setColor] = useState<string>(PALETTE_KEYS[0]);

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
    <Screen>
      <View style={{ gap: spacing.lg }}>
        <Input label="Name" value={name} onChangeText={setName} autoFocus />
        <Input label="Emoji (optional)" value={emoji} onChangeText={setEmoji} maxLength={4} />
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
        <Button title="Create tag" onPress={submit} disabled={!name.trim()} />
      </View>
    </Screen>
  );
}
