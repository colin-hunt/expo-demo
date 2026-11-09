import * as Updates from 'expo-updates';
import { useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/components/theme-provider';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { RADIUS, SPACING } from '@/constants/theme';

/**
 * Checks for an update whenever the app comes back to the foreground, and
 * downloads it if there is one.
 *
 * The native startup check already covers a cold launch, so this only reacts
 * to the background → active transition. A development build or the web has no
 * update server to ask, and every call below rejects there.
 */
function useCheckOnForeground() {
  const inFlight = useRef(false);

  useEffect(() => {
    if (__DEV__ || Platform.OS === 'web' || !Updates.isEnabled) return;

    let previous = AppState.currentState;
    const subscription = AppState.addEventListener('change', (next) => {
      const cameBack = previous.match(/inactive|background/) && next === 'active';
      previous = next;
      if (!cameBack || inFlight.current) return;

      inFlight.current = true;
      (async () => {
        const check = await Updates.checkForUpdateAsync();
        if (check.isAvailable) await Updates.fetchUpdateAsync();
      })()
        // A failed check is almost always no network. `useUpdates` already
        // carries the error, and the next foreground tries again.
        .catch((error) => console.warn('Update check failed', error))
        .finally(() => {
          inFlight.current = false;
        });
    });

    return () => subscription.remove();
  }, []);
}

const OFFSCREEN = 160;

/**
 * Slides the banner in while `visible` and out after it, and returns null once
 * it is fully out, so the banner unmounts.
 *
 * React Native's `Animated`, not Reanimated: worklets 0.13 can crash in
 * `cleanupRuntimeAware` while `reloadAsync` tears the runtime down
 * (software-mansion/react-native-reanimated#11018), and this banner is what
 * calls `reloadAsync`. The native driver is not available on the web.
 */
function useSlide(visible: boolean) {
  const [progress] = useState(() => new Animated.Value(0));
  const [mounted, setMounted] = useState(false);
  // Mount in the same render that shows the banner, so the slide in starts
  // from the first frame. Unmounting waits for the slide out to finish.
  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    // Eased, not sprung: a notice should settle, not bounce.
    const animation = Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: visible ? 280 : 200,
      easing: visible ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start(({ finished }) => {
      if (finished && !visible) setMounted(false);
    });
    return () => animation.stop();
  }, [visible, progress]);

  return mounted ? progress : null;
}

/**
 * A banner that drops in from the top once an update has been downloaded.
 * Tapping it reloads onto the update; the close button hides it until the next
 * update, and the downloaded one still applies on the next cold start.
 */
export function UpdateBanner() {
  useCheckOnForeground();

  const { isUpdatePending, downloadedUpdate, isRestarting } = Updates.useUpdates();
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();

  // A rollback directive has no update ID, but every downloaded update has a
  // creation time, so that is what a dismissal remembers.
  const updateKey = downloadedUpdate?.createdAt.getTime() ?? null;
  const [dismissedKey, setDismissedKey] = useState<number | null>(null);

  const visible = isUpdatePending && dismissedKey !== updateKey;
  const progress = useSlide(visible);

  const reload = () => {
    Updates.reloadAsync({
      reloadScreenOptions: { backgroundColor: colors.bg, spinner: { color: colors.accent }, fade: true },
    }).catch((error) => console.warn('Reload failed', error));
  };

  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { paddingTop: insets.top + SPACING.sm }]}>
      {progress && (
        <Animated.View
          style={{
            alignSelf: 'center',
            width: '100%',
            maxWidth: 520,
            paddingHorizontal: SPACING.md,
            transform: [
              {
                translateY: progress.interpolate({
                  inputRange: [0, 1],
                  // Far enough up to clear the status bar and the shadow.
                  outputRange: [-(insets.top + OFFSCREEN), 0],
                }),
              },
            ],
          }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: colors.elevated,
              borderRadius: RADIUS.lg,
              boxShadow:
                scheme === 'dark' ? '0 6px 24px rgba(0, 0, 0, 0.5)' : '0 6px 24px rgba(25, 24, 21, 0.16)',
            }}>
            <Pressable
              onPress={reload}
              disabled={isRestarting}
              accessibilityRole="button"
              accessibilityLabel="Update downloaded. Tap to restart and apply it."
              style={({ pressed }) => ({
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                gap: SPACING.md,
                paddingVertical: SPACING.md,
                paddingLeft: SPACING.lg,
                opacity: pressed ? 0.6 : 1,
              })}>
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: RADIUS.pill,
                  backgroundColor: colors.accentSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Icon ios="arrow.down.circle.fill" android="download" size={20} color={colors.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="label">Update ready</Text>
                <Text variant="caption" muted>
                  {isRestarting ? 'Restarting…' : 'Tap to restart with the latest version.'}
                </Text>
              </View>
            </Pressable>
            <Pressable
              onPress={() => setDismissedKey(updateKey)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Dismiss"
              style={({ pressed }) => ({ padding: SPACING.lg, opacity: pressed ? 0.5 : 1 })}>
              <Icon ios="xmark" android="close" size={14} />
            </Pressable>
          </View>
        </Animated.View>
      )}
    </View>
  );
}
