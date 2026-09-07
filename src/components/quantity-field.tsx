import { FieldGroup } from "@expo/ui";

import { PickerRow, SectionNote, TextField } from "./ui/form";
import { parsePerDay, scaledQuantity } from "@/domain/quantity";

/** Trip lengths used to preview what a per-day rate actually packs. */
const PREVIEW_DAYS = [3, 7];

const MODE_OPTIONS = [
  { label: "Fixed", value: "fixed" as const },
  { label: "Per day", value: "per-day" as const },
];

/**
 * Picks how an item's quantity is decided: a fixed count, or an amount per trip
 * day that scales with trip length.
 *
 * `perDay` is null when the item is fixed, which mirrors how it is stored.
 * Both amounts are held as raw strings so a half-typed "0." is not clobbered
 * mid-edit; the caller parses on save.
 *
 * Renders a whole `FieldGroup.Section`, so it drops straight into a `Form`.
 */
export function QuantitySection({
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
  const isPerDay = perDay !== null;
  const rate = isPerDay ? parsePerDay(perDay) : null;

  return (
    <FieldGroup.Section title="Quantity">
      <PickerRow
        label="Mode"
        value={isPerDay ? "per-day" : "fixed"}
        onChange={(mode) => onPerDay(mode === "per-day" ? (perDay ?? "1") : null)}
        options={MODE_OPTIONS}
      />

      {isPerDay ? (
        <>
          <TextField
            label="Amount per day"
            defaultValue={perDay}
            onChangeText={onPerDay}
            keyboardType="decimal-pad"
            placeholder="1"
          />
          <TextField
            label="Fallback amount"
            defaultValue={quantity}
            onChangeText={onQuantity}
            keyboardType="number-pad"
          />
        </>
      ) : (
        <TextField
          label="Amount"
          defaultValue={quantity}
          onChangeText={onQuantity}
          keyboardType="number-pad"
        />
      )}

      <FieldGroup.SectionFooter>
        <SectionNote>
          {!isPerDay
            ? "The same amount on every trip."
            : rate == null
              ? "Enter an amount per day, for example 1 or 0.5."
              : PREVIEW_DAYS.map(
                  (d) => `${d}-day trip: ${scaledQuantity({ default_quantity: 1, per_day: rate }, d)}`
                ).join("  ·  ") +
                "\n\nRounded up, so 0.5 per day packs 2 across 3 days. Trips with no dates fall back to the fallback amount."}
        </SectionNote>
      </FieldGroup.SectionFooter>
    </FieldGroup.Section>
  );
}
