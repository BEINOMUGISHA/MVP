import { View } from 'react-native';
import type { ViewProps } from 'react-native';
import { twMerge } from 'tailwind-merge';

export function Card({ className, ...props }: ViewProps) {
  return (
    <View
      className={twMerge('rounded-xl border border-border bg-card shadow-sm', className)}
      {...props}
    />
  );
}

export function CardContent({ className, ...props }: ViewProps) {
  return <View className={twMerge('p-4', className)} {...props} />;
}
