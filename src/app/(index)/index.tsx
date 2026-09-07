import { useFocusEffect, useRouter, Stack } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, View } from "react-native";

import { useTheme } from "@/components/theme-provider";
import { EmptyState } from "@/components/ui/empty-state";
import { ListScreen } from "@/components/ui/list-screen";
import { Row, RowGroup } from "@/components/ui/row";
import { Text } from "@/components/ui/text";
import { listTrips } from "@/db/queries/trips";
import type { TripWithTags } from "@/db/types";
import { useMarkInteractive } from "@/hooks/use-mark-interactive";

/** Row height LegendList assumes before it has measured one. */
const ESTIMATED_ROW = 64;

function fmtDateRange(start: number | null, end: number | null) {
  if (!start && !end) return "";
  const f = (n: number) => new Date(n).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  if (start && end) return `${f(start)} – ${f(end)}`;
  if (start) return f(start);
  if (end) return f(end);
  return "";
}

/**
 * Active and completed trips are one list with headings in it rather than two
 * lists, so the whole screen scrolls as a single virtualized run.
 */
type ListEntry =
  | { kind: "header"; key: string; title: string }
  | { kind: "trip"; key: string; trip: TripWithTags; first: boolean; last: boolean };

export default function TripsIndex() {
  const router = useRouter();
  const { colors } = useTheme();
  const [trips, setTrips] = useState<TripWithTags[]>([]);
  const [loaded, setLoaded] = useState(false);

  useFocusEffect(useCallback(() => {
    listTrips().then(setTrips).finally(() => setLoaded(true));
  }, []));

  useMarkInteractive(loaded);

  const entries = useMemo<ListEntry[]>(() => {
    const active = trips.filter((t) => !t.completed_at);
    const completed = trips
      .filter((t) => t.completed_at)
      .sort((a, b) => (b.completed_at ?? 0) - (a.completed_at ?? 0));

    const out: ListEntry[] = [];
    for (const [title, group] of [["Active", active], ["Completed", completed]] as const) {
      if (group.length === 0) continue;
      out.push({ kind: "header", key: `h-${title}`, title });
      group.forEach((trip, i) => {
        out.push({ kind: "trip", key: trip.id, trip, first: i === 0, last: i === group.length - 1 });
      });
    }
    return out;
  }, [trips]);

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
      <ListScreen
        data={entries}
        estimatedItemSize={ESTIMATED_ROW}
        keyExtractor={(entry) => entry.key}
        renderItem={({ item }) =>
          item.kind === "header" ? (
            <SectionHeading title={item.title} />
          ) : (
            <RowGroup first={item.first} last={item.last}>
              <TripRow
                trip={item.trip}
                last={item.last}
                onPress={() => router.push(`/trips/${item.trip.id}`)}
              />
            </RowGroup>
          )
        }
        ListEmptyComponent={
          loaded ? (
            <EmptyState
              emoji="🧳"
              title="No trips yet"
              body="Create your first trip — pick a few tags and we'll suggest what to pack."
              actionLabel="New Trip"
              onAction={() => router.push("/trips/new")}
            />
          ) : null
        }
      />
    </>
  );
}

function SectionHeading({ title }: { title: string }) {
  const { spacing } = useTheme();
  return (
    <View style={{ paddingTop: spacing.lg, paddingBottom: spacing.xs, paddingHorizontal: spacing.xs }}>
      <Text variant="caption" muted style={{ textTransform: "uppercase", letterSpacing: 1 }}>
        {title}
      </Text>
    </View>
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
