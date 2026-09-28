import { usePathname } from 'expo-router';
import {
  Tabs,
  TabList,
  TabSlot,
  TabTrigger,
  type TabListProps,
  type TabTriggerSlotProps,
} from 'expo-router/ui';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/components/theme-provider';
import { Text } from '@/components/ui/text';

/**
 * The web tab bar. `NativeTabs` has no web renderer, so the same four tabs are
 * drawn here as a bar of links pinned to the top of the page, plus the web-only
 * EAS bento page. A route with no trigger here is not rendered at all.
 */
export default function AppTabs() {
  return (
    <Tabs style={styles.tabs}>
      {/* Declared before the slot so the bar sits above the screen in the
          column rather than floating over its first rows. */}
      <TabList asChild>
        <WebTabList>
          <TabTrigger name="trips" href="/" asChild>
            <TabButton>Trips</TabButton>
          </TabTrigger>
          <TabTrigger name="items" href="/items" asChild>
            <TabButton>Items</TabButton>
          </TabTrigger>
          <TabTrigger name="tags" href="/tags" asChild>
            <TabButton>Tags</TabButton>
          </TabTrigger>
          <TabTrigger name="settings" href="/settings" asChild>
            <TabButton>Settings</TabButton>
          </TabTrigger>
          <TabTrigger name="eas" href="/eas" asChild>
            <TabButton>EAS</TabButton>
          </TabTrigger>
        </WebTabList>
      </TabList>
      <TabSlot style={styles.slot} />
    </Tabs>
  );
}

function TabButton({ children, isFocused, ...props }: TabTriggerSlotProps) {
  const { colors, radius, spacing } = useTheme();

  return (
    <Pressable {...props} style={({ pressed }) => pressed && styles.pressed}>
      <View
        style={{
          paddingVertical: spacing.xs,
          paddingHorizontal: spacing.md,
          borderRadius: radius.sm,
          backgroundColor: isFocused ? colors.surfaceAlt : 'transparent',
        }}>
        <Text variant="label" color={isFocused ? colors.text : colors.textMuted}>
          {children}
        </Text>
      </View>
    </Pressable>
  );
}

function WebTabList(props: TabListProps) {
  const { colors, spacing } = useTheme();
  // The EAS pages are a demo surface with their own chrome. The bar stays
  // mounted so its triggers keep the routes registered; it just does not draw.
  const onEasPages = usePathname().startsWith('/eas');

  return (
    <View
      {...props}
      style={[
        styles.bar,
        onEasPages && styles.hidden,
        {
          backgroundColor: colors.surface,
          borderBottomColor: colors.border,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.sm,
          gap: spacing.xs,
        },
      ]}>
      <Text variant="label" style={styles.brand}>
        Baggins
      </Text>
      {props.children}
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: {
    flex: 1,
  },
  slot: {
    flex: 1,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
  },
  brand: {
    marginRight: 'auto',
  },
  pressed: {
    opacity: 0.7,
  },
  hidden: {
    display: 'none',
  },
});
