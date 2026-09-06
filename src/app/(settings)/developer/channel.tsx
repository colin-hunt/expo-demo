import { useObserve } from 'expo-observe';
import { SymbolView } from 'expo-symbols';
import * as Updates from 'expo-updates';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { useTheme } from '@/components/theme-provider';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Fonts } from '@/constants/theme';
import { useCopy } from '@/hooks/use-copy';

/**
 * The channels a tester can surf between. Both are served by the same
 * production binary: the build ships with `expo-channel-name: production`
 * baked in, and `Updates.setUpdateRequestHeadersOverride` swaps that header at
 * runtime so one TestFlight install can pull staging's updates off `preview`
 * and then go back to what App Store users are running.
 *
 * The override is only legal for header keys that already exist in the binary.
 * `expo-channel-name` is there because the build profile sets a channel, so
 * this needs no `disableAntiBrickingMeasures` and no separate preview build.
 */
const CHANNELS = ['preview', 'production'] as const;
type Channel = (typeof CHANNELS)[number];

const CHANNEL_BLURB: Record<Channel, string> = {
  preview: 'Updates published from staging. What is queued up for the next release.',
  production: 'Updates published from main. What App Store users are running.',
};

export default function ChannelScreen() {
  const { markInteractive } = useObserve();

  useEffect(() => {
    markInteractive();
  }, [markInteractive]);

  const { colors, spacing } = useTheme();

  const { currentlyRunning } = Updates.useUpdates();
  const [pending, setPending] = useState<Channel | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const activeChannel = currentlyRunning.channel ?? undefined;

  const surfTo = useCallback(async (channel: Channel) => {
    setPending(channel);
    setStatus(`Pointing this build at "${channel}"…`);

    try {
      Updates.setUpdateRequestHeadersOverride({ 'expo-channel-name': channel });

      const check = await Updates.checkForUpdateAsync();
      if (!check.isAvailable) {
        setStatus(
          `Saved. No newer update on "${channel}" for runtime ${Updates.runtimeVersion} right now, ` +
            `so nothing to load — but every check from here on asks "${channel}".`
        );
        return;
      }

      setStatus(`Downloading the newest "${channel}" update…`);
      const fetched = await Updates.fetchUpdateAsync();
      if (!fetched.isNew) {
        setStatus(`Already running the newest "${channel}" update.`);
        return;
      }

      // reloadAsync never resolves on success — the app restarts underneath it.
      await Updates.reloadAsync();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setPending(null);
    }
  }, []);

  const resetToBuildDefault = useCallback(async () => {
    setStatus('Clearing the override…');
    try {
      Updates.setUpdateRequestHeadersOverride(null);
      setStatus(
        'Override cleared. This build is back on the channel it shipped with. ' +
          'Relaunch the app to pick that channel back up.'
      );
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    }
  }, []);

  return (
    <Screen>
      <View style={{ gap: spacing.md }}>
        <Text variant="caption" muted>
          One production build. Two update channels to surf between.
        </Text>

        <RunningCard currentlyRunning={currentlyRunning} />

        {!Updates.isEnabled ? (
          <Card>
            <View style={{ gap: spacing.xs }}>
              <Text variant="label">Not available here</Text>
              <Text variant="caption" muted>
                Channel surfing needs a build made by EAS with a channel baked in. Development
                builds, Expo Go, and web all run without expo-updates enabled, so there is nothing
                to switch.
              </Text>
            </View>
          </Card>
        ) : (
          <>
            {CHANNELS.map((channel) => (
              <ChannelRow
                key={channel}
                channel={channel}
                isActive={channel === activeChannel}
                isPending={channel === pending}
                disabled={pending !== null}
                onPress={() => surfTo(channel)}
              />
            ))}

            <Pressable
              onPress={resetToBuildDefault}
              disabled={pending !== null}
              style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1, paddingVertical: spacing.xs })}>
              <Text variant="caption" color={colors.accent} style={{ textAlign: 'center' }}>
                Reset to the channel this build shipped with
              </Text>
            </Pressable>
          </>
        )}

        {status ? (
          <Card>
            <Text variant="caption" muted>
              {status}
            </Text>
          </Card>
        ) : null}
      </View>
    </Screen>
  );
}

