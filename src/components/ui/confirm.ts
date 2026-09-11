import { Alert, Platform } from "react-native";

/**
 * Asks the user to confirm something destructive, and resolves to their answer.
 *
 * Web has no `Alert`, so it falls back to the browser's own dialog.
 */
export function confirmDestructive(
  title: string,
  message: string,
  confirmLabel: string
): Promise<boolean> {
  if (Platform.OS === "web") {
    return Promise.resolve(
      typeof window !== "undefined" ? window.confirm(`${title}\n\n${message}`) : false
    );
  }
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
      { text: confirmLabel, style: "destructive", onPress: () => resolve(true) },
    ]);
  });
}

/**
 * Tells the user something went wrong, with nothing to decide.
 *
 * Same platform split as `confirmDestructive`: web has no `Alert`.
 */
export function notify(title: string, message: string): void {
  if (Platform.OS === "web") {
    if (typeof window !== "undefined") window.alert(`${title}\n\n${message}`);
    return;
  }
  Alert.alert(title, message);
}
