import { FieldGroup, Switch } from "@expo/ui";
import { useCallback } from "react";

import { MS_PER_DAY, formatDays, tripDays } from "@/domain/quantity";
import { DateField } from "./ui/date-field";
import { SectionNote } from "./ui/form";

/** Length a trip defaults to the moment dates are switched on. */
const DEFAULT_SPAN_DAYS = 3;

export type TripDates = { start: Date | null; end: Date | null };

/**
 * The Dates section of a trip form.
 *
 * Modelled on Calendar's event editor: a switch decides whether the trip has
 * dates at all, and the pickers only exist once it is on. That is what removes
 * the old placeholder problem — a date picker has to render *some* date, so an
 * unset one either showed today (implying the user picked today) or hid behind
 * a fake "Set a start date" button that looked nothing like the real control it
 * replaced.
 *
 * The end date can no longer precede the start. `minimumDate` clamps the
 * calendar, and moving the start forward past the end drags the end along by
 * the span the trip already had, rather than rejecting the edit with an error
 * the user then has to go and fix.
 */
export function TripDatesSection({
  value,
  onChange,
  note,
}: {
  value: TripDates;
  onChange: (next: TripDates) => void;
  /** Replaces the default footer, for screens that rescale on save. */
  note?: string;
}) {
  const { start, end } = value;
  const enabled = !!start && !!end;
  const days = tripDays(start?.getTime() ?? null, end?.getTime() ?? null);

  const setEnabled = useCallback(
    (on: boolean) => {
      if (!on) {
        onChange({ start: null, end: null });
        return;
      }
      const from = start ?? new Date();
      const to = end && end.getTime() >= from.getTime()
        ? end
        : new Date(from.getTime() + (DEFAULT_SPAN_DAYS - 1) * MS_PER_DAY);
      onChange({ start: from, end: to });
    },
    [start, end, onChange]
  );

  const setStart = useCallback(
    (next: Date) => {
      // Keep the trip the same length when the start slides forward, the way
      // Calendar moves an event's end with its start.
      const span = start && end ? end.getTime() - start.getTime() : 0;
      const nextEnd =
        end && end.getTime() >= next.getTime() ? end : new Date(next.getTime() + span);
      onChange({ start: next, end: nextEnd });
    },
    [start, end, onChange]
  );

  const setEnd = useCallback((next: Date) => onChange({ start, end: next }), [start, onChange]);

  return (
    <FieldGroup.Section title="Dates">
      <Switch label="Add dates" value={enabled} onValueChange={setEnabled} />
      {enabled ? (
        <>
          <DateField label="Start" value={start!} onChange={setStart} />
          <DateField label="End" value={end!} onChange={setEnd} minimumDate={start!} />
        </>
      ) : null}
      <FieldGroup.SectionFooter>
        <SectionNote>
          {note ??
            (days != null
              ? `${formatDays(days)} — per-day items scale to match.`
              : "Without dates, per-day items fall back to their fixed amount.")}
        </SectionNote>
      </FieldGroup.SectionFooter>
    </FieldGroup.Section>
  );
}
