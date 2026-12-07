import { View } from 'react-native';
import type { ViewProps } from 'react-native';
import { twMerge } from 'tailwind-merge';

/**
 * A hairline between two things.
 */
export function Separator({ className, ...props }: ViewProps) {
  return <View className={twMerge('h-px w-full bg-border', className)} {...props} />;
}

/**
 * A group of rows with a heading.
 *
 * The phone's lists are long, and a heading is what tells a person they have
 * reached a different part of the list.
 */
export function Section({ className, ...props }: ViewProps) {
  return <View className={twMerge('gap-2', className)} {...props} />;
}

/**
 * A row of equal parts — the pairs of numbers on a dashboard.
 */
export function StatRow({ className, ...props }: ViewProps) {
  return <View className={twMerge('flex-row gap-3', className)} {...props} />;
}

/**
 * One figure with its label.
 */
export function Stat({ className, ...props }: ViewProps) {
  return (
    <View
      className={twMerge('flex-1 rounded-lg border border-border bg-card p-3', className)}
      {...props}
    />
  );
}
