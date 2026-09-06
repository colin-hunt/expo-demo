import {
  Button,
  Collapsible,
  Column,
  FieldGroup,
  Host,
  Icon,
  type IconName,
  Row,
  Spacer,
  Text,
} from '@expo/ui';
import Constants from 'expo-constants';
import { useObserve } from 'expo-observe';
import * as Updates from 'expo-updates';
import { useCallback, useEffect, useState } from 'react';

import { BottomTabInset, Fonts, Spacing } from '@/constants/theme';
import { useCopy } from '@/hooks/use-copy';
import { useTheme } from '@/hooks/use-theme';

/**
 * Everything `expo-updates` knows about the bundle this app is running, plus
 * the three buttons you need to move between bundles by hand: check the
 * server, pull the update down, and restart onto it.
 *
 * The whole screen is `@expo/ui`, so it is a SwiftUI `Form` on iOS and a
 * Compose grouped list on Android — the same chrome the Settings app uses.
 */

const ACCENT = '#208AEF';
const DANGER = '#E5484D';

const ICON_CHECK = Icon.select({
  ios: 'arrow.triangle.2.circlepath',
  android: import('@expo/material-symbols/refresh.xml'),
});
const ICON_DOWNLOAD = Icon.select({
  ios: 'arrow.down.circle',
  android: import('@expo/material-symbols/download.xml'),
});
const ICON_RELOAD = Icon.select({
  ios: 'arrow.counterclockwise.circle',
  android: import('@expo/material-symbols/restart_alt.xml'),
});
const ICON_CRASH = Icon.select({
  ios: 'exclamationmark.triangle.fill',
  android: import('@expo/material-symbols/error.xml'),
});
const ICON_INFO = Icon.select({
  ios: 'info.circle',
  android: import('@expo/material-symbols/info.xml'),
});

/** What each runtime version policy means, for the info button on that row. */
const RUNTIME_POLICY_NOTES: Record<string, string> = {
  fingerprint:
    'The runtime version is a hash of the native state, so an update only reaches a binary built from the same native code. ',
  appVersion: 'The runtime version follows the app version, so every native state shares one. ',
  sdkVersion: 'The runtime version follows the Expo SDK major. ',
  nativeVersion: 'The runtime version follows the native version string. ',
};

function describeRuntimePolicy() {
  const runtime = Constants.expoConfig?.runtimeVersion;
  const policy = typeof runtime === 'string' ? runtime : (runtime?.policy ?? '');
  return RUNTIME_POLICY_NOTES[policy].trim();
}

/**
 * `expo-updates` refuses every API call while the JS is served by a dev server,
 * so the three actions below are only live in a build that runs a real bundle.
 */
const CAN_RUN_UPDATE_ACTIONS = Updates.isEnabled && !__DEV__;

/** Why `checkForUpdateAsync()` came back empty, in words rather than an enum. */
const NOT_AVAILABLE_REASON: Record<Updates.UpdateCheckResultNotAvailableReason, string> = {
  [Updates.UpdateCheckResultNotAvailableReason.NO_UPDATE_AVAILABLE_ON_SERVER]:
    'The server has nothing newer for this runtime version and channel.',
  [Updates.UpdateCheckResultNotAvailableReason.UPDATE_REJECTED_BY_SELECTION_POLICY]:
    'The server sent an update, but the selection policy rejected it.',
  [Updates.UpdateCheckResultNotAvailableReason.UPDATE_PREVIOUSLY_FAILED]:
    'The server sent an update this device already tried and failed to launch.',
  [Updates.UpdateCheckResultNotAvailableReason.ROLLBACK_REJECTED_BY_SELECTION_POLICY]:
    'The server sent a rollback directive, but the selection policy rejected it.',
  [Updates.UpdateCheckResultNotAvailableReason.ROLLBACK_NO_EMBEDDED]:
    'The server sent a rollback directive, but this build has no embedded update.',
};

