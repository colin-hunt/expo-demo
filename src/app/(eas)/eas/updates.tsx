import { View } from 'react-native';

import { ProductPage } from '@/components/eas/product-page';
import { EasText, LinkRow, Surface } from '@/components/eas/primitives';
import { useEasTheme } from '@/components/eas/design';
import { UPDATES_TROUBLESHOOTING } from '@/constants/eas-updates-troubleshooting';

export default function UpdatesPage() {
  const { space } = useEasTheme();
  return (
    <ProductPage slug="updates">
      <View style={{ gap: space[3] }}>
        <EasText variant="eyebrow" tone="tertiary">
          Troubleshooting
        </EasText>
        <Surface>
          {UPDATES_TROUBLESHOOTING.map((item) => (
            <LinkRow key={item.slug} label={item.title} href="/eas/updates/troubleshooting" />
          ))}
        </Surface>
      </View>
    </ProductPage>
  );
}
