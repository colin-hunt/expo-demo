import { Link } from 'expo-router';
import { useState } from 'react';
import { Pressable, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';

import { Art } from './art';
import { layoutForWidth, useEasTheme, type EasLayout } from './design';
import { EasText, GlyphBadge, asViewStyle } from './primitives';
import { EAS_GRID, EAS_PRODUCTS, type Cell, type EasProduct } from '@/constants/eas-products';

/**
 * Fills whatever height its parent gives it. Rows are equal fractions, so the
 * grid fits the viewport at every width instead of scrolling; tiles get denser
 * as the layout gets smaller.
 */
export function BentoGrid() {
  const { color, space } = useEasTheme();
  const { width } = useWindowDimensions();
  const [gridHeight, setGridHeight] = useState(0);
  const layout = layoutForWidth(width);
  const { columns, rows } = EAS_GRID[layout];
  const gap = layout === 'small' ? space[2] : space[3];
  const padding = layout === 'small' ? space[3] : space[4];
  const rowHeight = Math.max(0, (gridHeight - gap * (rows - 1)) / rows);

  return (
    <View style={{ flex: 1, minHeight: 0, backgroundColor: color.page, padding }}>
      <View
        onLayout={(e: LayoutChangeEvent) => setGridHeight(e.nativeEvent.layout.height)}
        style={asViewStyle({
          flex: 1,
          minHeight: 0,
          display: 'grid',
          gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
          gap,
        })}>
        {gridHeight > 0
          ? EAS_PRODUCTS.map((product, index) => (
              <Tile
                key={product.slug}
                product={product}
                hero={index === 0}
                layout={layout}
                rowHeight={rowHeight}
              />
            ))
          : null}
      </View>
    </View>
  );
}

type Shape = 'hero' | 'wide' | 'tall' | 'block' | 'cell';

function shapeOf(cell: Cell, hero: boolean): Shape {
  if (hero) return 'hero';
  if (cell.columnSpan >= 2 && cell.rowSpan >= 2) return 'block';
  if (cell.columnSpan >= 2) return 'wide';
  if (cell.rowSpan >= 2) return 'tall';
  return 'cell';
}

function Tile({
  product,
  hero,
  layout,
  rowHeight,
}: {
  product: EasProduct;
  hero: boolean;
  layout: EasLayout;
  rowHeight: number;
}) {
  const { color, radius, space, motion } = useEasTheme();
  const [hovered, setHovered] = useState(false);
  const cell = product.tile[layout];
  const shape = shapeOf(cell, hero);
  const tileHeight = rowHeight * cell.rowSpan;
  const dense = tileHeight < 130;
  const pad = layout === 'small' ? space[4] : space[6];

  const showArt =
    !!product.art &&
    (product.art.kind === 'drawn' ? tileHeight >= 130 : tileHeight >= (shape === 'wide' ? 150 : 220) && shape !== 'cell');
  // In a single cell the art takes the badge's place; it carries the glyph itself.
  const showBadge = !(showArt && shape === 'cell');
  // A one-column tile wraps the tagline onto four lines or so; below this
  // height it would only fit clipped, so it is dropped rather than truncated.
  const showTagline =
    layout !== 'small' && shape !== 'cell' && tileHeight >= (shape === 'tall' ? 400 : 200);
  const nameVariant =
    shape === 'hero' && layout === 'large'
      ? 'display'
      : shape === 'hero' || shape === 'block'
        ? 'title'
        : dense
          ? 'subheading'
          : 'heading';
  // Only a wide tile splits left text from right illustration; every other
  // shape stacks the illustration above the text.
  const textWidth = showArt && shape === 'wide' ? '50%' : '100%';

  return (
    <Link href={`/eas/${product.slug}`} asChild>
      <Pressable
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        style={asViewStyle({
          gridColumn: `${cell.column} / span ${cell.columnSpan}`,
          gridRow: `${cell.row} / span ${cell.rowSpan}`,
          minHeight: 0,
          overflow: 'hidden',
          padding: pad,
          justifyContent: 'space-between',
          borderRadius: hero ? radius.hero : radius.card,
          backgroundColor: hovered ? color.surfaceHover : color.surface,
          transitionProperty: 'background-color',
          transitionDuration: motion.duration,
          transitionTimingFunction: motion.ease,
        })}>
        {showArt ? <Illustration product={product} shape={shape} /> : null}
        {showBadge ? <GlyphBadge name={product.slug} size={dense ? 32 : 40} /> : <View />}
        <View style={{ gap: space[1], maxWidth: textWidth }}>
          <EasText variant={nameVariant}>{product.name}</EasText>
          {showTagline ? (
            <EasText variant="body" tone="secondary" numberOfLines={shape === 'tall' ? 4 : 3}>
              {product.tagline}
            </EasText>
          ) : null}
        </View>
      </Pressable>
    </Link>
  );
}

/**
 * A region of the tile the art is contained in. Illustrations have transparent
 * backgrounds and drawings scale to fit, so letterboxing inside the region is
 * invisible and no aspect-ratio math is needed. react-native-web would
 * otherwise size an Image from its intrinsic pixels, so both dimensions come
 * from the region.
 */
function Illustration({ product, shape }: { product: EasProduct; shape: Shape }) {
  const region = {
    hero: { top: '8%', left: '6%', right: '6%', height: '54%' },
    block: { top: '8%', left: '42%', right: '6%', height: '58%' },
    wide: { top: '10%', bottom: '10%', right: '5%', width: '44%' },
    tall: { top: '14%', left: '8%', right: '8%', height: '40%' },
    cell: { top: '10%', left: '10%', right: '10%', height: '42%' },
  }[shape];

  return (
    <View style={[{ position: 'absolute' }, region as object]}>
      <Art art={product.art!} />
    </View>
  );
}
