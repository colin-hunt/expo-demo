import { Redirect, Stack } from 'expo-router';
import { Platform } from 'react-native';

export default function Layout() {
  // The bento page is a web-only demo surface. Native tab bars never show it,
  // so this only catches a deep link.
  if (Platform.OS !== 'web') {
    return <Redirect href="/" />;
  }
  return <Stack screenOptions={{ headerShown: false }} />;
}
