/**
 * A date row inside a native form section.
 *
 * The value is never null: a `DateField` is only rendered once the screen has
 * a date to show, and the decision of whether the trip has dates at all is made
 * by a switch above it. That is what removes the old placeholder state, where
 * a picker had to display today's date while meaning "unset".
 *
 * Drop it directly inside a `FieldGroup.Section` — on iOS it renders as a bare
 * SwiftUI row, so it must not be wrapped in anything.
 */
export type DateFieldProps = {
  label: string;
  value: Date;
  onChange: (date: Date) => void;
  /** Clamps the calendar, so an end date cannot precede its start. */
  minimumDate?: Date;
};
