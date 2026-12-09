import { Text as RNText } from 'react-native';
import type { TextProps } from 'react-native';
import { twMerge } from 'tailwind-merge';

/**
 * The type scale.
 *
 * The sizes come from the design tokens' mobile scale, which is set for a
 * phone rather than for a browser: 12pt for a caption, 14pt for body copy,
 * 17pt for a section and 22pt for a screen title. The weights carry the
 * hierarchy rather than the size alone, because a phone screen is read at arm's
 * length and a title has to be found before it is read.
 */

/**
 * A `Text` component whose `className` is merged with the NativeWind styles.
 */
export function Text({ className, ...props }: TextProps) {
  return <RNText className={twMerge(className)} {...props} />;
}

/**
 * The page title.
 *
 * Every screen on the phone starts with one, so the type and the spacing are
 * decided once rather than in every screen.
 */
export function ScreenTitle({ className, ...props }: TextProps) {
  return (
    <RNText
      className={twMerge('text-2xl font-extrabold tracking-tight text-foreground', className)}
      {...props}
    />
  );
}

/**
 * A line of text that supports the title.
 */
export function ScreenSubtitle({ className, ...props }: TextProps) {
  return (
    <RNText
      className={twMerge('text-sm leading-relaxed text-muted-foreground', className)}
      {...props}
    />
  );
}

/**
 * The heading of a section within a screen.
 */
export function SectionTitle({ className, ...props }: TextProps) {
  return <RNText className={twMerge('text-lg font-bold text-foreground', className)} {...props} />;
}

/**
 * The caption under a value — the second line of a fact, a label under a
 * number, a date under a heading.
 */
export function Caption({ className, ...props }: TextProps) {
  return (
    <RNText
      className={twMerge('text-xs leading-relaxed text-muted-foreground', className)}
      {...props}
    />
  );
}

/**
 * The label of a field or of a fact — short, and in the foreground colour so
 * that it reads as something the reader is meant to act on.
 */
export function Label({ className, ...props }: TextProps) {
  return (
    <RNText className={twMerge('text-sm font-semibold text-foreground', className)} {...props} />
  );
}

/**
 * The biggest type on the phone.
 *
 * It is reserved for the one line a screen is built around, so that a
 * visitor can tell what the screen is for before reading anything else.
 */
export function Display({ className, ...props }: TextProps) {
  return (
    <RNText
      className={twMerge('text-3xl font-extrabold tracking-tight text-foreground', className)}
      {...props}
    />
  );
}

/**
 * The small all-capitals label above a section.
 *
 * It groups things without adding another heading to read.
 */
export function Overline({ className, ...props }: TextProps) {
  return (
    <RNText
      className={twMerge(
        'text-[11px] font-bold uppercase tracking-widest text-muted-foreground',
        className,
      )}
      {...props}
    />
  );
}
