import { FieldGroup } from "@expo/ui";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { TagPicker } from "@/components/tag-picker";
import { DatePicker } from "@/components/ui/date-picker";
import {
  ActionRow,
  Form,
  NativeContent,
  SectionNote,
  TabBarSpacer,
  TextField,
} from "@/components/ui/form";
import { createTrip } from "@/db/queries/trips";
import { formatDays, tripDays } from "@/domain/quantity";

export default function NewTripScreen() {
  const router = useRouter();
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
    <Form>
      <FieldGroup.Section title="Trip">
        <TextField
          label="Name"
          onChangeText={setName}
          autoFocus
          placeholder="e.g. Iceland Weekend"
          error={err ?? undefined}
        />
      </FieldGroup.Section>

      {/* `@expo/ui` has no universal date picker, so these are the drop-in
          SwiftUI / Material pickers, hosted inside the native form. */}
      <FieldGroup.Section title="Dates">
        <NativeContent>
          <View style={{ gap: 16, paddingVertical: 8 }}>
            <DatePicker label="Start" value={start} onChange={setStart} placeholder="Set a start date" />
            <DatePicker
              label="End"
              value={end}
              onChange={setEnd}
              placeholder="Set an end date"
              error={inverted ? "Before start" : undefined}
            />
          </View>
        </NativeContent>
        <FieldGroup.SectionFooter>
          <SectionNote>
            {days != null
              ? `${formatDays(days)} — per-day items scale to match.`
              : "Add both dates so per-day items scale to the trip's length."}
          </SectionNote>
        </FieldGroup.SectionFooter>
      </FieldGroup.Section>

      <FieldGroup.Section title="Tags">
        <NativeContent>
          <TagPicker selected={tags} onChange={setTags} />
        </NativeContent>
        <FieldGroup.SectionFooter>
          <SectionNote>The packing list is built from these.</SectionNote>
        </FieldGroup.SectionFooter>
      </FieldGroup.Section>

      <FieldGroup.Section>
        <ActionRow
          label={submitting ? "Creating…" : "Create trip"}
          disabled={submitting || !name.trim() || inverted}
          onPress={submit}
        />
        <FieldGroup.SectionFooter>
          <TabBarSpacer />
        </FieldGroup.SectionFooter>
      </FieldGroup.Section>
    </Form>
  );
}
