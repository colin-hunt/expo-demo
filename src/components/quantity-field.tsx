import { View } from "react-native";
import { useTheme } from "@/components/theme-provider";
import { Text } from "./ui/text";
import { Input } from "./ui/input";
import { Segmented } from "./ui/segmented";
import { parsePerDay, scaledQuantity } from "@/domain/quantity";

/** Trip lengths used to preview what a per-day rate actually packs. */
const PREVIEW_DAYS = [3, 7];

/**
 * Picks how an item's quantity is decided: a fixed count, or an amount per trip
 * day that scales with trip length.
 *
 * `perDay` is null when the item is fixed, which mirrors how it is stored.
 * Both amounts are held as raw strings so a half-typed "0." is not clobbered
 * mid-edit; the caller parses on save.
 */
export function QuantityField({
  quantity,
  onQuantity,
  perDay,
  onPerDay,
}: {
  quantity: string;
  onQuantity: (v: string) => void;
  perDay: string | null;
  onPerDay: (v: string | null) => void;
}) {
  const { spacing } = useTheme();
  const isPerDay = perDay !== null;
  const rate = isPerDay ? parsePerDay(perDay) : null;

  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="label" muted>Quantity</Text>
      <Segmented
        value={isPerDay ? "per-day" : "fixed"}
        onChange={(mode) => onPerDay(mode === "per-day" ? (perDay ?? "1") : null)}
        options={[
          { label: "Fixed", value: "fixed" },
          { label: "Per day", value: "per-day" },
        ]}
      />

      {isPerDay ? (
        <View style={{ gap: spacing.xs }}>
          <Input
            label="Amount per day"
            value={perDay}
            onChangeText={onPerDay}
            keyboardType="decimal-pad"
            placeholder="1"
          />
          <Text variant="caption" muted>
            {rate == null
              ? "Enter an amount per day, for example 1 or 0.5."
              : PREVIEW_DAYS.map(
                  (d) => `${d}-day trip: ${scaledQuantity({ default_quantity: 1, per_day: rate }, d)}`
                ).join("  ·  ")}
          </Text>
          <Text variant="caption" muted>
            Rounded up, so 0.5 per day packs 2 across 3 days. Trips with no dates
            fall back to the fixed amount below.
          </Text>
          <Input
            label="Fallback amount"
            value={quantity}
            onChangeText={onQuantity}
            keyboardType="number-pad"
          />
        </View>
      ) : (
        <Input
          label="Amount"
          value={quantity}
          onChangeText={onQuantity}
          keyboardType="number-pad"
        />
      )}
    </View>
  );
}
