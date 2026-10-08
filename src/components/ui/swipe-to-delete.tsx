import { Platform, Pressable, View } from "react-native";
import Swipeable from "react-native-gesture-handler/ReanimatedSwipeable";

import { useTheme } from "@/components/theme-provider";
import { SPACING } from "@/constants/theme";
import { Icon } from "./icon";

/** Width of the revealed action. Matches the width iOS reveals for one action. */
const ACTION_WIDTH = 80;

/**
 * Wraps a list row so it can be swiped away.
 *
 * A trash symbol rather than the word "Delete": the row underneath is only
 * `ACTION_WIDTH` wide and the glyph is what iOS itself reveals. `overshootRight`
 * is off so the action cannot be dragged past its own width, which is what made
 * the old red panel stretch across half the row.
 *
 * On web there is nothing to swipe, so the row is handed back untouched and the
 * detail screen's Delete row is the way through. `onDelete` is expected to have
 * already confirmed with the user — this only reveals the action.
 */
export function SwipeToDelete({
  children,
  onDelete,
  /** Turns the gesture off without changing the row's layout. */
  disabled,
}: {
  children: React.ReactNode;
  onDelete: () => void;
  disabled?: boolean;
}) {
  const { colors } = useTheme();

  if (Platform.OS === "web" || disabled) {
    return <>{children}</>;
  }

  return (
    <Swipeable
      friction={1.6}
      rightThreshold={36}
      overshootRight={false}
      renderRightActions={() => (
        <Pressable
          onPress={onDelete}
          accessibilityRole="button"
          accessibilityLabel="Delete"
          style={({ pressed }) => ({
            width: ACTION_WIDTH,
            backgroundColor: colors.danger,
            justifyContent: "center",
            alignItems: "center",
            paddingHorizontal: SPACING.md,
            opacity: pressed ? 0.8 : 1,
          })}>
          <Icon ios="trash" android="delete" size={20} color={colors.accentText} weight="medium" />
        </Pressable>
      )}>
      {/* The row is transparent so it can sit on the page, but the swipe needs
          something opaque behind it or the red action shows through as it
          slides. */}
      <View style={{ backgroundColor: colors.bg }}>{children}</View>
    </Swipeable>
  );
}
