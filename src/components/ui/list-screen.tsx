import { LegendList, type LegendListProps } from "@legendapp/list/react-native";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "@/components/theme-provider";
import { BOTTOM_TAB_INSET } from "@/constants/theme";

/**
 * A screen whose whole content is one list.
 *
 * The list owns the scrolling — it is not inside `Screen`, because a
 * virtualized list nested in a scroll view has nothing to virtualize against
 * and renders every row. Anything that belongs above the rows goes in
 * `ListHeaderComponent` so it scrolls with them and still gets recycled out.
 */
export function ListScreen<ItemT>({
  contentContainerStyle,
  extraBottomInset = 0,
  ...props
}: LegendListProps<ItemT> & {
  /** Room for something floating over the list, such as the edit toolbar. */
  extraBottomInset?: number;
}) {
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <LegendList
        {...props}
        // Content is inset to clear the floating tab bar rather than the list
        // being laid out above it, so rows pass under the bar as they scroll.
        contentContainerStyle={[
          {
            // No horizontal padding: rows run edge to edge and inset their own
            // hairlines, the way a native table view does. Padding here would
            // put a gutter of background on both sides of every separator.
            paddingTop: spacing.sm,
            paddingBottom: insets.bottom + BOTTOM_TAB_INSET + spacing.xl + extraBottomInset,
          },
          contentContainerStyle,
        ]}
        keyboardShouldPersistTaps="handled"
        // The large title and the search bar live in the native header, which
        // draws over the scroll view. Without this the first rows start
        // underneath them.
        contentInsetAdjustmentBehavior="automatic"
      />
    </View>
  );
}
