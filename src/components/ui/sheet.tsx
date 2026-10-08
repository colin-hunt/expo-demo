import { Modal, Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "@/components/theme-provider";
import { HAIRLINE, RADIUS, SPACING } from "@/constants/theme";
import { HeaderButton } from "./header-button";
import { KeyboardAvoider } from "./keyboard-avoider";
import { Text } from "./text";

/**
 * A sheet that slides up from the bottom, with its actions in its own header.
 *
 * The header is the point. Every one of these used to end in a stack of
 * buttons under its content, so the confirm action sat below a list that could
 * scroll and below a keyboard that could cover it. Cancel on the left and the
 * commit action on the right, pinned at the top, is where a modal's actions go
 * on both platforms.
 *
 * `@expo/ui`'s `BottomSheet` is the right tool for a sheet of native rows — see
 * the trip menu. This one exists for the sheets whose content is React Native
 * (a search field, a virtualized list, the tag picker), which would otherwise
 * have to be bridged into a native tree through `RNHostView` for no gain.
 */
export function Sheet({
  visible,
  title,
  onClose,
  confirmLabel,
  onConfirm,
  confirmDisabled,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  confirmLabel?: string;
  onConfirm?: () => void;
  confirmDisabled?: boolean;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoider style={{ backgroundColor: "rgba(0,0,0,0.35)", justifyContent: "flex-end" }}>
        <View
          style={{
            backgroundColor: colors.bg,
            borderTopLeftRadius: RADIUS.lg + 4,
            borderTopRightRadius: RADIUS.lg + 4,
            paddingBottom: insets.bottom + SPACING.md,
            maxHeight: "88%",
            overflow: "hidden",
          }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: SPACING.lg,
              paddingVertical: SPACING.md,
              gap: SPACING.md,
            }}>
            <View style={{ flex: 1, alignItems: "flex-start" }}>
              <HeaderButton label="Cancel" onPress={onClose} />
            </View>
            <Text variant="label" numberOfLines={1}>
              {title}
            </Text>
            <View style={{ flex: 1, alignItems: "flex-end" }}>
              {confirmLabel && onConfirm ? (
                <HeaderButton
                  label={confirmLabel}
                  prominent
                  disabled={confirmDisabled}
                  onPress={onConfirm}
                />
              ) : null}
            </View>
          </View>
          <View style={{ height: HAIRLINE, backgroundColor: colors.separator }} />
          <View style={{ paddingTop: SPACING.md }}>{children}</View>
        </View>
      </KeyboardAvoider>
    </Modal>
  );
}

/** Whether the platform can show the sheet's own drag-to-dismiss affordance. */
export const SHEET_IS_NATIVE_MODAL = Platform.OS !== "web";
