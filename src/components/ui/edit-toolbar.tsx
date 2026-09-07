import { Button, Host, Row, Spacer, Text as NativeText } from "@expo/ui";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "@/components/theme-provider";
import { BOTTOM_TAB_INSET, HAIRLINE, SPACING } from "@/constants/theme";

/** Height of the bar itself, before safe-area and tab-bar clearance. */
const BAR_HEIGHT = 52;

/**
 * The bar a list shows while it is in edit mode.
 *
 * The buttons are `@expo/ui` — real `UIButton`s on iOS and Material buttons on
 * Android, so they get the platform's own press feedback, tint propagation, and
 * disabled treatment for free rather than a `Pressable` imitating all three.
 *
 * It floats over the list instead of shortening it, and sits above the native
 * tab bar. Callers pad their list content by `EDIT_TOOLBAR_CLEARANCE` so the
 * last row stays reachable underneath.
 *
 * `onArchive` is offered wherever it exists because every single-row delete in
 * this app says "archive it instead to keep it where it already is" — a bulk
 * mode that only offers the destructive half of that advice is worse than no
 * bulk mode.
 */
export function EditToolbar({
  count,
  allSelected,
  onSelectAll,
  onDelete,
  onArchive,
  deleteLabel = "Delete",
}: {
  count: number;
  allSelected: boolean;
  onSelectAll: () => void;
  onDelete: () => void;
  onArchive?: () => void;
  deleteLabel?: string;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const none = count === 0;

  return (
    <View
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        paddingBottom: insets.bottom + BOTTOM_TAB_INSET,
        backgroundColor: colors.bg,
      }}>
      {/* A hairline, not a border: the same alpha-of-the-text line the rows
          use, so the bar reads as part of the page rather than a panel laid on
          top of it. */}
      <View style={{ height: HAIRLINE, backgroundColor: colors.separator }} />
      <View style={{ height: BAR_HEIGHT, paddingHorizontal: SPACING.sm }}>
        <Host style={{ flex: 1 }} seedColor={colors.accent}>
          <Row alignment="center" spacing={SPACING.md}>
            <Button variant="text" onPress={onSelectAll}>
              <NativeText textStyle={{ fontSize: 16, color: colors.accent }}>
                {allSelected ? "Deselect All" : "Select All"}
              </NativeText>
            </Button>
            <Spacer flexible />
            {onArchive ? (
              <Button variant="text" onPress={onArchive} disabled={none}>
                <NativeText
                  textStyle={{ fontSize: 16, color: none ? colors.textFaint : colors.accent }}>
                  Archive
                </NativeText>
              </Button>
            ) : null}
            <Button variant="text" onPress={onDelete} disabled={none}>
              <NativeText
                textStyle={{
                  fontSize: 16,
                  color: none ? colors.textFaint : colors.danger,
                }}>
                {/* The count lives in the destructive label rather than in a
                    separate readout — it is the number that matters, and it
                    matters at the moment of pressing. */}
                {none ? deleteLabel : `${deleteLabel} (${count})`}
              </NativeText>
            </Button>
          </Row>
        </Host>
      </View>
    </View>
  );
}

/**
 * Extra bottom padding a list needs while the toolbar is up, on top of the
 * clearance it already leaves for the tab bar.
 */
export const EDIT_TOOLBAR_CLEARANCE = BAR_HEIGHT;
