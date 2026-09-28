import { Link } from 'expo-router';
import { useState } from 'react';
import { Pressable, View, useWindowDimensions, type ViewStyle } from 'react-native';

import { useTheme } from '@/components/theme-provider';
import { Text } from '@/components/ui/text';
import { EAS_PRODUCTS, GRID_COLUMNS, GRID_ROWS, type EasProduct } from '@/constants/eas-products';

const WIDE_BREAKPOINT = 1024;
const TWO_COLUMN_BREAKPOINT = 640;
const ROW_HEIGHT = 200;

// react-native-web forwards grid properties to the DOM, but the RN style types
// do not know them. Web-only file, so the cast is the whole story.
type WebStyle = Record<string, unknown>;

export function BentoGrid() {
  const { spacing } = useTheme();
  const { width } = useWindowDimensions();
  const layout = width >= WIDE_BREAKPOINT ? 'wide' : width >= TWO_COLUMN_BREAKPOINT ? 'two' : 'one';

  const gridStyle: WebStyle =
    layout === 'wide'
      ? {
          display: 'grid',
          gridTemplateColumns: `repeat(${GRID_COLUMNS}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${GRID_ROWS}, ${ROW_HEIGHT}px)`,
          gap: spacing.md,
        }
      : {
          display: 'grid',
          gridTemplateColumns: layout === 'two' ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)',
          gridAutoRows: `${ROW_HEIGHT}px`,
          gap: spacing.md,
        };

  return (
    <View style={gridStyle as ViewStyle}>
      {EAS_PRODUCTS.map((product, index) => (
        <Tile key={product.slug} product={product} hero={index === 0} layout={layout} />
      ))}
    </View>
  );
}

function Tile({
  product,
  hero,
  layout,
}: {
  product: EasProduct;
  hero: boolean;
  layout: 'wide' | 'two' | 'one';
}) {
  const { colors, radius, spacing } = useTheme();
  const { tile } = product;
  const [hovered, setHovered] = useState(false);

  const placement: WebStyle =
    layout === 'wide'
      ? {
          gridColumn: `${tile.column} / span ${tile.columnSpan}`,
          gridRow: `${tile.row} / span ${tile.rowSpan}`,
        }
      : hero
        ? { gridColumn: '1 / -1', gridRow: 'span 2' }
        : {};

  // `Link asChild` merges the child's style with an object spread, so a style
  // function becomes `{}`. Hover is tracked by hand and the style stays an object.
  const style: WebStyle = {
    ...placement,
    backgroundColor: hovered ? colors.surfaceAlt : colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    justifyContent: 'space-between',
    transitionProperty: 'background-color, transform',
    transitionDuration: '150ms',
    transform: [{ scale: hovered ? 1.01 : 1 }],
  };

  return (
    <Link href={`/eas/${product.slug}`} asChild>
      <Pressable
        style={style as ViewStyle}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}>
        <Text variant="caption" muted>
          EAS
        </Text>
        <Text
          variant={hero ? 'title' : 'heading'}
          color={hero ? colors.accent : colors.text}
          style={hero ? { fontSize: 40, lineHeight: 44 } : undefined}>
          {product.name}
        </Text>
      </Pressable>
    </Link>
  );
}
