import * as Updates from 'expo-updates';
import { View } from 'react-native';

import { useTheme } from '@/components/theme-provider';
import { Text } from '@/components/ui/text';
import { BRAND, RELEASE_NOTE } from '@/constants/brand';

/** Shows the release workflow's note when the running bundle carries one. */
export function ReleaseNote() {
  const { colors, spacing } = useTheme();
  if (!RELEASE_NOTE) return null;

  return (
    <View style={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.sm }}>
      <Text variant="caption" color={colors.accent} style={{ fontWeight: '600' }}>
        {[BRAND?.name, RELEASE_NOTE, Updates.updateId && `update ${Updates.updateId}`]
          .filter(Boolean)
          .join(' · ')}
      </Text>
    </View>
  );
}
