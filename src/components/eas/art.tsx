import { useState } from 'react';
import { Image, View, type LayoutChangeEvent } from 'react-native';

import { easFont, useEasTheme } from './design';
import { glyphPath, type EasGlyph } from './icons';
import type { EasProduct } from '@/constants/eas-products';

/**
 * Illustrations drawn from the design tokens, for products expo.dev has no
 * transparent artwork for. Each fills whatever box it is given and keeps its
 * own proportions inside it, like a contained image.
 */
export type DrawnArtName =
  | 'workflow-graph'
  | 'build-tools'
  | 'app-stores'
  | 'store-listing'
  | 'insights-chart'
  | 'push-banner'
  | 'observe-metrics'
  | 'hosting-browser';

export function DrawnArt({ name }: { name: DrawnArtName }) {
  switch (name) {
    case 'workflow-graph':
      return <WorkflowGraph />;
    case 'build-tools':
      return (
        <AppIconPair
          left={{ source: require('@/assets/images/eas/logos/xcode.png'), bleed: true }}
          right={{ source: require('@/assets/images/eas/logos/android-studio.svg') }}
        />
      );
    case 'app-stores':
      return (
        <AppIconPair
          left={{ source: require('@/assets/images/eas/logos/app-store.svg'), bleed: true }}
          right={{ source: require('@/assets/images/eas/logos/google-play.svg') }}
        />
      );
    case 'store-listing':
      return <StoreListing />;
    case 'insights-chart':
      return <InsightsChart />;
    case 'push-banner':
      return <PushBanner />;
    case 'observe-metrics':
      return <ObserveMetrics />;
    case 'hosting-browser':
      return <HostingBrowser />;
  }
}

const FILL = { width: '100%', height: '100%' } as const;

/** Any product art, filling the box it is given. */
export function Art({ art }: { art: NonNullable<EasProduct['art']> }) {
  const { color, radius } = useEasTheme();
  if (art.kind === 'drawn') return <DrawnArt name={art.name} />;
  const image = <Image source={art.source} resizeMode="contain" style={FILL} />;
  if (!art.framed) return image;
  return (
    <View style={[FILL, { alignItems: 'center', justifyContent: 'center' }]}>
      <View
        style={{
          height: '100%',
          maxWidth: '100%',
          aspectRatio: art.aspectRatio,
          borderRadius: radius.control,
          borderWidth: 1,
          borderColor: color.hairline,
          backgroundColor: '#ffffff',
          overflow: 'hidden',
        }}>
        {image}
      </View>
    </View>
  );
}

/* ---------------------------------------------------------------- logos --- */

type AppIconSource = { source: number; bleed?: boolean };

/** Two app icons side by side, sized to the box they are given. */
function AppIconPair({ left, right }: { left: AppIconSource; right: AppIconSource }) {
  const { space } = useEasTheme();
  const [box, setBox] = useState({ width: 0, height: 0 });
  const gap = space[4];
  const size = Math.max(0, Math.min(box.height, (box.width - gap) / 2, 160));

  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setBox(e.nativeEvent.layout)}
      style={[FILL, { flexDirection: 'row', gap, alignItems: 'center', justifyContent: 'center' }]}>
      {size > 0 ? (
        <>
          <AppIcon {...left} size={size} />
          <AppIcon {...right} size={size} />
        </>
      ) : null}
    </View>
  );
}

/** A rounded-square app icon. `bleed` art already carries its own square. */
function AppIcon({ source, bleed, size }: AppIconSource & { size: number }) {
  const { color, scheme } = useEasTheme();
  const radius = size * 0.225;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        overflow: 'hidden',
        backgroundColor: bleed ? 'transparent' : scheme === 'dark' ? color.surfaceRaised : color.surface,
        borderWidth: bleed ? 0 : 1,
        borderColor: color.hairline,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Image
        source={source}
        resizeMode={bleed ? 'cover' : 'contain'}
        style={bleed ? FILL : { width: '62%', height: '62%' }}
      />
    </View>
  );
}