export default function UpdateScreen() {
  const { markInteractive } = useObserve();

  useEffect(() => {
    markInteractive();
  }, [markInteractive]);

  const theme = useTheme();
  const {
    currentlyRunning,
    availableUpdate,
    downloadedUpdate,
    isUpdateAvailable,
    isUpdatePending,
    isChecking,
    isDownloading,
    isRestarting,
    isStartupProcedureRunning,
    restartCount,
    checkError,
    downloadError,
    lastCheckForUpdateTimeSinceRestart,
    downloadProgress,
  } = Updates.useUpdates();

  const [result, setResult] = useState<string | null>(null);
  const [isManifestOpen, setManifestOpen] = useState(false);
  const [isCrashArmed, setCrashArmed] = useState(false);

  const busy = isChecking || isDownloading || isRestarting;

  const check = useCallback(async () => {
    setResult(null);
    try {
      const checked = await Updates.checkForUpdateAsync();

      if (checked.isRollBackToEmbedded) {
        setResult(
          'The server sent a rollback directive. Downloading it puts this app back on the bundle embedded in the build.'
        );
      } else if (checked.isAvailable) {
        setResult(`Update ${checked.manifest.id} is available. Download it to run it.`);
      } else {
        setResult(NOT_AVAILABLE_REASON[checked.reason] ?? 'No update available.');
      }
    } catch (error) {
      setResult(describeError(error));
    }
  }, []);

  const download = useCallback(async () => {
    setResult(null);
    try {
      const fetched = await Updates.fetchUpdateAsync();

      if (fetched.isRollBackToEmbedded) {
        setResult('Rolled back to the embedded bundle. Reload to run it.');
      } else if (fetched.isNew) {
        setResult('Update downloaded. Reload to run it.');
      } else {
        setResult('Nothing new to download — this app is already on the newest update.');
      }
    } catch (error) {
      setResult(describeError(error));
    }
  }, []);

  const reload = useCallback(async () => {
    setResult(null);
    try {
      // On success this never resolves: the app restarts underneath it.
      await Updates.reloadAsync();
    } catch (error) {
      setResult(describeError(error));
    }
  }, []);

  const crash = useCallback(() => {
    if (!isCrashArmed) {
      setCrashArmed(true);
      return;
    }

    // Thrown from a timer so it escapes React's error boundary and lands on the
    // unhandled-exception path. A release build routes that to the native fatal
    // handler, so the process actually dies and Apple captures a crash report —
    // which is what gives TestFlight something to offer the tester.
    setTimeout(() => {
      throw new Error(
        'Deliberate crash from the Update tab, used to exercise the TestFlight feedback pipeline.'
      );
    }, 0);
  }, [isCrashArmed]);

  const progressPercent =
    downloadProgress == null ? null : `${Math.round(downloadProgress * 100)}%`;

  return (
    <Host style={{ flex: 1 }}>
      <FieldGroup>
        <FieldGroup.Section>
          <Column alignment="start" spacing={Spacing.one} style={{ paddingVertical: Spacing.two }}>
            <Text textStyle={{ fontSize: 28, fontWeight: '700' }}>Update</Text>
            <Text textStyle={{ fontSize: 15, color: theme.textSecondary }}>
              {describeStatus({
                isChecking,
                isDownloading,
                isRestarting,
                isStartupProcedureRunning,
                isUpdateAvailable,
                isUpdatePending,
                progressPercent,
              })}
            </Text>
          </Column>
        </FieldGroup.Section>

        <FieldGroup.Section title="Actions">
          <ActionRow
            icon={ICON_CHECK}
            label="Check for an update"
            detail={isChecking ? 'Checking…' : undefined}
            disabled={busy || !CAN_RUN_UPDATE_ACTIONS}
            onPress={check}
          />
          <ActionRow
            icon={ICON_DOWNLOAD}
            label="Download the update"
            detail={isDownloading ? (progressPercent ?? 'Downloading…') : undefined}
            disabled={busy || !CAN_RUN_UPDATE_ACTIONS || !isUpdateAvailable || isUpdatePending}
            onPress={download}
          />
          <ActionRow
            icon={ICON_RELOAD}
            label="Reload the app"
            detail={isRestarting ? 'Restarting…' : undefined}
            disabled={busy || !CAN_RUN_UPDATE_ACTIONS}
            onPress={reload}
          />

          {result ? (
            <Text textStyle={{ fontSize: 14, color: theme.textSecondary }}>{result}</Text>
          ) : null}

          <FieldGroup.SectionFooter>
            <Text textStyle={{ fontSize: 13, color: theme.textSecondary }}>
              {CAN_RUN_UPDATE_ACTIONS
                ? 'Reload restarts onto the newest downloaded update, or back onto the current one if nothing is pending.'
                : 'These need a build that runs a real bundle. In a development build the JS comes from the dev server, and expo-updates rejects every call — use the dev menu to reload instead.'}
            </Text>
          </FieldGroup.SectionFooter>
        </FieldGroup.Section>

        <FieldGroup.Section title="Running now">
          <InfoRow label="Source" value={describeSource(currentlyRunning)} />
          <InfoRow label="Channel" value={orDash(currentlyRunning.channel)} mono />
          <InfoRow
            label="Runtime version"
            value={orDash(currentlyRunning.runtimeVersion)}
            mono
            onInfo={() => setResult(describeRuntimePolicy())}
          />
          <InfoRow label="Published" value={formatDate(currentlyRunning.createdAt)} />
          <InfoRow
            label="Launch duration"
            value={
              currentlyRunning.launchDuration == null
                ? '—'
                : `${Math.round(currentlyRunning.launchDuration)} ms`
            }
          />
          <InfoRow label="Reloads since cold start" value={String(restartCount)} />
          <StackedRow label="Update ID" value={orDash(currentlyRunning.updateId)} mono copyable />
          {currentlyRunning.isEmergencyLaunch ? (
            <StackedRow
              label="Emergency launch"
              value={
                currentlyRunning.emergencyLaunchReason ??
                'The newest update failed to launch, so the embedded bundle was used instead.'
              }
              color={DANGER}
            />
          ) : null}
        </FieldGroup.Section>

        <FieldGroup.Section title="Last check">
          <InfoRow label="Checked at" value={formatDate(lastCheckForUpdateTimeSinceRestart)} />
          <InfoRow label="Update available" value={isUpdateAvailable ? 'Yes' : 'No'} />
          <InfoRow label="Downloaded and pending" value={isUpdatePending ? 'Yes' : 'No'} />
          {availableUpdate ? (
            <>
              <InfoRow label="Available published" value={formatDate(availableUpdate.createdAt)} />
              <StackedRow
                label="Available update ID"
                value={availableUpdate.updateId ?? 'rollback to embedded'}
                mono
                copyable
              />
            </>
          ) : null}
          {downloadedUpdate ? (
            <StackedRow
              label="Downloaded update ID"
              value={downloadedUpdate.updateId ?? 'rollback to embedded'}
              mono
              copyable
            />
          ) : null}
          {checkError ? (
            <StackedRow label="Check error" value={checkError.message} color={DANGER} />
          ) : null}
          {downloadError ? (
            <StackedRow label="Download error" value={downloadError.message} color={DANGER} />
          ) : null}

          <FieldGroup.SectionFooter>
            <Text textStyle={{ fontSize: 13, color: theme.textSecondary }}>
              These reset on every cold start — they describe checks made since the app launched.
            </Text>
          </FieldGroup.SectionFooter>
        </FieldGroup.Section>

        <FieldGroup.Section title="Configuration">
          <InfoRow label="expo-updates" value={Updates.isEnabled ? 'Enabled' : 'Disabled'} />
          <InfoRow
            label="Manual checks"
            value={CAN_RUN_UPDATE_ACTIONS ? 'Available' : 'Blocked in development'}
          />
          <InfoRow label="Checks automatically" value={orDash(Updates.checkAutomatically)} mono />
          <InfoRow
            label="Serving embedded assets"
            value={Updates.isUsingEmbeddedAssets ? 'Yes' : 'No'}
          />
          <StackedRow label="Update URL" value={orDash(Constants.expoConfig?.updates?.url)} mono copyable />
        </FieldGroup.Section>

        <FieldGroup.Section title="Manifest">
          <Collapsible
            isOpen={isManifestOpen}
            onOpenChange={setManifestOpen}
            label={isManifestOpen ? 'Hide raw manifest' : 'Show raw manifest'}
            labelStyle={{ fontSize: 17, color: ACCENT }}>
            <Text textStyle={{ fontSize: 12, fontFamily: Fonts.mono, color: theme.textSecondary }}>
              {formatManifest(currentlyRunning.manifest)}
            </Text>
          </Collapsible>
        </FieldGroup.Section>

        <FieldGroup.Section title="Crash test">
          <ActionRow
            icon={ICON_CRASH}
            label={isCrashArmed ? 'Tap again to crash' : 'Crash the app on purpose'}
            detail={isCrashArmed ? 'Armed' : undefined}
            disabled={false}
            onPress={crash}
            tone={DANGER}
          />

          {/* A section keeps only its last footer, so the copy and the tab-bar
              clearance have to share one. */}
          <FieldGroup.SectionFooter>
            <Column alignment="start" spacing={Spacing.two}>
              <Text textStyle={{ fontSize: 13, color: theme.textSecondary }}>
                Two taps, so it cannot happen by accident. A release build terminates and Apple
                captures a crash report; in development Metro just shows the error.
              </Text>
              <Spacer size={BottomTabInset} />
            </Column>
          </FieldGroup.SectionFooter>
        </FieldGroup.Section>
      </FieldGroup>
    </Host>
  );
}

