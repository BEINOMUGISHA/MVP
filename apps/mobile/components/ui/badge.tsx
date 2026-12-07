import { View } from 'react-native';
import type { ViewProps } from 'react-native';
import { twMerge } from 'tailwind-merge';

import { Text } from './text';

type Tone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger';

const tones: Record<Tone, string> = {
  neutral: 'bg-secondary',
  brand: 'bg-accent',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-destructive',
};

const textTones: Record<Tone, string> = {
  neutral: 'text-secondary-foreground',
  brand: 'text-accent-foreground',
  success: 'text-success-foreground',
  warning: 'text-warning-foreground',
  danger: 'text-destructive-foreground',
};

export interface BadgeProps extends ViewProps {
  tone?: Tone;
  className?: string;
  children?: React.ReactNode;
}

/**
 * A small label.
 *
 * The badges on the phone say the things a card cannot show in its layout: a
 * property type, a verification mark, a status.
 */
export function Badge({ tone = 'neutral', className, children, ...props }: BadgeProps) {
  return (
    <View
      className={twMerge('self-start rounded-full px-2 py-0.5', tones[tone], className)}
      {...props}
    >
      <Text className={twMerge('text-xs font-medium', textTones[tone])}>{children}</Text>
    </View>
  );
}
