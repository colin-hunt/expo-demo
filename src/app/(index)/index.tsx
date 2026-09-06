import { useCallback, useState } from "react";
import { View, Pressable } from "react-native";
import { useFocusEffect, useRouter, Stack } from "expo-router";
import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { Card } from "@/components/ui/card";
import { TagChipRow } from "@/components/tag-chip";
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
            <Pressable onPress={() => router.push("/trips/new")} style={{ paddingHorizontal: 12 }}>
              <Text variant="label" color={colors.accent}>+ New</Text>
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
              <Section title="Active">
                {active.map((t) => <TripCard key={t.id} trip={t} onPress={() => router.push(`/trips/${t.id}`)} />)}
              </Section>
            )}
            {completed.length > 0 && (
              <Section title="Completed">
                {completed.map((t) => <TripCard key={t.id} trip={t} onPress={() => router.push(`/trips/${t.id}`)} />)}
              </Section>
            )}
          </View>
        )}
      </Screen>
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="label" muted style={{ textTransform: "uppercase", letterSpacing: 1 }}>{title}</Text>
      <View style={{ gap: spacing.sm }}>{children}</View>
    </View>
  );
}

function TripCard({ trip, onPress }: { trip: TripWithTags; onPress: () => void }) {
  const { spacing } = useTheme();
  const range = fmtDateRange(trip.start_date, trip.end_date);
  return (
    <Card onPress={onPress}>
      <View style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text variant="heading" style={{ flex: 1 }}>{trip.name}</Text>
          <Text variant="caption" muted>{trip.packed}/{trip.total} packed</Text>
        </View>
        {range && <Text variant="caption" muted>{range}</Text>}
        {trip.tags.length > 0 && <TagChipRow tags={trip.tags} max={4} small />}
      </View>
    </Card>
  );
}
