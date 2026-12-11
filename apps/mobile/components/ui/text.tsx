import { Text as RNText } from 'react-native';
import type { TextProps } from 'react-native';
import { twMerge } from 'tailwind-merge';

/**
 * A `Text` component whose `className` is merged with the NativeWind styles.
 *
 * It carries the body face by default, so every line of text on the phone
 * is set in Inter and the screens do not have to repeat themselves. The
 * headings ask for the display face explicitly, through the components
 * below.
 */
export function Text({ className, ...props }: TextProps) {
  return <RNText className={twMerge('font-sans', className)} {...props} />;
}

/**
 * The page title.
 *
 * Every screen on the phone starts with one, so the type and the spacing
 * are decided once rather than in every screen.
 */
export function ScreenTitle({ className, ...props }: TextProps) {
  return (
    <RNText
      className={twMerge('font-display text-2xl font-bold text-foreground', className)}
      {...props}
    />
  );
}

/**
 * A line of text that supports the title.
 */
export function ScreenSubtitle({ className, ...props }: TextProps) {
  return (
    <RNText className={twMerge('font-sans text-sm text-muted-foreground', className)} {...props} />
  );
}

/**
 * The heading of a section within a screen.
 */
export function SectionTitle({ className, ...props }: TextProps) {
  return (
    <RNText
      className={twMerge('font-display text-lg font-semibold text-foreground', className)}
      {...props}
    />
  );
}

/**
 * The caption under a value — the second line of a fact, a label under a
 * number, a date under a heading.
 */
export function Caption({ className, ...props }: TextProps) {
  return (
    <RNText className={twMerge('font-sans text-xs text-muted-foreground', className)} {...props} />
  );
}
