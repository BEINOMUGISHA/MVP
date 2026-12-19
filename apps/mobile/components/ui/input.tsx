import { TextInput } from 'react-native';
import type { TextInputProps } from 'react-native';
import { View } from 'react-native';
import { twMerge } from 'tailwind-merge';
import { palette } from '@webinfo-net/design-tokens';

import { Caption } from './text';

export interface InputProps extends TextInputProps {
  /** The label above the field. */
  label?: string;
  /** The message under the field, shown when something is wrong. */
  error?: string;
  /** The hint under the field, shown when nothing is wrong. */
  hint?: string;
  /** The container class, so a field can be given a width in a row. */
  className?: string;
}

/**
 * A labelled text field.
 *
 * The label sits above the field rather than inside it, because a phone
 * keyboard covers the bottom of the screen and a placeholder disappears the
 * moment somebody starts typing.
 */
export function Input({ label, error, hint, className, ...props }: InputProps) {
  return (
    <View className={twMerge('gap-1.5', className)}>
      {label ? <Caption className="font-medium text-foreground">{label}</Caption> : null}

      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={palette.ink[500]}
        className={twMerge(
          'h-11 rounded-lg border bg-background px-3.5 text-sm text-foreground',
          error ? 'border-destructive' : 'border-input',
        )}
        {...props}
      />

      {error ? (
        <Caption className="text-destructive">{error}</Caption>
      ) : hint ? (
        <Caption>{hint}</Caption>
      ) : null}
    </View>
  );
}
