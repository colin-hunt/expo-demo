import { Link } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { useTheme } from '@/components/theme-provider';
import { Text } from '@/components/ui/text';
import { useMarkInteractive } from '@/hooks/use-mark-interactive';

export function ProductPage({ title, children }: { title: string; children?: React.ReactNode }) {
  const { colors, spacing } = useTheme();
  useMarkInteractive();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{
        width: '100%',
        maxWidth: 960,
        alignSelf: 'center',
        padding: spacing.xl,
        gap: spacing.lg,
      }}>
      <Link href="/eas">
        <Text variant="label" color={colors.accent}>
          ← All EAS products
        </Text>
      </Link>
      <Text variant="caption" muted>
        EAS
      </Text>
      <Text variant="title">{title}</Text>
      <View style={{ gap: spacing.md }}>{children}</View>
    </ScrollView>
  );
}
