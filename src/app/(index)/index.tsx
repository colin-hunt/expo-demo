import { useCallback, useState } from "react";
import { View, Pressable } from "react-native";
import { useFocusEffect, useRouter, Stack } from "expo-router";
import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { Row, RowGroup } from "@/components/ui/row";
import { EmptyState } from "@/components/ui/empty-state";
import { useTheme } from "@/components/theme-provider";
import { listTrips } from "@/db/queries/trips";
import type { TripWithTags } from "@/db/types";
import { useMarkInteractive } from "@/hooks/use-mark-interactive";

function fmtDateRange(start: number | null, end: number | null) {
  if (!start && !end) return "";
  const f = (n: number) => new Date(n).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  if (start && end) return `${f(start)} – ${f(end)}`;
  if (start) return f(start);
  if (end) return f(end);
  return "";
}

export default function TripsIndex() {
  const router = useRouter();
  const { spacing, colors } = useTheme();
  const [trips, setTrips] = useState<TripWithTags[]>([]);

  const [loaded, setLoaded] = useState(false);

  useFocusEffect(useCallback(() => {
    listTrips().then(setTrips).finally(() => setLoaded(true));
  }, []));

  useMarkInteractive(loaded);

  const active = trips.filter((t) => !t.completed_at);
  const completed = trips.filter((t) => t.completed_at).sort((a, b) => (b.completed_at ?? 0) - (a.completed_at ?? 0));

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable onPress={() => router.push("/trips/new")} hitSlop={8}>
              <Text variant="label" color={colors.accent}>New</Text>
            </Pressable>
          ),
        }}
      />
      <Screen>
        {trips.length === 0 ? (
          <EmptyState
            emoji="🧳"
            title="No trips yet"
            body="Create your first trip — pick a few tags and we'll suggest what to pack."
            actionLabel="New Trip"
            onAction={() => router.push("/trips/new")}
          />
        ) : (
          <View style={{ gap: spacing.lg }}>
            {active.length > 0 && (
              <RowGroup title="Active">
                {active.map((t, i) => (
                  <TripRow key={t.id} trip={t} last={i === active.length - 1} onPress={() => router.push(`/trips/${t.id}`)} />
                ))}
              </RowGroup>
            )}
            {completed.length > 0 && (
              <RowGroup title="Completed">
                {completed.map((t, i) => (
                  <TripRow key={t.id} trip={t} last={i === completed.length - 1} onPress={() => router.push(`/trips/${t.id}`)} />
                ))}
              </RowGroup>
            )}
          </View>
        )}
      </Screen>
    </>
  );
}

function TripRow({ trip, onPress, last }: { trip: TripWithTags; onPress: () => void; last: boolean }) {
  const range = fmtDateRange(trip.start_date, trip.end_date);
  const tags = trip.tags.map((t) => t.display_name).join(", ");
  const subtitle = [range, tags].filter(Boolean).join(" · ");

  return (
    <Row
      title={trip.name}
      subtitle={subtitle || undefined}
      value={trip.total > 0 ? `${trip.packed}/${trip.total}` : undefined}
      onPress={onPress}
      last={last}
    />
  );
}
