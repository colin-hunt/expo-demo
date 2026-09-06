import {
  View,
  StyleSheet,
  type ViewStyle,
  TouchableWithoutFeedback,
  Keyboard,
} from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useTheme } from "@/components/theme-provider";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAvoider } from "./keyboard-avoider";

/** Gap left between the keyboard and the focused field. */
const KEYBOARD_GAP = 16;

export function Screen({
  children,
  scroll = true,
  padded = true,
  style,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  padded?: boolean;
  style?: ViewStyle;
}) {
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const containerStyle: ViewStyle = {
    backgroundColor: colors.bg,
    flex: 1,
  };
  const contentStyle: ViewStyle = {
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
    padding: padded ? spacing.lg : 0,
    paddingTop: padded ? spacing.lg : 0,
    paddingBottom: insets.bottom + spacing.xxl,
    ...style,
  };

  if (scroll) {
    // KeyboardAwareScrollView rather than a plain ScrollView with iOS's
    // automaticallyAdjustKeyboardInsets: that prop moves contentOffset itself
    // while React Native separately scrolls the focused input into view, and the
    // two fight each other visibly. This tracks the keyboard on the UI thread,
    // follows its animation curve, and reacts to the focused input moving.
    return (
      <KeyboardAwareScrollView
        style={containerStyle}
        contentContainerStyle={contentStyle}
        keyboardShouldPersistTaps="handled"
        bottomOffset={KEYBOARD_GAP}
      >
        {children}
      </KeyboardAwareScrollView>
    );
  }

  return (
    <KeyboardAvoider style={{ backgroundColor: colors.bg }}>
      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <View style={[containerStyle, contentStyle]}>{children}</View>
      </TouchableWithoutFeedback>
    </KeyboardAvoider>
  );
}

export const screenStyles = StyleSheet.create({});
