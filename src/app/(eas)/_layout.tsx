import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
} from '@expo-google-fonts/inter';
import { JetBrainsMono_400Regular, JetBrainsMono_500Medium } from '@expo-google-fonts/jetbrains-mono';
import { useFonts } from 'expo-font';
import { Redirect, Stack } from 'expo-router';
import { Platform } from 'react-native';

export default function Layout() {
  // Loaded here, not at the root, so the packing app never pays for the web
  // brand fonts. Screens render on the system stack until these land.
  useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    JetBrainsMono_400Regular,
    JetBrainsMono_500Medium,
  });

  // The bento page is a web-only demo surface. Native tab bars never show it,
  // so this only catches a deep link.
  if (Platform.OS !== 'web') {
    return <Redirect href="/" />;
  }
  return <Stack screenOptions={{ headerShown: false }} />;
}
