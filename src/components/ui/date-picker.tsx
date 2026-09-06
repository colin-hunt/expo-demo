import { DateTimePicker } from "@expo/ui/community/datetime-picker";
import React from "react";
import { View, Pressable, Platform } from "react-native";

import { useTheme } from "@/components/theme-provider";
import { Text } from "./text";

/**
 * A date field.
 *
 * On iOS and Android this is `@expo/ui`'s drop-in `DateTimePicker`, which is a
 * SwiftUI `DatePicker` and a Material 3 date picker respectively — the same
 * control the platform's own apps use, and one fewer native dependency than
 * `@react-native-community/datetimepicker`. The drop-in has no web
 * implementation (it renders null), so web keeps a native `<input type="date">`.
 */

export interface DatePickerProps {
  label?: string;
  value: Date | null;
  onChange: (date: Date | null) => void;
  placeholder?: string;
  error?: string;
}

function WebDatePicker({ label, value, onChange, placeholder = "Select date", error }: DatePickerProps) {
  const { colors, radius, spacing } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      {label && <Text variant="label" muted>{label}</Text>}
      {React.createElement("input", {
        type: "date",
        value: value ? value.toISOString().split("T")[0] : "",
        onChange: (e: any) => {
          onChange(e.target.value ? new Date(e.target.value + "T12:00:00") : null);
        },
        placeholder,
        style: {
          backgroundColor: colors.surface,
          color: colors.text,
          borderRadius: radius.md,
          border: `1px solid ${error ? colors.danger : colors.border}`,
          paddingLeft: spacing.md,
          paddingRight: spacing.md,
          paddingTop: spacing.md,
          paddingBottom: spacing.md,
          fontSize: 16,
          minHeight: 44,
          width: "100%",
          cursor: "pointer",
          outline: "none",
          boxSizing: "border-box",
        },
      })}
      {error && <Text variant="caption" color={colors.danger}>{error}</Text>}
    </View>
  );
}

export function DatePicker({ label, value, onChange, placeholder = "Select date", error }: DatePickerProps) {
  const { colors, radius, spacing } = useTheme();

  if (Platform.OS === "web") {
    return <WebDatePicker label={label} value={value} onChange={onChange} placeholder={placeholder} error={error} />;
  }

  return (
    <View style={{ gap: spacing.xs }}>
      {label && <Text variant="label" muted>{label}</Text>}

      {value ? (
        // `compact` on iOS is the tappable pill that opens a calendar popover;
        // Android falls through to the Material dialog. Either way the control
        // draws its own value, so there is nothing to render beside it.
        <View
          style={{
            backgroundColor: colors.surface,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: error ? colors.danger : colors.border,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm,
            minHeight: 44,
            justifyContent: "center",
          }}
        >
          <DateTimePicker
            value={value}
            mode="date"
            display="compact"
            accentColor={colors.accent}
            onValueChange={(_event, date) => onChange(date)}
          />
        </View>
      ) : (
        // The picker needs a date to show. Until there is one, offer to make one
        // rather than display today and imply it was chosen.
        <Pressable
          onPress={() => onChange(new Date())}
          style={({ pressed }) => ({
            backgroundColor: colors.surface,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: error ? colors.danger : colors.border,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.md,
            minHeight: 44,
            justifyContent: "center",
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Text style={{ color: colors.textMuted, fontSize: 16 }}>{placeholder}</Text>
        </Pressable>
      )}

      {value ? (
        <Pressable onPress={() => onChange(null)} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
          <Text variant="caption" color={colors.accent}>Clear</Text>
        </Pressable>
      ) : null}

      {error && <Text variant="caption" color={colors.danger}>{error}</Text>}
    </View>
  );
}
