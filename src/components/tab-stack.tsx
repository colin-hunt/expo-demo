import { Stack } from "expo-router";
import { useTheme } from "@/components/theme-provider";

export function useTabHeader() {
  const { colors } = useTheme();
  return {
    headerStyle: { backgroundColor: colors.surface },
    headerTitleStyle: { color: colors.text },
  };
}

export function rootScreen(name: string, title: string) {
  return { name, title, modal: false } as const;
}

export function modalScreen(name: string, title: string) {
  return { name, title, modal: true } as const;
}

type ScreenSpec = { name: string; title: string; modal: boolean };

export function TabStack({ screens }: { screens: ScreenSpec[] }) {
  const { headerStyle, headerTitleStyle } = useTabHeader();
  return (
    <Stack screenOptions={{ headerShown: false }}>
      {screens.map((s) => (
        <Stack.Screen
          key={s.name}
          name={s.name}
          options={{
            headerShown: true,
            title: s.title,
            headerStyle,
            headerTitleStyle,
            ...(s.modal ? { presentation: "modal" as const } : null),
          }}
        />
      ))}
    </Stack>
  );
}
