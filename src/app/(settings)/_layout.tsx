import { TabStack, rootScreen } from "@/components/tab-stack";

// Without an explicit anchor the tab opened on Privacy Policy, burying
// Settings (and the Developer rows) with no way back to it.
export const unstable_settings = { anchor: "settings" };

export default function Layout() {
  return (
    <TabStack
      screens={[
        rootScreen("settings", "Settings"),
        { name: "privacy", title: "Privacy Policy", modal: false },
        // Pushed from the Developer section at the bottom of Settings. These
        // two drive the expo-updates demo — channel surfing and the update
        // lifecycle — and are deliberately kept out of the tab bar.
        { name: "developer/update", title: "Update", modal: false },
        { name: "developer/channel", title: "Channels", modal: false },
      ]}
    />
  );
}
