import { TabStack, modalScreen, rootScreen } from "@/components/tab-stack";

// A link straight to a modal still opens it above the tab's root, so closing it stays in this tab.
export const unstable_settings = { anchor: "index" };

export default function Layout() {
  return (
    <TabStack
      screens={[
        rootScreen("index", "Trips"),
        modalScreen("trips/new", "New Trip"),
        modalScreen("trips/edit-dates", "Trip Dates"),
        modalScreen("trips/edit-item-tags", "Edit Tags"),
        { name: "trips/[id]", title: "Trip", modal: false },
      ]}
    />
  );
}
