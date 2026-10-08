import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";

import { TripDatesSection, type TripDates } from "@/components/trip-dates-section";
import { Form } from "@/components/ui/form";
import { HeaderButton } from "@/components/ui/header-button";
import { getTrip, updateTrip } from "@/db/queries/trips";
import { formatDays, tripDays } from "@/domain/quantity";

/**
 * Sets a trip's date range.
 *
 * A modal route rather than a dialog drawn inside the trip screen: it gets the
 * platform's own sheet presentation, and Save lands in a real navigation bar
 * instead of under the content. Saving reruns per-day scaling for every
 * quantity the user has not pinned by hand.
 */
export default function EditTripDatesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [dates, setDates] = useState<TripDates>({ start: null, end: null });
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!id) return;
      getTrip(id).then((trip) => {
        setDates({
          start: trip?.start_date ? new Date(trip.start_date) : null,
          end: trip?.end_date ? new Date(trip.end_date) : null,
        });
        setLoaded(true);
      });
    }, [id])
  );

  const days = tripDays(dates.start?.getTime() ?? null, dates.end?.getTime() ?? null);

  const save = async () => {
    if (!id) return;
    setSaving(true);
    try {
      await updateTrip(id, {
        start_date: dates.start?.getTime() ?? null,
        end_date: dates.end?.getTime() ?? null,
      });
      router.back();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Stack.Screen
        options={{
          headerLeft: () => <HeaderButton label="Cancel" onPress={() => router.back()} />,
          headerRight: () => (
            <HeaderButton label="Save" prominent disabled={saving || !loaded} onPress={save} />
          ),
        }}
      />
      {/* The switch inside the section seeds itself from `dates`, so the form
          must not mount until the trip has actually been read. */}
      {loaded ? (
        <Form>
          <TripDatesSection
            value={dates}
            onChange={setDates}
            note={
              days != null
                ? `${formatDays(days)}. Per-day items rescale to match; quantities you set by hand stay as they are.`
                : "Without dates, per-day items fall back to their fixed amount."
            }
          />
        </Form>
      ) : (
        <Form />
      )}
    </>
  );
}