function RunningCard({ currentlyRunning }: { currentlyRunning: Updates.CurrentlyRunningInfo }) {
  const { spacing } = useTheme();

  return (
    <Card>
      <View style={{ gap: spacing.sm }}>
        <Text variant="label">Now running</Text>
        <DetailRow label="Channel" value={orNone(currentlyRunning.channel)} />
        <DetailRow
          label="Runtime version"
          value={orNone(currentlyRunning.runtimeVersion, 'unknown')}
        />
        <DetailRow label="Source" value={describeSource(currentlyRunning)} />
        <CopyableRow label="Update ID" value={currentlyRunning.updateId} />
        <DetailRow label="Published" value={formatDate(currentlyRunning.createdAt)} />
      </View>
    </Card>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  const { colors, spacing } = useTheme();

  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: spacing.md,
      }}>
      <Text variant="caption" muted style={{ flexShrink: 0 }}>
        {label}
      </Text>
      {/* A 36-character update ID does not fit beside its label, so let it wrap
          under itself rather than squeeze the label or overflow the card. */}
      <Text
        variant="caption"
        color={colors.text}
        style={{ flexShrink: 1, textAlign: 'right', fontFamily: Fonts.mono }}>
        {value}
      </Text>
    </View>
  );
}

/** Tapping an update ID copies the whole thing. */
function CopyableRow({ label, value }: { label: string; value?: string }) {
  const { copied, copy } = useCopy();

  if (!value) {
    return <DetailRow label={label} value="none" />;
  }

  return (
    <Pressable onPress={() => copy(value)} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
      <DetailRow label={copied ? `${label} — copied` : label} value={value} />
    </Pressable>
  );
}

type ChannelRowProps = {
  channel: Channel;
  isActive: boolean;
  isPending: boolean;
  disabled: boolean;
  onPress: () => void;
};

function ChannelRow({ channel, isActive, isPending, disabled, onPress }: ChannelRowProps) {
  const { colors, radius, spacing } = useTheme();

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => ({
        opacity: pressed ? 0.7 : disabled && !isPending ? 0.4 : 1,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: spacing.md,
        padding: spacing.md,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: isActive ? colors.accent : colors.border,
        backgroundColor: isActive ? colors.surfaceAlt : colors.surface,
      })}>
      <View style={{ flexShrink: 1, gap: 2 }}>
        <Text variant="label" style={{ fontFamily: Fonts.mono }}>
          {channel}
        </Text>
        <Text variant="caption" muted>
          {CHANNEL_BLURB[channel]}
        </Text>
      </View>

      {isPending ? (
        <ActivityIndicator color={colors.text} />
      ) : isActive ? (
        <SymbolView
          tintColor={colors.accent}
          name={{ ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check' }}
          size={20}
        />
      ) : (
        <SymbolView
          tintColor={colors.textMuted}
          name={{ ios: 'arrow.triangle.2.circlepath', android: 'sync', web: 'sync' }}
          size={16}
        />
      )}
    </Pressable>
  );
}

/** The channel comes back as an empty string, not undefined, when there is none. */
function orNone(value?: string, fallback = 'none') {
  return value ? value : fallback;
}

function describeSource(currentlyRunning: Updates.CurrentlyRunningInfo) {
  // In development the JS is streamed from Metro, so `isEmbeddedLaunch` is
  // false without a downloaded update behind it. Say what is actually running.
  if (__DEV__ && !currentlyRunning.updateId) {
    return 'dev server bundle';
  }
  return currentlyRunning.isEmbeddedLaunch ? 'bundle in the build' : 'downloaded update';
}

function formatDate(createdAt?: Date) {
  if (!createdAt) {
    return 'unknown';
  }
  // Device local time, to match the Update screen.
  return createdAt.toLocaleString();
}