/* ------------------------------------------------------------- drawings --- */

function useInk() {
  const { color, scheme } = useEasTheme();
  return {
    node: scheme === 'dark' ? color.surfaceRaised : color.surface,
    stroke: color.hairline,
    text: color.text,
    muted: color.textTertiary,
    accent: color.accent,
    accentSoft: color.accentSoft,
    success: scheme === 'dark' ? '#30d158' : '#1f8a3b',
    successSoft: scheme === 'dark' ? '#0f2d19' : '#e8f7ec',
  };
}

function Svg({ viewBox, children }: { viewBox: string; children: React.ReactNode }) {
  return (
    <svg viewBox={viewBox} width="100%" height="100%" preserveAspectRatio="xMidYMid meet" aria-hidden>
      {children}
    </svg>
  );
}

function GlyphPath({ name, x, y, size, color }: { name: EasGlyph; x: number; y: number; size: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size / 24})`}>
      <path d={glyphPath(name)} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

const NODE_H = 40;

function Node({ x, y, w, glyph, label, ink }: { x: number; y: number; w: number; glyph: EasGlyph; label: string; ink: ReturnType<typeof useInk> }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={NODE_H} rx={NODE_H / 2} fill={ink.node} stroke={ink.stroke} />
      <GlyphPath name={glyph} x={x + 14} y={y + 11} size={18} color={ink.text} />
      <text x={x + 40} y={y + 25} fontFamily={easFont.sans.medium} fontSize={14} fill={ink.text}>
        {label}
      </text>
    </g>
  );
}

/** A connector between two nodes: straight, or an elbow that turns halfway. */
function Edge({ from, to, ink }: { from: [number, number]; to: [number, number]; ink: ReturnType<typeof useInk> }) {
  const [x1, y1] = from;
  const [x2, y2] = to;
  const midY = y1 + (y2 - y1) / 2;
  const d =
    x1 === x2 || y1 === y2
      ? `M${x1} ${y1} L${x2} ${y2}`
      : `M${x1} ${y1} V${midY} H${x2} V${y2}`;
  return (
    <g>
      <path d={d} fill="none" stroke={ink.stroke} strokeWidth={1.5} />
      <circle cx={x1} cy={y1} r={3} fill={ink.muted} />
      <circle cx={x2} cy={y2} r={3} fill={ink.muted} />
    </g>
  );
}

/**
 * The EAS Workflows graph, the way the dashboard draws it, minus the
 * dashboard. Folded into three rows so it stays legible inside a tile.
 */
function WorkflowGraph() {
  const ink = useInk();
  const y = [8, 86, 164];
  const right = 194;
  const bottom = (row: number) => y[row] + NODE_H;
  const mid = (row: number) => y[row] + NODE_H / 2;
  return (
    <Svg viewBox="0 0 332 212">
      <Edge from={[168, mid(0)]} to={[right, mid(0)]} ink={ink} />
      <Edge from={[right + 68, bottom(0)]} to={[75, y[1]]} ink={ink} />
      <Edge from={[150, mid(1)]} to={[right, mid(1)]} ink={ink} />
      <Edge from={[75, bottom(1)]} to={[75, y[2]]} ink={ink} />
      <Edge from={[right + 62, bottom(1)]} to={[right + 62, y[2]]} ink={ink} />
      <Node x={0} y={y[0]} w={168} glyph="trigger" label="Trigger: On push" ink={ink} />
      <Node x={right} y={y[0]} w={136} glyph="fingerprint" label="Fingerprint" ink={ink} />
      <Node x={0} y={y[1]} w={150} glyph="build" label="Get iOS build" ink={ink} />
      <Node x={right} y={y[1]} w={122} glyph="build" label="Build iOS" ink={ink} />
      <Node x={0} y={y[2]} w={186} glyph="updates" label="Publish iOS update" ink={ink} />
      <Node x={right} y={y[2]} w={128} glyph="submit" label="Submit iOS" ink={ink} />
    </Svg>
  );
}

/** A store listing being filled in: icon, name, and the fields Metadata syncs. */
function StoreListing() {
  const ink = useInk();
  const rows = ['Name and subtitle', 'Description', 'Keywords', 'Screenshots', 'Release notes'];
  return (
    <Svg viewBox="0 0 320 236">
      <rect x={0.5} y={0.5} width={319} height={235} rx={20} fill={ink.node} stroke={ink.stroke} />
      <rect x={20} y={20} width={44} height={44} rx={11} fill={ink.text} />
      <GlyphPath name="metadata" x={30} y={30} size={24} color={ink.node} />
      <rect x={76} y={26} width={120} height={12} rx={6} fill={ink.text} opacity={0.9} />
      <rect x={76} y={46} width={80} height={10} rx={5} fill={ink.muted} opacity={0.6} />
      {rows.map((label, i) => {
        const y = 86 + i * 28;
        return (
          <g key={label}>
            <GlyphPath name="check" x={20} y={y} size={18} color={ink.success} />
            <text x={48} y={y + 13} fontFamily={easFont.sans.regular} fontSize={13} fill={ink.text}>
              {label}
            </text>
          </g>
        );
      })}
    </Svg>
  );
}

/** Fourteen days of a metric, the way the dashboard cards draw it. */
function InsightsChart() {
  const ink = useInk();
  const bars = [34, 42, 38, 51, 47, 60, 56, 62, 58, 74, 70, 82, 78, 92];
  const w = 320;
  const gap = 8;
  const bw = (w - 40 - gap * (bars.length - 1)) / bars.length;
  return (
    <Svg viewBox="0 0 320 200">
      <rect x={0.5} y={0.5} width={319} height={199} rx={20} fill={ink.node} stroke={ink.stroke} />
      <text x={20} y={30} fontFamily={easFont.sans.medium} fontSize={13} fill={ink.muted}>
        Active users
      </text>
      <text x={20} y={62} fontFamily={easFont.sans.semibold} fontSize={26} fill={ink.text} letterSpacing={-0.8}>
        4,203
      </text>
      <rect x={104} y={44} width={48} height={22} rx={11} fill={ink.successSoft} />
      <text x={128} y={59} textAnchor="middle" fontFamily={easFont.sans.medium} fontSize={12} fill={ink.success}>
        +6%
      </text>
      {bars.map((h, i) => (
        <rect key={i} x={20 + i * (bw + gap)} y={180 - h} width={bw} height={h} rx={3} fill={i === bars.length - 1 ? ink.accent : ink.accentSoft} />
      ))}
    </Svg>
  );
}

/** A lock-screen notification banner. */
function PushBanner() {
  const ink = useInk();
  return (
    <Svg viewBox="0 0 360 96">
      <rect x={0.5} y={0.5} width={359} height={95} rx={24} fill={ink.node} stroke={ink.stroke} />
      <rect x={18} y={18} width={60} height={60} rx={14} fill={ink.text} />
      <GlyphPath name="push-notifications" x={33} y={33} size={30} color={ink.node} />
      <text x={96} y={40} fontFamily={easFont.sans.semibold} fontSize={16} fill={ink.text}>
        Baggins
      </text>
      <text x={96} y={64} fontFamily={easFont.sans.regular} fontSize={15} fill={ink.muted}>
        Your trip starts tomorrow. 3 items left to pack.
      </text>
      <text x={342} y={38} textAnchor="end" fontFamily={easFont.sans.regular} fontSize={13} fill={ink.muted}>
        now
      </text>
    </Svg>
  );
}

/** A metric card from the Observe overview: headline, sparkline, and three rows below. */
function ObserveMetrics() {
  const ink = useInk();
  const points = [22, 26, 24, 30, 27, 25, 33, 29, 36, 31, 34, 40, 37, 44, 41, 47];
  const x0 = 20;
  const x1 = 240;
  const step = (x1 - x0) / (points.length - 1);
  const base = 176;
  const coords = points.map((v, i) => [x0 + i * step, base - v * 1.4] as const);
  const line = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join(' ');
  const area = `${line} L${x1} ${base} L${x0} ${base} Z`;
  const rows: [string, string][] = [
    ['Time to interactive', '0.24s'],
    ['Time to first render', '0.27s'],
    ['Errors', '486'],
  ];
  return (
    <Svg viewBox="0 0 260 320">
      <rect x={0.5} y={0.5} width={259} height={319} rx={20} fill={ink.node} stroke={ink.stroke} />
      <text x={20} y={32} fontFamily={easFont.sans.medium} fontSize={13} fill={ink.muted}>
        Crash-free sessions
      </text>
      <text x={20} y={66} fontFamily={easFont.sans.semibold} fontSize={28} fill={ink.text} letterSpacing={-0.9}>
        99.2%
      </text>
      <rect x={110} y={46} width={56} height={22} rx={11} fill={ink.successSoft} />
      <text x={138} y={61} textAnchor="middle" fontFamily={easFont.sans.medium} fontSize={12} fill={ink.success}>
        +0.4%
      </text>
      <path d={area} fill={ink.accentSoft} />
      <path d={line} fill="none" stroke={ink.accent} strokeWidth={2} strokeLinejoin="round" />
      {rows.map(([label, value], i) => {
        const y = 214 + i * 34;
        return (
          <g key={label}>
            <line x1={20} y1={y - 18} x2={240} y2={y - 18} stroke={ink.stroke} />
            <text x={20} y={y + 4} fontFamily={easFont.sans.regular} fontSize={13} fill={ink.muted}>
              {label}
            </text>
            <text x={240} y={y + 4} textAnchor="end" fontFamily={easFont.sans.medium} fontSize={13} fill={ink.text}>
              {value}
            </text>
          </g>
        );
      })}
    </Svg>
  );
}

/** A browser window on the deployed site, with the address EAS Hosting hands out. */
function HostingBrowser() {
  const ink = useInk();
  const lines = [200, 150, 176];
  return (
    <Svg viewBox="0 0 360 232">
      <rect x={0.5} y={0.5} width={359} height={231} rx={20} fill={ink.node} stroke={ink.stroke} />
      {[20, 36, 52].map((cx) => (
        <circle key={cx} cx={cx} cy={22} r={5} fill={ink.stroke} />
      ))}
      <rect x={72} y={10} width={216} height={24} rx={12} fill={ink.accentSoft} />
      <text x={180} y={26} textAnchor="middle" fontFamily={easFont.mono.regular} fontSize={12} fill={ink.accent}>
        https://my-app.expo.app
      </text>
      <line x1={0.5} y1={44} x2={359.5} y2={44} stroke={ink.stroke} />
      <rect x={20} y={64} width={140} height={90} rx={12} fill={ink.accentSoft} />
      <GlyphPath name="hosting" x={72} y={91} size={36} color={ink.accent} />
      {lines.map((w, i) => (
        <rect key={i} x={180} y={70 + i * 22} width={w * 0.8} height={10} rx={5} fill={ink.stroke} />
      ))}
      <rect x={20} y={174} width={320} height={38} rx={12} fill={ink.successSoft} />
      <GlyphPath name="check" x={34} y={184} size={18} color={ink.success} />
      <text x={60} y={197} fontFamily={easFont.sans.medium} fontSize={13} fill={ink.success}>
        Deployed in 4s
      </text>
      <text x={328} y={197} textAnchor="end" fontFamily={easFont.mono.regular} fontSize={12} fill={ink.success}>
        eas deploy
      </text>
    </Svg>
  );
}
