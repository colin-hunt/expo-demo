import { TabStack, modalScreen, rootScreen } from "@/components/tab-stack";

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
