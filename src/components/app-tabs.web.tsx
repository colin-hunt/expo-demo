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
import { APP_NAME } from '@/constants/brand';

/**
 * The web tab bar. `NativeTabs` has no web renderer, so the same four tabs are
 * drawn here as a bar of links pinned to the top of the page, plus a link to
 * the static demo pages.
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

  return (
    <View
      {...props}
      style={[
        styles.bar,
        {
          backgroundColor: colors.bg,
          borderBottomColor: colors.separator,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.sm,
          gap: spacing.xs,
        },
      ]}>
      <Text variant="label" style={styles.brand}>
        {APP_NAME}
      </Text>
      {props.children}
      <DemosLink />
    </View>
  );
}

/**
 * The demo pages are static HTML under public/demos/, outside the router, so
 * this is a plain anchor rather than a tab trigger.
 */
function DemosLink() {
  const { colors, radius, spacing } = useTheme();
  return (
    <a
      href="/demos/index.html"
      style={{
        textDecoration: 'none',
        paddingBlock: spacing.xs,
        paddingInline: spacing.md,
        borderRadius: radius.sm,
      }}>
      <Text variant="label" color={colors.textMuted}>
        Demos
      </Text>
    </a>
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
});
