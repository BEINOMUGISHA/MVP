import { View } from 'react-native';
import type { ViewProps } from 'react-native';
import { twMerge } from 'tailwind-merge';

export function Card({ className, ...props }: ViewProps) {
  return (
    <View
      className={twMerge('rounded-2xl border border-border bg-card shadow-sm', className)}
      {...props}
    />
  );
}

export function CardContent({ className, ...props }: ViewProps) {
  return <View className={twMerge('p-5', className)} {...props} />;
}

export function CardHeader({ className, ...props }: ViewProps) {
  return <View className={twMerge('gap-1 p-5 pb-0', className)} {...props} />;
}

export function CardFooter({ className, ...props }: ViewProps) {
  return (
    <View
      className={twMerge(
        'flex-row items-center gap-3 border-t border-border bg-secondary/40 p-4',
        className,
      )}
      {...props}
    />
  );
}

/**
 * A row inside a card.
 *
 * The phone's lists are rows of facts — a label on the left, a value on the
 * right — and this is the shape they all take.
 */
export function CardRow({ className, ...props }: ViewProps) {
  return (
    <View
      className={twMerge('flex-row items-center justify-between gap-3 py-2.5', className)}
      {...props}
    />
  );
}
