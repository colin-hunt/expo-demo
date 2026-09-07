import { DatePicker } from "@expo/ui/swift-ui";
import { datePickerStyle } from "@expo/ui/swift-ui/modifiers";

import type { DateFieldProps } from "./date-field.types";

/**
 * A date row in a native form, on iOS.
 *
 * This is a bare SwiftUI `DatePicker` in `.compact` style, dropped straight
 * into the enclosing `Section`. SwiftUI draws it the way Calendar and Reminders
 * do — the label on the left, a tappable date pill on the right, a calendar
 * popover over it — because it *is* that control.
 *
 * What it replaces was three nested hosts: an `RNHostView` inside the SwiftUI
 * form, holding a React Native `View` with its own border and label, holding
 * `@expo/ui`'s community drop-in, which opens a fourth `Host` of its own. Each
 * layer added its own padding and its own outline, and the label ended up
 * stacked above a boxed control that already had a label. Hence "really
 * strange". There is no wrapper here at all.
 */
export function DateField({ label, value, onChange, minimumDate }: DateFieldProps) {
  return (
    <DatePicker
      title={label}
      selection={value}
      displayedComponents={["date"]}
      range={minimumDate ? { start: minimumDate } : undefined}
      onDateChange={onChange}
      modifiers={[datePickerStyle("compact")]}
    />
  );
}
