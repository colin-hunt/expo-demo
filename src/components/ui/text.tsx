import { Text as RNText, type TextProps, type TextStyle } from "react-native";
import { useTheme } from "@/components/theme-provider";

type Variant = "title" | "heading" | "body" | "caption" | "label";

const variantStyles: Record<Variant, TextStyle> = {
  title:   { fontSize: 28, fontWeight: "700" },
  heading: { fontSize: 20, fontWeight: "600" },
  body:    { fontSize: 16, fontWeight: "400" },
  caption: { fontSize: 13, fontWeight: "400" },
  label:   { fontSize: 14, fontWeight: "600" },
};

export function Text({
  variant = "body",
  muted,
  color,
  style,
  ...rest
}: TextProps & { variant?: Variant; muted?: boolean; color?: string }) {
  const { colors } = useTheme();
  return (
    <RNText
      {...rest}
      style={[
        variantStyles[variant],
        { color: color ?? (muted ? colors.textMuted : colors.text) },
        style,
      ]}
    />
  );
}
