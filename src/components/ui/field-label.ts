import type { TextInputProps } from '@expo/ui';
import { semantics } from '@expo/ui/jetpack-compose/modifiers';

/** Modifiers that give a form `TextInput` an accessibility name. */
export type FieldLabel = (label: string) => TextInputProps['modifiers'];

/**
 * Android: what TalkBack announces for the field. Web ignores `modifiers`, so
 * there the field keeps its placeholder as its name.
 */
export const fieldLabel: FieldLabel = (label) => [semantics({ contentDescription: label })];
