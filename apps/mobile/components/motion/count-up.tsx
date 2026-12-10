import * as React from 'react';
import type { StyleProp, TextStyle } from 'react-native';

import { Text } from '@/components/ui/text';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';

/**
 * A number that counts up to its value.
 *
 * A balance of credits is the fact a customer came to see, and a number
 * that appears out of nowhere is easy to miss. Counting up gives it a moment
 * to be read.
 *
 * The count is skipped entirely when the device has been asked to reduce
 * motion.
 */
export interface CountUpProps {
  /** The figure to land on. */
  value: number;
  /** Formats the running number. */
  format?: (value: number) => string;
  /** How long the count takes, in milliseconds. */
  duration?: number;
  /** Placed before the number. */
  prefix?: string;
  /** Placed after the number, e.g. a plus sign. */
  suffix?: string;
  className?: string;
  style?: StyleProp<TextStyle>;
}

export function CountUp({
  value,
  format,
  duration = 800,
  prefix = '',
  suffix = '',
  className,
  style,
}: CountUpProps) {
  const reduced = usePrefersReducedMotion();
  const [shown, setShown] = React.useState(0);
  const frame = React.useRef<number | null>(null);

  React.useEffect(() => {
    // A visitor who has asked for reduced motion is given the figure at
    // once, so there is nothing to count.
    if (reduced) return;

    let startedAt: number | null = null;

    const tick = (now: number) => {
      if (startedAt === null) startedAt = now;
      const progress = Math.min(1, (now - startedAt) / duration);
      // Ease out cubic: quick at first, then settling onto the figure.
      const eased = 1 - Math.pow(1 - progress, 3);
      setShown(value * eased);
      if (progress < 1) {
        frame.current = requestAnimationFrame(tick);
      } else {
        setShown(value);
        frame.current = null;
      }
    };

    frame.current = requestAnimationFrame(tick);

    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
    };
  }, [value, duration, reduced]);

  const display = reduced ? value : shown;
  const formatted = format ? format(display) : Math.round(display).toLocaleString('en-UG');

  return (
    <Text className={className} style={style}>
      {prefix}
      {formatted}
      {suffix}
    </Text>
  );
}
