import { TabStack, rootScreen, modalScreen } from "@/components/tab-stack";

// A link straight to a modal still opens it above the tab's root, so closing it stays in this tab.
export const unstable_settings = { anchor: "tags" };

export default function Layout() {
  return (
    <TabStack
      screens={[
        rootScreen("tags", "Tags"),
        modalScreen("tags/new", "New Tag"),
        { name: "tags/[slug]", title: "Tag", modal: false },
      ]}
    />
  );
}
