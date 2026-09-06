import { TabStack, rootScreen, modalScreen } from "@/components/tab-stack";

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