type ActionRowProps = {
  icon: IconName;
  label: string;
  detail?: string;
  disabled: boolean;
  onPress: () => void;
  /** Overrides the accent, for a row that does something destructive. */
  tone?: string;
};

function ActionRow({ icon, label, detail, disabled, onPress, tone }: ActionRowProps) {
  const theme = useTheme();
  const color = disabled ? theme.textSecondary : (tone ?? ACCENT);

  return (
    <Button variant="text" onPress={onPress} disabled={disabled}>
      <Row alignment="center" spacing={Spacing.two}>
        <Icon name={icon} size={20} color={color} />
        <Text textStyle={{ fontSize: 17, color }}>{label}</Text>
        <Spacer flexible />
        {detail ? (
          <Text textStyle={{ fontSize: 15, color: theme.textSecondary }}>{detail}</Text>
        ) : null}
      </Row>
    </Button>
  );
}

function InfoRow({
  label,
  value,
  mono,
  onInfo,
}: {
  label: string;
  value: string;
  mono?: boolean;
  /** Renders a small info button beside the label. */
  onInfo?: () => void;
}) {
  const theme = useTheme();

  return (
    <Row alignment="center" spacing={Spacing.two}>
      <Text textStyle={{ fontSize: 15 }}>{label}</Text>
      {onInfo ? <Icon name={ICON_INFO} size={16} color={ACCENT} onPress={onInfo} /> : null}
      <Spacer flexible />
      <Text
        numberOfLines={1}
        textStyle={{
          fontSize: 15,
          color: theme.textSecondary,
          fontFamily: mono ? Fonts.mono : undefined,
          textAlign: 'right',
        }}>
        {value}
      </Text>
    </Row>
  );
}

