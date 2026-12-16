import { StackActions } from "expo-router/react-navigation";
import { Stack } from "expo-router";
import { Platform } from "react-native";

/**
 * The stack inside one tab.
 *
 * The header is left entirely alone. iOS 26 draws it as Liquid Glass — it
 * blurs and tints from the content scrolling under it — and any opaque
 * `headerStyle` background replaces that with a flat fill, which reads as a
 * mix of old and new chrome. Colours come from the navigation theme instead,
 * which `ThemeProvider` already supplies.
 */

export function rootScreen(name: string, title: string) {
  return { name, title, modal: false, largeTitle: true } as const;
}

export function modalScreen(name: string, title: string) {
  return { name, title, modal: true } as const;
}

type ModalNavigation = {
  getParent(): { isFocused(): boolean } | undefined;
  getState(): { key: string };
  dispatch(action: ReturnType<typeof StackActions.pop> & { target: string }): void;
};

// @ref LLP 0000#observed-not-yet-confirmed-by-a-maintainer — iOS keeps a tab's modal on screen after a link opens another tab.
function closeWhenTabLosesFocus({ navigation }: { navigation: ModalNavigation }) {
  return {
    blur: () => {
      if (navigation.getParent()?.isFocused()) return;
      navigation.dispatch({ ...StackActions.pop(), target: navigation.getState().key });
    },
  };
}

type ScreenSpec = { name: string; title: string; modal: boolean; largeTitle?: boolean };

export function TabStack({ screens }: { screens: ScreenSpec[] }) {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      {screens.map((s) => (
        <Stack.Screen
          key={s.name}
          name={s.name}
          options={{
            headerShown: true,
            title: s.title,
            // Large titles only on a tab's root. A pushed screen keeps the
            // inline title so the back button has something to sit beside.
            headerLargeTitle: s.largeTitle ?? false,
            ...(s.modal ? { presentation: "modal" as const } : null),
          }}
          listeners={s.modal && Platform.OS === "ios" ? closeWhenTabLosesFocus : undefined}
        />
      ))}
    </Stack>
  );
}
