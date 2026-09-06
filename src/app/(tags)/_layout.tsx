import { TabStack, rootScreen, modalScreen } from "@/components/tab-stack";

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
