// First import in the app: it installs the globals the static web render needs
// before any other module can reach for them.
import '@/polyfills';

import { Observe, ObserveRoot } from 'expo-observe';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import AppTabs from '@/components/app-tabs';
import { ThemeProvider } from '@/components/theme-provider';
import { getDb } from '@/db';

SplashScreen.preventAutoHideAsync();

// Must run at module scope, before any screen mounts.
Observe.configure({
  integrations: { 'expo-router': true },
});

function RootLayout() {
  // The theme and every screen read from SQLite, so the tabs stay unmounted
  // until the database has opened and migrated.
  const [isReady, setReady] = useState(false);

  useEffect(() => {
    getDb()
      .catch((error) => {
        console.error('DB init failed', error);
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
          <ThemeProvider>{isReady ? <AppTabs /> : <View style={{ flex: 1 }} />}</ThemeProvider>
        </KeyboardProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

export default ObserveRoot.wrap(RootLayout);
