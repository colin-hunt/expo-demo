import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider as RNTheme,
} from "expo-router/react-navigation";
import { Observe } from "expo-observe";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { Appearance, Platform, useColorScheme } from "react-native";
import { PALETTES } from "@/constants/brand";
import { SPACING, RADIUS, type ThemeColors } from "@/constants/theme";
import { getSetting, setSetting } from "@/db/queries/settings";

export type ThemeMode = "system" | "light" | "dark";

type Ctx = {
  scheme: "light" | "dark";
  mode: ThemeMode;
  setMode: (m: ThemeMode) => void;
  colors: ThemeColors;
  spacing: typeof SPACING;
  radius: typeof RADIUS;
};

const ThemeCtx = createContext<Ctx | null>(null);

export function useTheme() {
  const v = useContext(ThemeCtx);
  if (!v) throw new Error("useTheme must be inside ThemeProvider");
  return v;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>("system");

  useEffect(() => {
    (async () => {
      const saved = await getSetting("theme_mode");
      if (saved === "light" || saved === "dark" || saved === "system") {
        setModeState(saved);
      }
    })().catch(() => {});
  }, []);

  const setMode = (m: ThemeMode) => {
    setModeState(m);
    setSetting("theme_mode", m).catch(() => {});
  };

  // Natively drawn views resolve their own colours from the window's trait
  // collection, not from this context. Without this, a JS-only scheme leaves
  // the NativeTabs glass, the stack header, and the @expo/ui forms on the
  // *system* appearance while every JS colour follows `mode` — so with the
  // system dark and the app light, the tinted glass and the Settings form draw
  // dark under near-black light-palette text. `setColorScheme` sets the
  // window's overrideUserInterfaceStyle, which is what puts the two in step;
  // "unspecified" hands control back to the system for `mode === "system"`.
  // Guarded off web: react-native-web's Appearance has no `setColorScheme`.
  useEffect(() => {
    if (Platform.OS === "web") return;
    Appearance.setColorScheme(mode === "system" ? "unspecified" : mode);
  }, [mode]);

  const scheme: "light" | "dark" =
    mode === "system" ? (system === "dark" ? "dark" : "light") : mode;
  const colors = PALETTES[scheme];

  // The only global attributes the app sets, so they live here. Each call
  // replaces the whole set rather than merging into it.
  useEffect(() => {
    Observe.setGlobalAttributes({ theme_mode: mode, color_scheme: scheme });
  }, [mode, scheme]);

  const value = useMemo(
    () => ({ scheme, mode, setMode, colors, spacing: SPACING, radius: RADIUS }),
    [scheme, mode, colors]
  );

  const base = scheme === "dark" ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: {
      ...base.colors,
      background: colors.bg,
      card: colors.bg,
      text: colors.text,
      // The navigation bar's hairline. `separator` is an alpha of the text
      // colour, so the bar's edge is the background pushed darker rather than
      // a line in a hue of its own.
      border: colors.separator,
      primary: colors.accent,
    },
  };

  return (
    <ThemeCtx.Provider value={value}>
      <RNTheme value={navTheme}>{children}</RNTheme>
    </ThemeCtx.Provider>
  );
}
