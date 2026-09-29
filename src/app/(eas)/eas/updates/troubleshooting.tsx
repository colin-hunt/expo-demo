import { ScrollView, View, useWindowDimensions } from 'react-native';

import { layoutForWidth, useEasTheme } from '@/components/eas/design';
import { EasText, Pill, Quote, Surface } from '@/components/eas/primitives';
import { UPDATES_TROUBLESHOOTING } from '@/constants/eas-updates-troubleshooting';
import { useMarkInteractive } from '@/hooks/use-mark-interactive';

export default function UpdatesTroubleshootingPage() {
  const { color, space } = useEasTheme();
  const { width } = useWindowDimensions();
  const layout = layoutForWidth(width);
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
      <Pill label="Updates" glyph="chevron-left" href="/eas/updates" />

      <View style={{ gap: space[3], maxWidth: 720 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
          <EasText variant="eyebrow" tone="tertiary">
            EAS / Updates
          </EasText>
        </View>
        <EasText variant={layout === 'small' ? 'title' : 'display'}>Troubleshooting</EasText>
      </View>

      {UPDATES_TROUBLESHOOTING.map((item) => (
        <Surface key={item.slug} style={{ padding: layout === 'small' ? space[5] : space[8], gap: space[6] }}>
          <EasText variant="heading">{item.title}</EasText>
          <Quote lines={item.quote} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
            <Pill label={item.source.label} href={item.source.href} />
            {item.example ? <Pill label={item.example.label} href={item.example.href} /> : null}
          </View>
        </Surface>
      ))}
    </ScrollView>
  );
}
