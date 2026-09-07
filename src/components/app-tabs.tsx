import { NativeTabs } from 'expo-router/unstable-native-tabs';

import { useTheme } from '@/components/theme-provider';

/**
 * The tab bar.
 *
 * No `backgroundColor`. iOS 26 draws the bar as Liquid Glass — it blurs and
 * tints from the list scrolling under it — and an opaque fill replaces that
 * with a flat slab, which is the same mistake `TabStack` avoids on the header.
 *
 * `iconColor` has to be set for both states. Without it the selected icon keeps
 * the system tint and comes out iOS blue next to a label already in the app's
 * own colours, which is the one thing on screen that looks like it belongs to a
 * different app.
 */
export default function AppTabs() {
  const { colors } = useTheme();

  return (
    <NativeTabs
      tintColor={colors.accent}
      iconColor={{ default: colors.textFaint, selected: colors.accent }}
      indicatorColor={colors.accentSoft}
      labelStyle={{
        default: { color: colors.textMuted },
        selected: { color: colors.accent },
      }}>
      <NativeTabs.Trigger name="(index)">
        <NativeTabs.Trigger.Label>Trips</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'bag', selected: 'bag.fill' }} md="luggage" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="(items)">
        <NativeTabs.Trigger.Label>Items</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'list.bullet', selected: 'list.bullet.rectangle.portrait.fill' }}
          md="inventory"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="(tags)">
        <NativeTabs.Trigger.Label>Tags</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'tag', selected: 'tag.fill' }} md="label" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="(settings)">
        <NativeTabs.Trigger.Label>Settings</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'gearshape', selected: 'gearshape.fill' }}
          md="settings"
        />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
