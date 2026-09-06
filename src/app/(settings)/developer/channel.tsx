import { FieldGroup, Icon, Text } from '@expo/ui';
import { useObserve } from 'expo-observe';
import * as Updates from 'expo-updates';
import { useCallback, useEffect, useState } from 'react';

import { useTheme } from '@/components/theme-provider';
import {
  ActionRow,
  Form,
  InfoRow,
  SectionNote,
  StackedRow,
  TabBarSpacer,
} from '@/components/ui/form';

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

const ICON_ACTIVE = Icon.select({
  ios: 'checkmark.circle.fill',
  android: import('@expo/material-symbols/check_circle.xml'),
});
const ICON_SWITCH = Icon.select({
  ios: 'arrow.triangle.2.circlepath',
  android: import('@expo/material-symbols/sync.xml'),
});
const ICON_RESET = Icon.select({
  ios: 'arrow.uturn.backward',
  android: import('@expo/material-symbols/history.xml'),
});

export default function ChannelScreen() {
  const { markInteractive } = useObserve();

  useEffect(() => {
    markInteractive();
  }, [markInteractive]);

  const { colors } = useTheme();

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

  const resetToBuildDefault = useCallback(() => {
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
    <Form>
      <FieldGroup.Section title="Running now">
        <InfoRow label="Channel" value={orNone(currentlyRunning.channel)} mono />
        <InfoRow
          label="Runtime version"
          value={orNone(currentlyRunning.runtimeVersion, 'unknown')}
          mono
        />
        <InfoRow label="Source" value={describeSource(currentlyRunning)} />
        <InfoRow label="Published" value={formatDate(currentlyRunning.createdAt)} />
        <StackedRow
          label="Update ID"
          value={orNone(currentlyRunning.updateId)}
          mono
          copyable
        />
      </FieldGroup.Section>

      {!Updates.isEnabled ? (
        <FieldGroup.Section title="Channels">
          <FieldGroup.SectionFooter>
            <SectionNote>
              Channel surfing needs a build made by EAS with a channel baked in. Development
              builds, Expo Go, and web all run without expo-updates enabled, so there is nothing
              to switch.
            </SectionNote>
            <TabBarSpacer />
          </FieldGroup.SectionFooter>
        </FieldGroup.Section>
      ) : (
        <>
          <FieldGroup.Section title="Channels">
            {CHANNELS.map((channel) => (
              <ActionRow
                key={channel}
                icon={channel === activeChannel ? ICON_ACTIVE : ICON_SWITCH}
                label={channel}
                detail={
                  channel === pending
                    ? 'Switching…'
                    : channel === activeChannel
                      ? 'Active'
                      : undefined
                }
                disabled={pending !== null}
                onPress={() => surfTo(channel)}
                tone={channel === activeChannel ? colors.accent : undefined}
              />
            ))}

            <FieldGroup.SectionFooter>
              <SectionNote>
                {CHANNELS.map((c) => `${c} — ${CHANNEL_BLURB[c]}`).join('\n\n')}
              </SectionNote>
            </FieldGroup.SectionFooter>
          </FieldGroup.Section>

          <FieldGroup.Section>
            <ActionRow
              icon={ICON_RESET}
              label="Reset to the build's own channel"
              disabled={pending !== null}
              onPress={resetToBuildDefault}
            />

            {status ? (
              <Text textStyle={{ fontSize: 14, color: colors.textMuted }}>{status}</Text>
            ) : null}

            <FieldGroup.SectionFooter>
              <SectionNote>
                One production build. Two update channels to surf between.
              </SectionNote>
              <TabBarSpacer />
            </FieldGroup.SectionFooter>
          </FieldGroup.Section>
        </>
      )}
    </Form>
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
