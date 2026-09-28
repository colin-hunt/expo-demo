import { ScrollView } from 'react-native';

import { BentoGrid } from '@/components/eas/bento-grid';
import { useTheme } from '@/components/theme-provider';
import { useMarkInteractive } from '@/hooks/use-mark-interactive';

export default function EasIndex() {
  const { colors, spacing } = useTheme();
  useMarkInteractive();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{
        width: '100%',
        maxWidth: 1400,
        alignSelf: 'center',
        padding: spacing.lg,
      }}>
      <BentoGrid />
    </ScrollView>
  );
}
