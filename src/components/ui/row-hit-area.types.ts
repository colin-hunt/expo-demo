import type { ButtonProps, RowProps } from '@expo/ui';

/**
 * Props that stretch a tappable form row's hit area across the whole row.
 * `button` goes on the `Button`, `label` on the `Row` it wraps.
 */
export type RowHitArea = {
  button: Pick<ButtonProps, 'modifiers' | 'style'>;
  label: Pick<RowProps, 'modifiers' | 'style'>;
};
