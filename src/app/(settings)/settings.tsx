import { FieldGroup, Icon, Text } from "@expo/ui";
import * as Application from "expo-application";
import Constants from "expo-constants";
import { Observe } from "expo-observe";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Platform } from "react-native";

import { useTheme, type ThemeMode } from "@/components/theme-provider";
import {
  ActionRow,
  Form,
  InfoRow,
  NavRow,
  PickerRow,
  SectionNote,
  StackedRow,
} from "@/components/ui/form";
import { saveBackup, loadBackup, applyBackup } from "@/db/backup-io";
import { validateBackup } from "@/db/queries/backup";
import { APP_NAME } from "@/constants/brand";
import { useCopy } from "@/hooks/use-copy";
import { useMarkInteractive } from "@/hooks/use-mark-interactive";

const ICON_EXPORT = Icon.select({
  ios: "square.and.arrow.up",
  android: import("@expo/material-symbols/upload.xml"),
});
const ICON_IMPORT = Icon.select({
  ios: "square.and.arrow.down",
  android: import("@expo/material-symbols/download.xml"),
});
const ICON_INFO = Icon.select({
  ios: "info.circle",
  android: import("@expo/material-symbols/info.xml"),
});

// Two versions, because an OTA update carries its own. `expoConfig.version` is
// the version of the bundle actually running — after an update, the update's
// manifest (1.5.2). `expo-application` reads the installed binary: the store
// version and the build number (1.5.0 (44)). Both native values are null on
// web, which has no binary, so web shows the running version alone.
const RUNNING_VERSION = Constants.expoConfig?.version ?? "0.0.0";
const BINARY_VERSION =
  Application.nativeApplicationVersion == null
    ? null
    : Application.nativeBuildVersion == null
      ? Application.nativeApplicationVersion
      : `${Application.nativeApplicationVersion} (${Application.nativeBuildVersion})`;

const THEME_OPTIONS: { label: string; value: ThemeMode }[] = [
  { label: "System", value: "system" },
  { label: "Light", value: "light" },
  { label: "Dark", value: "dark" },
];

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
  const { mode, setMode, colors } = useTheme();
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const { copied, copy } = useCopy();

  // Nothing here is loaded asynchronously — the screen is usable on mount.
  useMarkInteractive();

  const busy = status.kind === "busy";
  const [flush, setFlush] = useState<"idle" | "busy" | "done">("idle");

  async function onSendEvents() {
    setFlush("busy");
    try {
      await Observe.dispatchEvents();
      setFlush("done");
    } catch (e) {
      Observe.reportError(e);
      setFlush("idle");
    }
  }

  // Copies both versions for bug reports: "Baggins 1.5.2 · binary 1.5.0 (44)",
  // or just "Baggins 1.5.2" on web.
  function onVersionInfo() {
    const label = BINARY_VERSION
      ? `${APP_NAME} ${RUNNING_VERSION} · binary ${BINARY_VERSION}`
      : `${APP_NAME} ${RUNNING_VERSION}`;
    Observe.logEvent("settings.version_copied");
    copy(label);
  }

  async function onExport() {
    setStatus({ kind: "busy", message: "Preparing export…" });
    try {
      const r = await saveBackup();
      Observe.logEvent("backup.exported");
      setStatus({
        kind: "success",
        message: r.downloaded ? "Backup downloaded." : "Backup ready — share or save the file.",
      });
    } catch (e: any) {
      Observe.reportError(e);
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
      Observe.logEvent("backup.imported", { attributes: counts });
      setStatus({
        kind: "success",
        message: `Restored ${counts.tags} tags, ${counts.items} items, ${counts.trips} trips.`,
      });
      router.replace("/");
    } catch (e: any) {
      Observe.reportError(e);
      setStatus({ kind: "error", message: `Import failed: ${e?.message ?? String(e)}` });
    }
  }

  return (
    <Form>
      <FieldGroup.Section title="Appearance">
        <PickerRow label="Theme" value={mode} onChange={setMode} options={THEME_OPTIONS} />

        <FieldGroup.SectionFooter>
          <SectionNote>{"System follows your device's light or dark setting."}</SectionNote>
        </FieldGroup.SectionFooter>
      </FieldGroup.Section>

      <FieldGroup.Section title="Data">
        <ActionRow
          icon={ICON_EXPORT}
          label="Export data"
          detail={busy ? "Working…" : undefined}
          disabled={busy}
          onPress={onExport}
        />
        <ActionRow
          icon={ICON_IMPORT}
          label="Import data"
          disabled={busy}
          onPress={onImport}
          tone={colors.danger}
        />

        {status.kind !== "idle" ? (
          <Text
            textStyle={{
              fontSize: 14,
              color: status.kind === "error" ? colors.danger : colors.textMuted,
            }}
          >
            {status.message}
          </Text>
        ) : null}

        <FieldGroup.SectionFooter>
          <SectionNote>
            Export writes every tag, item, trip, and setting to one JSON file. Importing replaces
            all current data with the contents of that file.
          </SectionNote>
        </FieldGroup.SectionFooter>
      </FieldGroup.Section>

      <FieldGroup.Section title="About">
        <InfoRow label="App" value={APP_NAME} />
        <InfoRow
          label="Version"
          value={copied ? "Copied" : RUNNING_VERSION}
          onInfo={onVersionInfo}
          infoIcon={ICON_INFO}
        />
        {BINARY_VERSION ? <InfoRow label="Binary" value={BINARY_VERSION} /> : null}
        <NavRow label="Privacy Policy" onPress={() => router.push("/privacy")} />
      </FieldGroup.Section>

      {/* Neither screen is part of packing. They demonstrate how this build gets
          its JS — which channel it asks for, and what expo-updates has found —
          so they live at the bottom of Settings rather than in the tab bar. */}
      <FieldGroup.Section title="Developer">
        <NavRow label="Update" onPress={() => router.push("/developer/update")} />
        <NavRow label="Channels" onPress={() => router.push("/developer/channel")} />
        {Observe.clientId ? (
          <StackedRow label="Observe client ID" value={Observe.clientId} mono copyable />
        ) : null}
        <ActionRow
          label="Send Observe events now"
          detail={flush === "busy" ? "Sending…" : flush === "done" ? "Sent" : undefined}
          disabled={flush === "busy"}
          onPress={onSendEvents}
        />

        <FieldGroup.SectionFooter>
          <SectionNote>
            What bundle this app is running, and which update channel it asks for. Observe
            normally sends events when the app goes to the background; the client ID finds this
            install in the dashboard.
          </SectionNote>
        </FieldGroup.SectionFooter>
      </FieldGroup.Section>
    </Form>
  );
}
