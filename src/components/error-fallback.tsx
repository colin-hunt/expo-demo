import { View } from "react-native";

import { useTheme } from "@/components/theme-provider";
import { EmptyState } from "@/components/ui/empty-state";

/**
 * Shown in place of the tabs when a screen throws while rendering. The error
 * itself has already been recorded by `ObserveErrorBoundary`.
 */
export function ErrorFallback({ resetError }: { resetError: () => void }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ flex: 1, justifyContent: "center", padding: spacing.lg, backgroundColor: colors.bg }}>
      <EmptyState
        emoji="🧳"
        title="Something went wrong"
        body="Your trips and items are safe. Try again to reload the app."
        actionLabel="Try again"
        onAction={resetError}
      />
    </View>
  );
}
