import { useObserve } from 'expo-observe';
import { ChannelsScreen, type ChannelOption } from 'react-native-ota-debug-screens';
import { useEffect } from 'react';

import { useTheme } from '@/components/theme-provider';
import { BOTTOM_TAB_INSET } from '@/constants/theme';

/**
 * The channels a tester can surf between. Both are served by the same
 * production binary: the build ships with `expo-channel-name: production`
 * baked in, and `react-native-ota-debug-screens` swaps that header at runtime so one
 * TestFlight install can pull staging's updates off `preview` and then go back
 * to what App Store users are running.
 */
const CHANNELS: ChannelOption[] = [
  {
    name: 'preview',
    description: 'Updates published from staging. What is queued up for the next release.',
  },
  {
    name: 'production',
    description: 'Updates published from main. What App Store users are running.',
  },
];

export default function ChannelScreen() {
  const { markInteractive } = useObserve();

  useEffect(() => {
    markInteractive();
  }, [markInteractive]);

  const { colors } = useTheme();

  return (
    <ChannelsScreen channels={CHANNELS} colors={colors} bottomInset={BOTTOM_TAB_INSET + 40} />
  );
}
