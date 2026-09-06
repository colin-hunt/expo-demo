import { Platform, View, type ViewStyle } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";

/**
 * Lifts its children clear of the on-screen keyboard.
 *
 * Use this inside a Modal, or around content that is not in a scroll view.
 * Scrolling screens use KeyboardAwareScrollView via `Screen` instead.
 *
 * This is keyboard-controller's KeyboardAvoidingView, not React Native's. The
 * API matches, but this one follows the keyboard's own animation on the UI
 * thread and behaves the same on both platforms, so `padding` is correct
 * everywhere — no per-platform behaviour switch, and no jump on open or close.
 */
export function KeyboardAvoider({
  children,
  style,
  offset = 0,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  /** Extra gap between the keyboard and the content, in points. */
  offset?: number;
}) {
  if (Platform.OS === "web") {
    return <View style={[{ flex: 1 }, style]}>{children}</View>;
  }
  return (
    <KeyboardAvoidingView
      behavior="padding"
      keyboardVerticalOffset={offset}
      style={[{ flex: 1 }, style]}
    >
      {children}
    </KeyboardAvoidingView>
  );
}
