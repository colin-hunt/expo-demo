import React, { useState } from "react";
import { View, Pressable, Platform, Modal } from "react-native";
import DateTimePicker, { type DateTimePickerEvent } from "@react-native-community/datetimepicker";
import { useTheme } from "@/components/theme-provider";
import { Text } from "./text";
import { Button } from "./button";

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
  const [show, setShow] = useState(false);
  const { colors, radius, spacing } = useTheme();

  if (Platform.OS === "web") {
    return <WebDatePicker label={label} value={value} onChange={onChange} placeholder={placeholder} error={error} />;
  }

  const handleChange = (_: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === "android") setShow(false);
    if (selected !== undefined) onChange(selected);
  };

  const displayValue = value
    ? value.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })
    : null;

  return (
    <View style={{ gap: spacing.xs }}>
      {label && <Text variant="label" muted>{label}</Text>}
      <Pressable
        onPress={() => setShow(true)}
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
        <Text style={{ color: displayValue ? colors.text : colors.textMuted, fontSize: 16 }}>
          {displayValue ?? placeholder}
        </Text>
      </Pressable>
      {error && <Text variant="caption" color={colors.danger}>{error}</Text>}

      {Platform.OS === "ios" && (
        <Modal visible={show} transparent animationType="slide">
          <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)" }} onPress={() => setShow(false)} />
          <View style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: radius.lg,
            borderTopRightRadius: radius.lg,
            paddingHorizontal: spacing.lg,
            paddingBottom: spacing.xxl,
            paddingTop: spacing.md,
            gap: spacing.md,
          }}>
            <DateTimePicker
              value={value ?? new Date()}
              mode="date"
              display="spinner"
              onChange={handleChange}
              textColor={colors.text}
              style={{ width: "100%" }}
            />
            <View style={{ flexDirection: "row", gap: spacing.md }}>
              <View style={{ flex: 1 }}>
                <Button title="Clear" variant="secondary" onPress={() => { onChange(null); setShow(false); }} />
              </View>
              <View style={{ flex: 1 }}>
                <Button title="Done" onPress={() => setShow(false)} />
              </View>
            </View>
          </View>
        </Modal>
      )}

      {Platform.OS === "android" && show && (
        <DateTimePicker
          value={value ?? new Date()}
          mode="date"
          display="default"
          onChange={handleChange}
        />
      )}
    </View>
  );
}
