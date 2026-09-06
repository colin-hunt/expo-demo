import {
  Button,
  Column,
  FieldGroup,
  Host,
  Icon,
  Picker,
  Row,
  Spacer,
  RNHostView,
  Text,
  TextInput,
  type IconName,
} from '@expo/ui';
import type { KeyboardTypeOptions } from 'react-native';

import { useTheme } from '@/components/theme-provider';
import { BOTTOM_TAB_INSET, Fonts, SPACING } from '@/constants/theme';
import { useCopy } from '@/hooks/use-copy';

/**
 * The rows every settings-style screen is built from.
 *
 * All of these are `@expo/ui`, so a screen assembled out of them is a SwiftUI
 * `Form` on iOS and a Compose grouped list on Android — the same chrome the
 * platform's own Settings app uses. They all expect a `Form` ancestor, which
 * supplies the required `Host`.
 */

/** Wraps a screen's sections. Every row below needs one of these above it. */
export function Form({ children }: { children?: React.ReactNode }) {
  return (
    <Host style={{ flex: 1 }}>
      <FieldGroup>{children}</FieldGroup>
    </Host>
  );
}

/**
 * Clears the native tab bar. A section keeps only its last footer, so this goes
 * inside the final section's footer rather than after it.
 */
export function TabBarSpacer() {
  return <Spacer size={BOTTOM_TAB_INSET} />;
}

/**
 * Embeds React Native content inside the native form tree.
 *
 * A `FieldGroup` is a SwiftUI `Form` on iOS and a Compose list on Android, so
 * ordinary React Native views cannot be dropped straight into it. `RNHostView`
 * is the bridge for the parts that have no native equivalent — the tag chips
 * and the colour swatches.
 */
export function NativeContent({ children }: { children: React.ReactElement }) {
  return <RNHostView matchContents>{children}</RNHostView>;
}

export function SectionNote({ children }: { children: string }) {
  const { colors } = useTheme();
  return <Text textStyle={{ fontSize: 13, color: colors.textMuted }}>{children}</Text>;
}

type ActionRowProps = {
  icon?: IconName;
  label: string;
  detail?: string;
  disabled?: boolean;
  onPress: () => void;
  /** Overrides the accent, for a row that does something destructive. */
  tone?: string;
};

/** A row that does something when tapped. */
export function ActionRow({ icon, label, detail, disabled, onPress, tone }: ActionRowProps) {
  const { colors } = useTheme();
  const color = disabled ? colors.textMuted : (tone ?? colors.accent);

  return (
    <Button variant="text" onPress={onPress} disabled={disabled}>
      <Row alignment="center" spacing={SPACING.sm}>
        {icon ? <Icon name={icon} size={20} color={color} /> : null}
        <Text textStyle={{ fontSize: 17, color }}>{label}</Text>
        <Spacer flexible />
        {detail ? (
          <Text textStyle={{ fontSize: 15, color: colors.textMuted }}>{detail}</Text>
        ) : null}
      </Row>
    </Button>
  );
}

