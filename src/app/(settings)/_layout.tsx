import { TabStack, rootScreen } from "@/components/tab-stack";

export default function Layout() {
  return (
    <TabStack
      screens={[
        rootScreen("settings", "Settings"),
        // Also the public privacy policy URL on the web build: /privacy.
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
