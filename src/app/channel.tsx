import { useObserve } from 'expo-observe';
import { SymbolView } from 'expo-symbols';
import * as Updates from 'expo-updates';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { WebBadge } from '@/components/web-badge';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useCopy } from '@/hooks/use-copy';
import { useTheme } from '@/hooks/use-theme';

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

  const theme = useTheme();
  const safeAreaInsets = useSafeAreaInsets();
  const insets = {
    ...safeAreaInsets,
    bottom: safeAreaInsets.bottom + BottomTabInset + Spacing.three,
  };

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

  const contentPlatformStyle = Platform.select({
    android: {
      paddingTop: insets.top,
      paddingLeft: insets.left,
      paddingRight: insets.right,
      paddingBottom: insets.bottom,
    },
    web: {
      paddingTop: Spacing.six,
      paddingBottom: Spacing.four,
    },
  });

  return (
    <ScrollView
      style={[styles.scrollView, { backgroundColor: theme.background }]}
      contentInset={insets}
      contentContainerStyle={[styles.contentContainer, contentPlatformStyle]}>
      <ThemedView style={styles.container}>
        <ThemedView style={styles.titleContainer}>
          <ThemedText type="subtitle">Channels</ThemedText>
          <ThemedText style={styles.centerText} themeColor="textSecondary">
            One production build.{'\n'}Two update channels to surf between.
          </ThemedText>
        </ThemedView>

        <ThemedView style={styles.sectionsWrapper}>
          <RunningCard currentlyRunning={currentlyRunning} />

          {!Updates.isEnabled ? (
            <ThemedView type="backgroundElement" style={styles.notice}>
              <ThemedText type="smallBold">Not available here</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Channel surfing needs a build made by EAS with a channel baked in. Development
                builds, Expo Go, and web all run without <ThemedText type="code">expo-updates</ThemedText>{' '}
                enabled, so there is nothing to switch.
              </ThemedText>
            </ThemedView>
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
                style={({ pressed }) => pressed && styles.pressed}>
                <ThemedText type="linkPrimary" style={styles.centerText}>
                  Reset to the channel this build shipped with
                </ThemedText>
              </Pressable>
            </>
          )}

          {status ? (
            <ThemedView type="backgroundElement" style={styles.notice}>
              <ThemedText type="small" themeColor="textSecondary">
                {status}
              </ThemedText>
            </ThemedView>
          ) : null}
        </ThemedView>

        {Platform.OS === 'web' && <WebBadge />}
      </ThemedView>
    </ScrollView>
  );
}

function RunningCard({
  currentlyRunning,
}: {
  currentlyRunning: Updates.CurrentlyRunningInfo;
}) {
  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <ThemedText type="smallBold">Now running</ThemedText>
      <DetailRow label="Channel" value={orNone(currentlyRunning.channel)} />
      <DetailRow label="Runtime version" value={orNone(currentlyRunning.runtimeVersion, 'unknown')} />
      <DetailRow label="Source" value={describeSource(currentlyRunning)} />
      <CopyableRow label="Update ID" value={currentlyRunning.updateId} />
      <DetailRow label="Published" value={formatDate(currentlyRunning.createdAt)} />
    </ThemedView>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <ThemedView type="backgroundElement" style={styles.detailRow}>
      <ThemedText type="small" themeColor="textSecondary" style={styles.detailLabel}>
        {label}
      </ThemedText>
      <ThemedText type="code" style={styles.detailValue}>
        {value}
      </ThemedText>
    </ThemedView>
  );
}

/**
 * An update ID is 36 characters, so it gets its own line rather than being
 * squeezed against its label. Tapping it copies the whole thing.
 */
function CopyableRow({ label, value }: { label: string; value?: string }) {
  const { copied, copy } = useCopy();

  if (!value) {
    return <DetailRow label={label} value="none" />;
  }

  return (
    <Pressable onPress={() => copy(value)} style={({ pressed }) => pressed && styles.pressed}>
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
  const theme = useTheme();

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [pressed && styles.pressed, disabled && !isPending && styles.dimmed]}>
      <ThemedView
        type={isActive ? 'backgroundSelected' : 'backgroundElement'}
        style={styles.channelRow}>
        <ThemedView type={isActive ? 'backgroundSelected' : 'backgroundElement'}>
          <ThemedText type="code">{channel}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.channelBlurb}>
            {CHANNEL_BLURB[channel]}
          </ThemedText>
        </ThemedView>

        {isPending ? (
          <ActivityIndicator color={theme.text} />
        ) : isActive ? (
          <SymbolView
            tintColor={theme.text}
            name={{ ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check' }}
            size={20}
          />
        ) : (
          <SymbolView
            tintColor={theme.textSecondary}
            name={{ ios: 'arrow.triangle.2.circlepath', android: 'sync', web: 'sync' }}
            size={16}
          />
        )}
      </ThemedView>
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
  // Device local time, to match the Update tab.
  return createdAt.toLocaleString();
}

const styles = StyleSheet.create({
  scrollView: {
    flex: 1,
  },
  contentContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
  },
  container: {
    maxWidth: MaxContentWidth,
    flexGrow: 1,
  },
  titleContainer: {
    gap: Spacing.three,
    alignItems: 'center',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.six,
  },
  centerText: {
    textAlign: 'center',
  },
  sectionsWrapper: {
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
  },
  card: {
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Spacing.three,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.three,
  },
  detailLabel: {
    flexShrink: 0,
  },
  // A 36-character update ID does not fit beside its label, so let it wrap
  // under itself rather than squeeze the label or overflow the card.
  detailValue: {
    flexShrink: 1,
    textAlign: 'right',
  },
  channelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Spacing.three,
  },
  channelBlurb: {
    maxWidth: 260,
  },
  notice: {
    gap: Spacing.one,
    padding: Spacing.three,
    borderRadius: Spacing.three,
  },
  pressed: {
    opacity: 0.7,
  },
  dimmed: {
    opacity: 0.4,
  },
});
