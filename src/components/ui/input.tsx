import { TextInput, type TextInputProps, View } from "react-native";
import { useTheme } from "@/components/theme-provider";
import { Text } from "./text";

export function Input({ label, error, style, ...rest }: TextInputProps & { label?: string; error?: string }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      {label && <Text variant="label" muted>{label}</Text>}
      <TextInput
        placeholderTextColor={colors.textMuted}
        {...rest}
        style={[
          {
            backgroundColor: colors.surface,
            color: colors.text,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: error ? colors.danger : colors.border,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.md,
            fontSize: 16,
            minHeight: 44,
          },
          style as any,
        ]}
      />
      {error && <Text variant="caption" color={colors.danger}>{error}</Text>}
    </View>
  );
}
