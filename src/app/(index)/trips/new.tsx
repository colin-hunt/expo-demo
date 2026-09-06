import { useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import { Button } from "@/components/ui/button";
import { TagPicker } from "@/components/tag-picker";
import { useTheme } from "@/components/theme-provider";
import { createTrip } from "@/db/queries/trips";
import { formatDays, tripDays } from "@/domain/quantity";

export default function NewTripScreen() {
  const router = useRouter();
  const { spacing } = useTheme();
  const [name, setName] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [start, setStart] = useState<Date | null>(null);
  const [end, setEnd] = useState<Date | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const inverted = !!start && !!end && end.getTime() < start.getTime();
  const days = inverted ? null : tripDays(start?.getTime() ?? null, end?.getTime() ?? null);

  const submit = async () => {
    if (!name.trim()) { setErr("Name required"); return; }
    if (inverted) { setErr("End date is before the start date"); return; }
    setSubmitting(true);
    try {
      const id = await createTrip({
        name: name.trim(),
        start_date: start?.getTime() ?? null,
        end_date: end?.getTime() ?? null,
        tag_slugs: tags,
      });
      router.replace(`/trips/${id}`);
    } catch (e: any) {
      setErr(e.message ?? "Failed");
      setSubmitting(false);
    }
  };

  return (
    <Screen>
      <View style={{ gap: spacing.lg }}>
        <Input label="Trip name" value={name} onChangeText={setName} placeholder="e.g. Iceland Weekend" autoFocus error={err ?? undefined} />
        <View style={{ flexDirection: "row", gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <DatePicker label="Start date" value={start} onChange={setStart} placeholder="Select start" />
          </View>
          <View style={{ flex: 1 }}>
            <DatePicker
              label="End date"
              value={end}
              onChange={setEnd}
              placeholder="Select end"
              error={inverted ? "Before start" : undefined}
            />
          </View>
        </View>
        <Text variant="caption" muted>
          {days != null
            ? `${formatDays(days)} — per-day items scale to match.`
            : "Add both dates so per-day items scale to the trip's length."}
        </Text>
        <View style={{ gap: spacing.sm }}>
          <Text variant="label" muted>Tags</Text>
          <TagPicker selected={tags} onChange={setTags} />
        </View>
        <Button title={submitting ? "Creating…" : "Create trip"} onPress={submit} disabled={submitting || !name.trim() || inverted} />
      </View>
    </Screen>
  );
}
