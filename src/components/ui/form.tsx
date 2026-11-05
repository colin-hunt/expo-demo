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
import { useState } from 'react';
import { useWindowDimensions, View, type KeyboardTypeOptions } from 'react-native';

import { useTheme } from '@/components/theme-provider';
import { BOTTOM_TAB_INSET, Fonts, SPACING } from '@/constants/theme';
import { useCopy } from '@/hooks/use-copy';
import { rowHitArea } from './row-hit-area';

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
  // `useViewportSizeMeasurement` proposes the viewport as the layout size.
  // Without it the host measures the form at its intrinsic height, the content
  // is never taller than its container, and the form never scrolls.
  //
  // The padding ends the host above the floating tab bar, so the form's own
  // scroll view stops there and the last row is reachable. It goes on the host
  // — a plain React Native view — not on the `FieldGroup`: padding on the
  // SwiftUI `Form` itself disturbs the hosted rows enough that they stop
  // drawing. A trailing spacer child works too, but a bare child gets its own
  // implicit section and draws as an empty card.
  return (
    <Host
      style={{ flex: 1, paddingBottom: FORM_BOTTOM_CLEARANCE }}
      useViewportSizeMeasurement>
      <FieldGroup>{children}</FieldGroup>
    </Host>
  );
}

/** Height the floating tab bar covers, plus a little breathing room. */
const FORM_BOTTOM_CLEARANCE = BOTTOM_TAB_INSET + 40;

/**
 * Horizontal space a grouped-form row loses to the section card's margin and
 * the row's own padding, on both sides together.
 */
const FORM_ROW_INSET = 64;

/**
 * Embeds React Native content inside the native form tree.
 *
 * A `FieldGroup` is a SwiftUI `Form` on iOS and a Compose list on Android, so
 * ordinary React Native views cannot be dropped straight into it. `RNHostView`
 * is the bridge for the parts that have no native equivalent — the tag chips
 * and the colour swatches.
 *
 * The hosted subtree is measured with an unbounded width, so a `flexWrap` row
 * inside it lays out on one line and runs off both edges of the card. Giving it
 * an explicit width is what makes it wrap.
 */
export function NativeContent({ children }: { children: React.ReactElement }) {
  const { width } = useWindowDimensions();
  const [height, setHeight] = useState<number>();

  return (
    // Both dimensions have to be told to the host. Width, because the subtree is
    // otherwise measured unbounded and a `flexWrap` row never wraps. Height,
    // because the host reports less than the subtree draws, and the form derives
    // its scroll extent from that — leaving whatever follows unreachable.
    <RNHostView matchContents style={height == null ? undefined : { height }}>
      <View
        style={{ width: Math.max(0, width - FORM_ROW_INSET) }}
        onLayout={(event) => setHeight(event.nativeEvent.layout.height)}>
        {children}
      </View>
    </RNHostView>
  );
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
  /**
   * The row's height. Leave it out inside a `Form`, whose list sets the row
   * height. Outside one, as in a menu sheet, a SwiftUI `Button` is only as tall
   * as its text, so pass a tap-sized height.
   */
  height?: number;
};

/*
 * The tappable rows below spread `rowHitArea` onto their `Button` and its label
 * `Row`. Without it the hit area is only what the label draws — the text, the
 * icon, the chevron — and a tap on the empty middle of the row does nothing.
 */

/** A row that does something when tapped. */
export function ActionRow({
  icon,
  label,
  detail,
  disabled,
  onPress,
  tone,
  height,
}: ActionRowProps) {
  const { colors } = useTheme();
  const color = disabled ? colors.textMuted : (tone ?? colors.accent);

  return (
    <Button variant="text" onPress={onPress} disabled={disabled} {...rowHitArea.button}>
      <Row
        alignment="center"
        spacing={SPACING.sm}
        {...(height == null ? rowHitArea.label : rowHitArea.labelOfHeight(height))}>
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
    <Button variant="text" onPress={onPress} {...rowHitArea.button}>
      <Row alignment="center" spacing={SPACING.sm} {...rowHitArea.label}>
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
      modifiers={canCopy ? rowHitArea.label.modifiers : undefined}
      style={{ ...(canCopy ? rowHitArea.label.style : undefined), paddingVertical: SPACING.xs }}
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
  testID,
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
  /** Identifier for UI automation (Expo Explore setup steps). */
  testID?: string;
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
        testID={testID}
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
