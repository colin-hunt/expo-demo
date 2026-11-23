import { FieldGroup } from "@expo/ui";
import { Observe } from "expo-observe";
import { useRouter } from "expo-router";
import { useState } from "react";

import { TagPicker } from "@/components/tag-picker";
import { TripDatesSection, type TripDates } from "@/components/trip-dates-section";
import { Form, NativeContent, SectionNote, TextField } from "@/components/ui/form";
import { HeaderActions } from "@/components/ui/header-button";
import { createTrip } from "@/db/queries/trips";
import { useMarkInteractive } from "@/hooks/use-mark-interactive";

export default function NewTripScreen() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [dates, setDates] = useState<TripDates>({ start: null, end: null });
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // A form with nothing to load — usable on mount.
  useMarkInteractive();

  const submit = async () => {
    if (!name.trim()) {
      setErr("Name required");
      return;
    }
    setSubmitting(true);
    try {
      const id = await createTrip({
        name: name.trim(),
        start_date: dates.start?.getTime() ?? null,
        end_date: dates.end?.getTime() ?? null,
        tag_slugs: tags,
      });
      Observe.logEvent("trip.created", {
        attributes: { tagCount: tags.length, hasDates: !!dates.start && !!dates.end },
      });
      router.replace(`/trips/${id}`);
    } catch (e: any) {
      Observe.reportError(e);
      setErr(e.message ?? "Failed");
      setSubmitting(false);
    }
  };

  return (
    <>
      {/* Cancel and Create live in the modal's own navigation bar. The form
          below scrolls; a commit button parked at the bottom of a scroll view
          is a button the user has to go looking for, and it moves every time a
          section above it grows. */}
      <HeaderActions placement="left" actions={[{ label: "Cancel", onPress: () => router.back() }]} />
      <HeaderActions
        placement="right"
        actions={[
          {
            label: submitting ? "Creating…" : "Create",
            prominent: true,
            disabled: submitting || !name.trim(),
            onPress: submit,
          },
        ]}
      />
      <Form>
        <FieldGroup.Section title="Trip">
          <TextField
            label="Name"
            onChangeText={setName}
            autoFocus
            placeholder="Trip name"
            error={err ?? undefined}
            onSubmitEditing={submit}
          />
          <FieldGroup.SectionFooter>
            <SectionNote>A trip needs a name before you can create it.</SectionNote>
          </FieldGroup.SectionFooter>
        </FieldGroup.Section>

        <TripDatesSection value={dates} onChange={setDates} />

        <FieldGroup.Section title="Tags">
          <NativeContent>
            <TagPicker selected={tags} onChange={setTags} />
          </NativeContent>
          <FieldGroup.SectionFooter>
            <SectionNote>The packing list is built from these.</SectionNote>
          </FieldGroup.SectionFooter>
        </FieldGroup.Section>
      </Form>
    </>
  );
}