/**
 * A row for values too long to sit on the right of their label — update IDs,
 * URLs, error messages.
 */
function StackedRow({
  label,
  value,
  mono,
  color,
  copyable,
}: {
  label: string;
  value: string;
  mono?: boolean;
  color?: string;
  copyable?: boolean;
}) {
  const theme = useTheme();
  const { copied, copy } = useCopy();
  const canCopy = Boolean(copyable) && value !== '\u2014';

  return (
    <Column
      alignment="start"
      spacing={Spacing.half}
      style={{ paddingVertical: Spacing.one }}
      onPress={canCopy ? () => copy(value) : undefined}>
      <Row alignment="center">
        <Text textStyle={{ fontSize: 15 }}>{label}</Text>
        <Spacer flexible />
        {canCopy ? (
          <Text textStyle={{ fontSize: 13, color: ACCENT }}>{copied ? 'Copied' : 'Copy'}</Text>
        ) : null}
      </Row>
      <Text
        textStyle={{
          fontSize: 13,
          color: color ?? theme.textSecondary,
          fontFamily: mono ? Fonts.mono : undefined,
        }}>
        {value}
      </Text>
    </Column>
  );
}

function describeStatus({
  isChecking,
  isDownloading,
  isRestarting,
  isStartupProcedureRunning,
  isUpdateAvailable,
  isUpdatePending,
  progressPercent,
}: {
  isChecking: boolean;
  isDownloading: boolean;
  isRestarting: boolean;
  isStartupProcedureRunning: boolean;
  isUpdateAvailable: boolean;
  isUpdatePending: boolean;
  progressPercent: string | null;
}) {
  if (!CAN_RUN_UPDATE_ACTIONS) {
    return Updates.isEnabled
      ? 'Running from the dev server, so there is no update to act on.'
      : 'expo-updates is disabled in this build.';
  }
  if (isRestarting) {
    return 'Restarting…';
  }
  if (isDownloading) {
    return progressPercent ? `Downloading… ${progressPercent}` : 'Downloading…';
  }
  if (isChecking) {
    return 'Checking the server for a newer update…';
  }
  if (isStartupProcedureRunning) {
    return 'Still finishing the startup check…';
  }
  if (isUpdatePending) {
    return 'An update is downloaded and waiting. Reload to run it.';
  }
  if (isUpdateAvailable) {
    return 'An update is available on the server. Download it to run it.';
  }
  return 'Running the newest update this device has seen.';
}

function describeSource(currentlyRunning: Updates.CurrentlyRunningInfo) {
  // In development the JS is streamed from Metro, so `isEmbeddedLaunch` is
  // false without a downloaded update behind it. Say what is actually running.
  if (__DEV__ && !currentlyRunning.updateId) {
    return 'Dev server bundle';
  }
  return currentlyRunning.isEmbeddedLaunch ? 'Embedded in the build' : 'Downloaded update';
}

/** Renders anything absent — undefined, null, or an empty string — as an em dash. */
function orDash(value?: string | null) {
  return value ? value : '—';
}

function formatDate(date?: Date | null) {
  return date ? date.toLocaleString() : '—';
}

function formatManifest(manifest?: Partial<Updates.Manifest>) {
  if (!manifest || Object.keys(manifest).length === 0) {
    return __DEV__
      ? 'No manifest — this JS came from the dev server, not from an update.'
      : 'No manifest — expo-updates is disabled in this build.';
  }
  return JSON.stringify(manifest, null, 2);
}

function describeError(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}
