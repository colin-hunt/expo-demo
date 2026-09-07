import Swipeable from "react-native-gesture-handler/ReanimatedSwipeable";
import { Platform, Pressable, View } from "react-native";

import { useTheme } from "@/components/theme-provider";
import { Text } from "./text";

/**
 * Wraps a list row so it can be swiped away.
 *
 * On web there is nothing to swipe, so the row is handed back untouched and the
 * detail screen's Delete row is the way through. `onDelete` is expected to have
 * already confirmed with the user — this only reveals the action.
 */
export function SwipeToDelete({
  children,
  onDelete,
  label = "Delete",
}: {
  children: React.ReactNode;
  onDelete: () => void;
  label?: string;
}) {
  const { colors, spacing } = useTheme();

  if (Platform.OS === "web") {
    return <>{children}</>;
  }

  return (
    <Swipeable
      friction={2}
      rightThreshold={40}
      renderRightActions={() => (
        <Pressable
          onPress={onDelete}
          style={{
            backgroundColor: colors.danger,
            justifyContent: "center",
            alignItems: "center",
            paddingHorizontal: spacing.xl,
          }}
        >
          <Text variant="label" color={colors.accentText}>
            {label}
          </Text>
        </Pressable>
      )}
    >
      <View style={{ backgroundColor: colors.surface }}>{children}</View>
    </Swipeable>
  );
}
