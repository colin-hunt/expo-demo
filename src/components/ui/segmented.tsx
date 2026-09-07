import { SegmentedControl } from "@expo/ui/community/segmented-control";
import { Platform, View } from "react-native";

import { useTheme } from "@/components/theme-provider";

/**
 * A segmented control.
 *
 * `@expo/ui`'s drop-in gives a real `UISegmentedControl` on iOS and a Material 3
 * segmented button row on Android. On web it falls back to the same drop-in's
 * DOM implementation, so there is no platform branch here — only the height,
 * which the native control does not set for us.
 */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { label: string; value: T }[];
}) {
  const { colors } = useTheme();
  const index = Math.max(0, options.findIndex((o) => o.value === value));

  return (
    <View style={{ height: Platform.OS === "android" ? 48 : 36 }}>
      <SegmentedControl
        values={options.map((o) => o.label)}
        selectedIndex={index}
        tintColor={colors.accent}
        // Index, not the label: two options are allowed to read the same.
        onChange={(event) => {
          const next = options[event.nativeEvent.selectedSegmentIndex];
          if (next) onChange(next.value);
        }}
      />
    </View>
  );
}
