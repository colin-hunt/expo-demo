import { Image, ScrollView, View, useWindowDimensions } from 'react-native';

import { layoutForWidth, useEasTheme } from './design';
import { EasText, Pill, Surface, Terminal } from './primitives';
import { findEasProduct, type EasProductSlug } from '@/constants/eas-products';
import { useMarkInteractive } from '@/hooks/use-mark-interactive';

/**
 * The leaf page shell. Header, command, and illustration come from the product
 * record; the demo itself goes in `children`.
 */
export function ProductPage({
  slug,
  children,
}: {
  slug: EasProductSlug;
  children?: React.ReactNode;
}) {
  const { color, space } = useEasTheme();
  const { width } = useWindowDimensions();
  const layout = layoutForWidth(width);
  const product = findEasProduct(slug);
  useMarkInteractive();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: color.page }}
      contentContainerStyle={{
        width: '100%',
        maxWidth: 1200,
        alignSelf: 'center',
        padding: layout === 'small' ? space[4] : space[10],
        gap: layout === 'small' ? space[6] : space[8],
      }}>
      <Pill label="EAS" glyph="chevron-left" href="/eas" />

      <View style={{ gap: space[3], maxWidth: 720 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
          <EasText variant="eyebrow" tone="tertiary">
            EAS
          </EasText>
          <EasText variant="eyebrow" tone="tertiary">
            /
          </EasText>
          <EasText variant="eyebrow" tone="tertiary">
            {product.name}
          </EasText>
        </View>
        <EasText variant={layout === 'small' ? 'title' : 'display'}>{product.name}</EasText>
        <EasText variant="body" tone="secondary" style={{ fontSize: 18, lineHeight: 28 }}>
          {product.tagline}
        </EasText>
      </View>

      <Terminal command={product.command} />

      {product.image ? (
        <Surface style={{ padding: space[8], alignItems: 'center' }}>
          <View style={{ width: '100%', maxWidth: 420, aspectRatio: product.image.aspectRatio }}>
            <Image
              source={product.image.source}
              resizeMode="contain"
              style={{ width: '100%', height: '100%' }}
            />
          </View>
        </Surface>
      ) : null}

      {children}
    </ScrollView>
  );
}