/** A row that pushes another screen. */
export function NavRow({
  label,
  detail,
  onPress,
}: {
  label: string;
  detail?: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();

  return (
    <Button variant="text" onPress={onPress}>
      <Row alignment="center" spacing={SPACING.sm}>
        <Text textStyle={{ fontSize: 17, color: colors.text }}>{label}</Text>
        <Spacer flexible />
        {detail ? (
          <Text textStyle={{ fontSize: 15, color: colors.textMuted }}>{detail}</Text>
        ) : null}
        <Text textStyle={{ fontSize: 17, color: colors.textMuted }}>›</Text>
      </Row>
    </Button>
  );
}

/** A label on the left, a read-only value on the right. */
export function InfoRow({
  label,
  value,
  mono,
  onInfo,
  infoIcon,
}: {
  label: string;
  value: string;
  mono?: boolean;
  /** Renders a small info button beside the label. */
  onInfo?: () => void;
  infoIcon?: IconName;
}) {
  const { colors } = useTheme();

  return (
    <Row alignment="center" spacing={SPACING.sm}>
      <Text textStyle={{ fontSize: 15 }}>{label}</Text>
      {onInfo && infoIcon ? (
        <Icon name={infoIcon} size={16} color={colors.accent} onPress={onInfo} />
      ) : null}
      <Spacer flexible />
      <Text
        numberOfLines={1}
        textStyle={{
          fontSize: 15,
          color: colors.textMuted,
          fontFamily: mono ? Fonts.mono : undefined,
          textAlign: 'right',
        }}>
        {value}
      </Text>
    </Row>
  );
}

/**
 * A row for values too long to sit on the right of their label — update IDs,
 * URLs, error messages.
 */
export function StackedRow({
  label,
  value,
  mono,
  color,
  copyable,
}: {
  label: string;
  value: string;
  mono?: boolean;
  color?: string;
  copyable?: boolean;
}) {
  const { colors } = useTheme();
  const { copied, copy } = useCopy();
  const canCopy = Boolean(copyable) && value !== '—';

  return (
    <Column
      alignment="start"
      spacing={SPACING.xs / 2}
      style={{ paddingVertical: SPACING.xs }}
      onPress={canCopy ? () => copy(value) : undefined}>
      <Row alignment="center">
        <Text textStyle={{ fontSize: 15 }}>{label}</Text>
        <Spacer flexible />
        {canCopy ? (
          <Text textStyle={{ fontSize: 13, color: colors.accent }}>
            {copied ? 'Copied' : 'Copy'}
          </Text>
        ) : null}
      </Row>
      <Text
        textStyle={{
          fontSize: 13,
          color: color ?? colors.textMuted,
          fontFamily: mono ? Fonts.mono : undefined,
        }}>
        {value}
      </Text>
    </Column>
  );
}

/**
 * A text field.
 *
 * The native field is uncontrolled — `defaultValue` seeds it and `onChangeText`
 * mirrors each keystroke back into React. Driving it from React state instead
 * would round-trip every character through a render before the character
 * appears, which is the flicker this component exists to avoid.
 */
export function TextField({
  label,
  defaultValue,
  onChangeText,
  placeholder,
  multiline,
  numberOfLines,
  keyboardType,
  autoFocus,
  autoCapitalize,
  maxLength,
  error,
  onSubmitEditing,
}: {
  label?: string;
  defaultValue?: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  multiline?: boolean;
  numberOfLines?: number;
  keyboardType?: KeyboardTypeOptions;
  autoFocus?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  maxLength?: number;
  error?: string;
  onSubmitEditing?: (text: string) => void;
}) {
  const { colors } = useTheme();

  return (
    <Column alignment="start" spacing={SPACING.xs} style={{ paddingVertical: SPACING.xs }}>
      {label ? (
        <Text textStyle={{ fontSize: 13, color: colors.textMuted }}>{label}</Text>
      ) : null}
      <TextInput
        defaultValue={defaultValue}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmitEditing}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        multiline={multiline}
        numberOfLines={numberOfLines}
        keyboardType={keyboardType}
        autoFocus={autoFocus}
        autoCapitalize={autoCapitalize}
        maxLength={maxLength}
      />
      {error ? (
        <Text textStyle={{ fontSize: 12, color: colors.danger }}>{error}</Text>
      ) : null}
    </Column>
  );
}

/** A label with a native picker on the right. */
export function PickerRow<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label?: string;
  value: T;
  onChange: (value: T) => void;
  options: { label: string; value: T }[];
}) {
  const picker = (
    <Picker
      selectedValue={value}
      onValueChange={(next) => onChange(next as T)}
      appearance="menu">
      {options.map((option) => (
        <Picker.Item key={option.value} label={option.label} value={option.value} />
      ))}
    </Picker>
  );

  if (!label) {
    return picker;
  }

  return (
    <Row alignment="center" spacing={SPACING.sm}>
      <Text textStyle={{ fontSize: 17 }}>{label}</Text>
      <Spacer flexible />
      {picker}
    </Row>
  );
}
