import { TabStack, rootScreen, modalScreen } from "@/components/tab-stack";

// A link straight to a modal still opens it above the tab's root, so closing it stays in this tab.
export const unstable_settings = { anchor: "items" };

export default function Layout() {
  return (
    <TabStack
      screens={[
        rootScreen("items", "Items"),
        modalScreen("items/new", "New Item"),
        { name: "items/[id]", title: "Item", modal: false },
      ]}
    />
  );
}
