import { ActivityIndicator, View } from 'react-native';
import type { ViewProps } from 'react-native';
import { twMerge } from 'tailwind-merge';
import { surface } from '@webinfo-net/design-tokens';

import { Button } from './button';
import { Caption, SectionTitle } from './text';

/**
 * The state a screen is in when the data has not arrived yet.
 */
export function LoadingState({
  label = 'Loading…',
  className,
  ...props
}: ViewProps & { label?: string }) {
  return (
    <View className={twMerge('items-center justify-center gap-3 py-12', className)} {...props}>
      <ActivityIndicator color={surface.inverse} />
      <Caption>{label}</Caption>
    </View>
  );
}

/**
 * The state a screen is in when there is nothing to show.
 *
 * The wording is chosen by the caller, because "no saved listings" and "no
 * listings match those filters" are different facts and a person reads the
 * difference.
 */
export function EmptyState({
  title,
  description,
  action,
  className,
  ...props
}: ViewProps & {
  title: string;
  description?: string;
  action?: { label: string; onPress: () => void };
}) {
  return (
    <View className={twMerge('items-center justify-center gap-2 px-6 py-12', className)} {...props}>
      <SectionTitle className="text-center">{title}</SectionTitle>
      {description ? <Caption className="text-center">{description}</Caption> : null}
      {action ? (
        <Button variant="outline" size="sm" className="mt-2" onPress={action.onPress}>
          <Caption className="font-medium text-foreground">{action.label}</Caption>
        </Button>
      ) : null}
    </View>
  );
}

/**
 * The state a screen is in when the backend could not be reached.
 *
 * The message is shown as it came, because the backend's own message is the
 * one that says what went wrong — and hiding it behind "something went
 * wrong" makes a problem that is easy to fix hard to fix.
 */
export function ErrorState({
  message,
  onRetry,
  className,
  ...props
}: ViewProps & {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <View className={twMerge('items-center justify-center gap-3 px-6 py-12', className)} {...props}>
      <SectionTitle className="text-center">Something went wrong</SectionTitle>
      <Caption className="text-center">{message}</Caption>
      {onRetry ? (
        <Button variant="outline" size="sm" className="mt-1" onPress={onRetry}>
          <Caption className="font-medium text-foreground">Try again</Caption>
        </Button>
      ) : null}
    </View>
  );
}
