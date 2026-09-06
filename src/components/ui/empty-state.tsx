import { View } from "react-native";
import { useTheme } from "@/components/theme-provider";
import { Text } from "./text";
import { Button } from "./button";

export function EmptyState({
  title,
  body,
  actionLabel,
  onAction,
  emoji,
}: {
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
  emoji?: string;
}) {
  const { spacing } = useTheme();
  return (
    <View style={{ alignItems: "center", paddingVertical: spacing.xxl, gap: spacing.md }}>
      {emoji && <Text style={{ fontSize: 48 }}>{emoji}</Text>}
      <Text variant="heading">{title}</Text>
      {body && <Text muted style={{ textAlign: "center", maxWidth: 320 }}>{body}</Text>}
      {actionLabel && onAction && (
        <Button title={actionLabel} onPress={onAction} style={{ marginTop: spacing.md }} />
      )}
    </View>
  );
}
