// First import in the app: it installs the globals the static web render needs
// before any other module can reach for them.
import '@/polyfills';

import { Observe, ObserveErrorBoundary, ObserveRoot } from 'expo-observe';
import * as SplashScreen from 'expo-splash-screen';
import * as Updates from 'expo-updates';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import AppTabs from '@/components/app-tabs';
import { ErrorFallback } from '@/components/error-fallback';
import { ThemeProvider } from '@/components/theme-provider';
import { UpdateBanner } from '@/components/update-banner';
import { getDb } from '@/db';

SplashScreen.preventAutoHideAsync();

// Must run at module scope, before any screen mounts. Each call replaces the
// whole configuration, so every option lives in this one call.
Observe.configure({
  // Release builds all report NODE_ENV=production, so the update channel is
  // what tells production, preview, and development apart in the dashboard.
  environment: Updates.channel || undefined,
  integrations: {
    // Tag slugs are tag names the user typed, so they stay out of the
    // exported route params like every other piece of user content.
    'expo-router': { filteredParams: ['slug'] },
  },
  // The app is offline-first, so the only requests worth timing are the
  // update checks. Every recorded span counts toward the event quota.
  networkTraces: { filter: { hosts: ['u.expo.dev'] } },
});

function RootLayout() {
  // The theme and every screen read from SQLite, so the tabs stay unmounted
  // until the database has opened and migrated.
  const [isReady, setReady] = useState(false);

  useEffect(() => {
    getDb()
      .catch((error) => {
        console.error('DB init failed', error);
        Observe.reportError(error);
      })
      .finally(() => {
        setReady(true);
        SplashScreen.hideAsync();
      });
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <KeyboardProvider>
          <ThemeProvider>
            {/* Inside ThemeProvider so the fallback can read the theme. */}
            <ObserveErrorBoundary fallback={({ resetError }) => <ErrorFallback resetError={resetError} />}>
              {isReady ? <AppTabs /> : <View style={{ flex: 1 }} />}
            </ObserveErrorBoundary>
            {/* After the tabs, so it draws on top of every screen. */}
            {isReady && <UpdateBanner />}
          </ThemeProvider>
        </KeyboardProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

export default ObserveRoot.wrap(RootLayout);
