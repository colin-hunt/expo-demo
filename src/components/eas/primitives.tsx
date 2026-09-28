import { Link, type Href } from 'expo-router';
import { useState } from 'react';
import {
  Pressable,
  Text as RNText,
  View,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { useEasTheme, type EasTypeVariant } from './design';
import { Glyph, type EasGlyph } from './icons';

// react-native-web forwards CSS it does not model (grid, transitions) to the
// DOM, but the RN types reject it. Web-only files, so this cast is the whole
// story.
export type WebStyle = Record<string, unknown>;
export const asViewStyle = (style: WebStyle) => style as ViewStyle;

type Tone = 'default' | 'secondary' | 'tertiary' | 'accent' | 'onInk';

export function EasText({
  variant = 'body',
  tone = 'default',
  style,
  ...rest
}: TextProps & { variant?: EasTypeVariant; tone?: Tone; style?: StyleProp<TextStyle> }) {
  const { color, type } = useEasTheme();
  const toneColor = {
    default: color.text,
    secondary: color.textSecondary,
    tertiary: color.textTertiary,
    accent: color.accent,
    onInk: color.onInk,
  }[tone];
  return <RNText {...rest} style={[type[variant], { color: toneColor }, style]} />;
}

export function Surface({
  children,
  radius = 'card',
  raised,
  style,
}: {
  children: React.ReactNode;
  radius?: 'hero' | 'card' | 'control';
  raised?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { color, radius: r } = useEasTheme();
  return (
    <View
      style={[
        {
          backgroundColor: raised ? color.surfaceRaised : color.surface,
          borderRadius: r[radius],
          overflow: 'hidden',
        },
        style,
      ]}>
      {children}
    </View>
  );
}

/** An `expo.dev`-style pill: raised surface, glyph, caption. Links when given an href. */
export function Pill({ label, glyph, href }: { label: string; glyph?: EasGlyph; href?: Href }) {
  const { color, radius, space, motion } = useEasTheme();
  const [hovered, setHovered] = useState(false);

  const body = (
    <Pressable
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={asViewStyle({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[2],
        alignSelf: 'flex-start',
        paddingVertical: space[2],
        paddingHorizontal: space[4],
        borderRadius: radius.pill,
        backgroundColor: hovered ? color.surfaceHover : color.surfaceRaised,
        transitionProperty: 'background-color',
        transitionDuration: motion.duration,
        transitionTimingFunction: motion.ease,
      })}>
      {glyph ? <Glyph name={glyph} size={16} color={color.text} /> : null}
      <EasText variant="caption">{label}</EasText>
    </Pressable>
  );

  return href ? (
    <Link href={href} asChild>
      {body}
    </Link>
  ) : (
    body
  );
}

/** The black command block from expo.dev product pages. */
export function Terminal({ command }: { command: string }) {
  const { color, radius, space } = useEasTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        backgroundColor: color.ink,
        borderRadius: radius.card,
        paddingVertical: space[5],
        paddingHorizontal: space[6],
      }}>
      <EasText variant="code" tone="onInk" style={{ opacity: 0.5 }}>
        $
      </EasText>
      <EasText variant="code" tone="onInk" selectable>
        {command}
      </EasText>
    </View>
  );
}

/** The rounded glyph badge that sits in the corner of a card. */
export function GlyphBadge({ name, size = 40 }: { name: EasGlyph; size?: number }) {
  const { color, radius } = useEasTheme();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius.control,
        backgroundColor: color.surfaceRaised,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Glyph name={name} size={Math.round(size * 0.5)} color={color.text} />
    </View>
  );
}
