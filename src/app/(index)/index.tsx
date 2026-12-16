import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { View } from "react-native";

import { ReleaseNote } from "@/components/release-note";
import { useTheme } from "@/components/theme-provider";
import { EmptyState } from "@/components/ui/empty-state";
import { HeaderActions } from "@/components/ui/header-button";
import { ListScreen } from "@/components/ui/list-screen";
import { ROW_HEIGHT, Row, SectionHeader } from "@/components/ui/row";
import { Text } from "@/components/ui/text";
import { RADIUS } from "@/constants/theme";
import { listTrips } from "@/db/queries/trips";
import type { TripWithTags } from "@/db/types";
import { formatDays, tripDays } from "@/domain/quantity";
import { useMarkInteractive } from "@/hooks/use-mark-interactive";

function fmtDateRange(start: number | null, end: number | null) {
  if (!start && !end) return "";
  const f = (n: number) =>
    new Date(n).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  if (start && end) return `${f(start)} – ${f(end)}`;
  return f((start ?? end)!);
}

/**
 * Active and completed trips are one list with headings in it rather than two
 * lists, so the whole screen scrolls as a single virtualized run.
 */
type Entry =
  | { kind: "header"; key: string; title: string; detail: string }
  | { kind: "trip"; key: string; trip: TripWithTags; last: boolean };

export default function TripsIndex() {
  const router = useRouter();
  const [trips, setTrips] = useState<TripWithTags[]>([]);
  const [loaded, setLoaded] = useState(false);

  useFocusEffect(
    useCallback(() => {
      listTrips()
        .then(setTrips)
        .finally(() => setLoaded(true));
    }, [])
  );

  useMarkInteractive(loaded);

  const entries = useMemo<Entry[]>(() => {
    const active = trips.filter((t) => !t.completed_at);
    const completed = trips
      .filter((t) => t.completed_at)
      .sort((a, b) => (b.completed_at ?? 0) - (a.completed_at ?? 0));

    const out: Entry[] = [];
    for (const [title, group] of [
      ["Active", active],
      ["Completed", completed],
    ] as const) {
      if (group.length === 0) continue;
      out.push({ kind: "header", key: `h-${title}`, title, detail: String(group.length) });
      group.forEach((trip, i) => {
        out.push({ kind: "trip", key: trip.id, trip, last: i === group.length - 1 });
      });
    }
    return out;
  }, [trips]);

  return (
    <>
      <HeaderActions
        placement="right"
        actions={[
          {
            label: "New trip",
            icon: { ios: "plus", android: "add" },
            onPress: () => router.push("/trips/new"),
          },
        ]}
      />
      <ListScreen
        data={entries}
        estimatedItemSize={ROW_HEIGHT}
        keyExtractor={(entry) => entry.key}
        ListHeaderComponent={<ReleaseNote />}
        renderItem={({ item }) =>
          item.kind === "header" ? (
            <SectionHeader title={item.title} detail={item.detail} />
          ) : (
            <TripRow
              trip={item.trip}
              last={item.last}
              onPress={() => router.push(`/trips/${item.trip.id}`)}
            />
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

function TripRow({
  trip,
  onPress,
  last,
}: {
  trip: TripWithTags;
  onPress: () => void;
  last: boolean;
}) {
  const range = fmtDateRange(trip.start_date, trip.end_date);
  // Same count as the trip screen's header; null unless both dates are set.
  const length = formatDays(tripDays(trip.start_date, trip.end_date));
  const tags = trip.tags.map((t) => t.display_name).join(", ");
  const subtitle = [range, length, tags].filter(Boolean).join(" · ");

  return (
    <Row
      title={trip.name}
      subtitle={subtitle || "No dates or tags yet"}
      accessory={trip.total > 0 ? <PackedMeter packed={trip.packed} total={trip.total} /> : undefined}
      // Forced on: the row pushes a screen, and `Row` otherwise drops the
      // chevron whenever an accessory is present. That default is right for a
      // stepper or a switch, which the row's tap does not lead past — but this
      // meter is a read-out, not a control.
      chevron
      onPress={onPress}
      last={last}
      dimmed={!!trip.completed_at}
    />
  );
}

/**
 * How far along a trip's packing is.
 *
 * A short bar with the count under it, rather than a bare "4/12". The bar is
 * the thing that reads at a glance while scrolling; the numbers are there for
 * when the glance is not enough.
 */
function PackedMeter({ packed, total }: { packed: number; total: number }) {
  const { colors } = useTheme();
  const done = total > 0 && packed >= total;
  const fraction = total > 0 ? Math.min(1, packed / total) : 0;

  return (
    <View style={{ alignItems: "flex-end", gap: 5, minWidth: 46 }}>
      <Text
        variant="caption"
        color={done ? colors.accent : colors.textFaint}
        style={{ fontWeight: "600", fontVariant: ["tabular-nums"] }}>
        {packed}/{total}
      </Text>
      <View
        style={{
          width: 40,
          height: 3,
          borderRadius: RADIUS.pill,
          backgroundColor: colors.fill,
          overflow: "hidden",
        }}>
        <View
          style={{
            width: `${fraction * 100}%`,
            height: "100%",
            borderRadius: RADIUS.pill,
            backgroundColor: done ? colors.accent : colors.textMuted,
          }}
        />
      </View>
    </View>
  );
}
