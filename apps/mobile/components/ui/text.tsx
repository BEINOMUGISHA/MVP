import { Text as RNText } from 'react-native';
import type { TextProps } from 'react-native';
import { twMerge } from 'tailwind-merge';

/** Shared mobile typography, based on the platform's bundled Inter and Manrope fonts. */
export function Text({ className, ...props }: TextProps) {
  return <RNText className={twMerge('font-sans', className)} {...props} />;
}

/** The title of a screen. */
export function ScreenTitle({ className, ...props }: TextProps) {
  return (
    <RNText
      className={twMerge(
        'font-display text-[30px] leading-9 font-extrabold tracking-tight text-foreground',
        className,
      )}
      {...props}
    />
  );
}

/** Supporting copy beneath a screen title. */
export function ScreenSubtitle({ className, ...props }: TextProps) {
  return (
    <RNText
      className={twMerge('font-sans text-sm leading-relaxed text-muted-foreground', className)}
      {...props}
    />
  );
}

/** A section heading. */
export function SectionTitle({ className, ...props }: TextProps) {
  return (
    <RNText
      className={twMerge('font-display text-lg font-bold text-foreground', className)}
      {...props}
    />
  );
}

/** Secondary text for facts, labels and dates. */
export function Caption({ className, ...props }: TextProps) {
  return (
    <RNText
      className={twMerge('font-sans text-xs leading-relaxed text-muted-foreground', className)}
      {...props}
    />
  );
}

/** A field or fact label. */
export function Label({ className, ...props }: TextProps) {
  return (
    <RNText
      className={twMerge('font-sans text-sm font-semibold text-foreground', className)}
      {...props}
    />
  );
}

/** A large display value or short headline. */
export function Display({ className, ...props }: TextProps) {
  return (
    <RNText
      className={twMerge(
        'font-display text-3xl font-extrabold tracking-tight text-foreground',
        className,
      )}
      {...props}
    />
  );
}

/** A compact section label. */
export function Overline({ className, ...props }: TextProps) {
  return (
    <RNText
      className={twMerge(
        'font-sans text-[11px] font-bold uppercase tracking-widest text-muted-foreground',
        className,
      )}
      {...props}
    />
  );
}
