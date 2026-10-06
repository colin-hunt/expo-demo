import { useObserve } from 'expo-observe';
import { UpdatesScreen } from 'react-native-ota-debug-screens';
import { useEffect } from 'react';

import { useTheme } from '@/components/theme-provider';
import { BOTTOM_TAB_INSET } from '@/constants/theme';

/**
 * Everything `expo-updates` knows about the running bundle, plus check,
 * download, and reload. The screen itself comes from `react-native-ota-debug-screens`;
 * this route only themes it and keeps it clear of the floating tab bar.
 *
 * The crash test is on, to exercise the TestFlight feedback pipeline.
 */
export default function UpdateScreen() {
  const { markInteractive } = useObserve();

  useEffect(() => {
    markInteractive();
  }, [markInteractive]);

  const { colors } = useTheme();

  return <UpdatesScreen colors={colors} bottomInset={BOTTOM_TAB_INSET + 40} showCrashTest />;
}
