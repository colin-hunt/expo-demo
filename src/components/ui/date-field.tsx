import { DateTimePicker } from "@expo/ui/community/datetime-picker";
import React, { useState } from "react";
import { Platform, Pressable, View } from "react-native";

import { useTheme } from "@/components/theme-provider";
import { RADIUS, SPACING } from "@/constants/theme";
import type { DateFieldProps } from "./date-field.types";
import { NativeContent } from "./form";
import { Icon } from "./icon";
import { Text } from "./text";

/**
 * A date row in a native form, on Android and web.
 *
 * iOS has its own file, where the SwiftUI `DatePicker` is a form row on its
 * own. Neither of the other platforms has an inline equivalent that fits in a
 * row: Android's Material picker is a dialog, and the web has an `<input>`. So
 * both draw the row themselves and open the platform's control from it.
 *
 * The row is React Native, so it enters the native form tree through
 * `NativeContent` — the same bridge the tag chips and colour swatches use.
 */
export function DateField({ label, value, onChange, minimumDate }: DateFieldProps) {
  return (
    <NativeContent>
      {Platform.OS === "web" ? (
        <WebDateRow label={label} value={value} onChange={onChange} minimumDate={minimumDate} />
      ) : (
        <DialogDateRow label={label} value={value} onChange={onChange} minimumDate={minimumDate} />
      )}
    </NativeContent>
  );
}

function fmt(date: Date) {
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/** Android: a row that opens the Material 3 date dialog. */
function DialogDateRow({ label, value, onChange, minimumDate }: DateFieldProps) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);

  return (
    <View>
      {/* The vertical padding is on the `Pressable`, not the wrapper, so the
          whole row — not just its middle band — opens the dialog. */}
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${fmt(value)}`}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: SPACING.sm,
          minHeight: 40,
          paddingVertical: SPACING.xs,
          opacity: pressed ? 0.6 : 1,
        })}>
        <Text>{label}</Text>
        <View style={{ flex: 1 }} />
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: SPACING.xs,
            backgroundColor: colors.fill,
            borderRadius: RADIUS.sm,
            paddingHorizontal: SPACING.sm,
            paddingVertical: 6,
          }}>
          <Text variant="subtitle">{fmt(value)}</Text>
          <Icon ios="calendar" android="calendar_month" size={14} color={colors.textFaint} />
        </View>
      </Pressable>

      {/* The dialog opens on mount and has to be unmounted in response to
          either outcome, so it is only rendered while it is wanted. */}
      {open ? (
        <DateTimePicker
          value={value}
          mode="date"
          presentation="dialog"
          minimumDate={minimumDate}
          accentColor={colors.accent}
          onValueChange={(_event, date) => {
            setOpen(false);
            onChange(date);
          }}
          onDismiss={() => setOpen(false)}
        />
      ) : null}
    </View>
  );
}

/** Web: the browser's own date input, filled rather than outlined. */
function WebDateRow({ label, value, onChange, minimumDate }: DateFieldProps) {
  const { colors } = useTheme();

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: SPACING.sm,
        paddingVertical: SPACING.xs,
        minHeight: 40,
      }}>
      <Text>{label}</Text>
      <View style={{ flex: 1 }} />
      {React.createElement("input", {
        type: "date",
        value: toInputValue(value),
        min: minimumDate ? toInputValue(minimumDate) : undefined,
        onChange: (event: any) => {
          if (event.target.value) onChange(new Date(`${event.target.value}T12:00:00`));
        },
        style: {
          backgroundColor: colors.fill,
          color: colors.text,
          borderRadius: RADIUS.sm,
          border: "none",
          padding: "6px 10px",
          fontSize: 15,
          fontFamily: "inherit",
          outline: "none",
        },
      })}
    </View>
  );
}

/**
 * `<input type="date">` wants a local `YYYY-MM-DD`. `toISOString` would convert
 * to UTC first and shift the date by a day either side of midnight.
 */
function toInputValue(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
