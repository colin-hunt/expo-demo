import { useState } from "react";
import { View, Alert, Platform, Pressable } from "react-native";
import { router } from "expo-router";
import Constants from "expo-constants";
import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useTheme, type ThemeMode } from "@/components/theme-provider";
import { saveBackup, loadBackup, applyBackup } from "@/db/backup-io";
import { validateBackup } from "@/db/queries/backup";
import { useMarkInteractive } from "@/hooks/use-mark-interactive";

type Status =
  | { kind: "idle" }
  | { kind: "busy"; message: string }
  | { kind: "success"; message: string }
  | { kind: "error"; message: string };

function confirmAsync(title: string, message: string, confirmLabel: string): Promise<boolean> {
  if (Platform.OS === "web") {
    return Promise.resolve(typeof window !== "undefined" ? window.confirm(`${title}\n\n${message}`) : false);
  }
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
      { text: confirmLabel, style: "destructive", onPress: () => resolve(true) },
    ]);
  });
}

export default function SettingsScreen() {
  const { mode, setMode, colors, spacing, radius } = useTheme();
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  // Nothing here is loaded asynchronously — the screen is usable on mount.
  useMarkInteractive();

  const options: { label: string; value: ThemeMode }[] = [
    { label: "System", value: "system" },
    { label: "Light", value: "light" },
    { label: "Dark", value: "dark" },
  ];

  const busy = status.kind === "busy";

  async function onExport() {
    setStatus({ kind: "busy", message: "Preparing export…" });
    try {
      const r = await saveBackup();
      setStatus({
        kind: "success",
        message: r.downloaded ? "Backup downloaded." : "Backup ready — share or save the file.",
      });
    } catch (e: any) {
      setStatus({ kind: "error", message: `Export failed: ${e?.message ?? String(e)}` });
    }
  }

  async function onImport() {
    setStatus({ kind: "busy", message: "Choosing file…" });
    try {
      const data = await loadBackup();
      if (!data) {
        setStatus({ kind: "idle" });
        return;
      }
      validateBackup(data);

      const ok = await confirmAsync(
        "Restore from backup?",
        "This replaces all current data — tags, items, trips, and settings — with the contents of this file. This cannot be undone.",
        "Restore"
      );
      if (!ok) {
        setStatus({ kind: "idle" });
        return;
      }

      setStatus({ kind: "busy", message: "Restoring…" });
      const counts = await applyBackup(data);
      setStatus({
        kind: "success",
        message: `Restored ${counts.tags} tags, ${counts.items} items, ${counts.trips} trips.`,
      });
      router.replace("/");
    } catch (e: any) {
      setStatus({ kind: "error", message: `Import failed: ${e?.message ?? String(e)}` });
    }
  }

  return (
    <Screen>
      <View style={{ gap: spacing.lg }}>
        <View style={{ gap: spacing.sm }}>
          <Text variant="label" muted style={{ textTransform: "uppercase", letterSpacing: 1 }}>Theme</Text>
          <View style={{ flexDirection: "row", backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: 4 }}>
            {options.map((opt) => {
              const selected = mode === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => setMode(opt.value)}
                  style={{
                    flex: 1, paddingVertical: spacing.sm, alignItems: "center",
                    borderRadius: radius.md - 2,
                    backgroundColor: selected ? colors.surface : "transparent",
                  }}
                >
                  <Text variant="label" color={selected ? colors.text : colors.textMuted}>{opt.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={{ gap: spacing.sm }}>
          <Text variant="label" muted style={{ textTransform: "uppercase", letterSpacing: 1 }}>Data</Text>
          <Card>
            <View style={{ gap: spacing.md }}>
              <View style={{ gap: 4 }}>
                <Text variant="label">Export</Text>
                <Text variant="caption" muted>
                  Download all your tags, items, trips, and settings as a JSON file you can keep as a backup.
                </Text>
              </View>
              <Button title="Export data" variant="secondary" onPress={onExport} disabled={busy} />
            </View>
          </Card>
          <Card>
            <View style={{ gap: spacing.md }}>
              <View style={{ gap: 4 }}>
                <Text variant="label">Import</Text>
                <Text variant="caption" muted>
                  Restore from a Baggins backup file. This replaces all current data.
                </Text>
              </View>
              <Button title="Import data" variant="danger" onPress={onImport} disabled={busy} />
            </View>
          </Card>
          {status.kind !== "idle" && (
            <Card
              style={{
                borderColor:
                  status.kind === "error" ? colors.danger :
                  status.kind === "success" ? colors.accent :
                  colors.border,
              }}
            >
              <Text variant="caption" color={status.kind === "error" ? colors.danger : colors.text}>
                {status.message}
              </Text>
            </Card>
          )}
        </View>

        <View style={{ gap: spacing.sm }}>
          <Text variant="label" muted style={{ textTransform: "uppercase", letterSpacing: 1 }}>About</Text>
          <Card>
            <View style={{ gap: 4 }}>
              <Text variant="label">Baggins</Text>
              <Text variant="caption" muted>Version {Constants.expoConfig?.version ?? "1.0.0"}</Text>
            </View>
          </Card>
        </View>

        {/* Neither screen is part of packing. They demonstrate how this build
            gets its JS — which channel it asks for, and what expo-updates has
            found — so they live at the bottom of Settings rather than in the
            tab bar. */}
        <View style={{ gap: spacing.sm }}>
          <Text variant="label" muted style={{ textTransform: "uppercase", letterSpacing: 1 }}>Developer</Text>
          <Card onPress={() => router.push("/developer/update")}>
            <View style={{ gap: 4 }}>
              <Text variant="label">Update</Text>
              <Text variant="caption" muted>
                What bundle this app is running, and the buttons to check, download, and reload.
              </Text>
            </View>
          </Card>
          <Card onPress={() => router.push("/developer/channel")}>
            <View style={{ gap: 4 }}>
              <Text variant="label">Channels</Text>
              <Text variant="caption" muted>
                Point this build at the preview or production update channel.
              </Text>
            </View>
          </Card>
        </View>
      </View>
    </Screen>
  );
}
