import { Text as RNText, type TextProps, type TextStyle } from "react-native";

import { useTheme } from "@/components/theme-provider";
import { TYPE } from "@/constants/theme";

type Variant = keyof typeof TYPE;

export function Text({
  variant = "body",
  muted,
  faint,
  color,
  style,
  ...rest
}: TextProps & {
  variant?: Variant;
  muted?: boolean;
  /** A third tier below `muted`, for values and metadata. */
  faint?: boolean;
  color?: string;
}) {
  const { colors } = useTheme();
  const resolved =
    color ?? (faint ? colors.textFaint : muted ? colors.textMuted : colors.text);

  return (
    <RNText {...rest} style={[TYPE[variant] as TextStyle, { color: resolved }, style]} />
  );
}
