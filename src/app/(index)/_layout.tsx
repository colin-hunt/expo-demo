import { TabStack, rootScreen, modalScreen } from "@/components/tab-stack";

export default function Layout() {
  return (
    <TabStack
      screens={[
        rootScreen("index", "Trips"),
        modalScreen("trips/new", "New Trip"),
        { name: "trips/[id]", title: "Trip", modal: false },
      ]}
    />
  );
}
