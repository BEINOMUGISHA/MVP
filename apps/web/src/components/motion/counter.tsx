'use client';

import * as React from 'react';

import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { cn } from '@/lib/utils';

/**
 * A number that counts up to its value.
 *
 * The figure is the point of the dashboard and the wallet — a booking count
 * or a balance of credits — and a number that appears out of nowhere reads
 * as a table row rather than as a fact arriving. Counting up gives the
 * number a moment to be noticed.
 *
 * The count starts when the number scrolls into view, and it is skipped
 * entirely for a visitor who has asked for reduced motion.
 */
export interface CounterProps {
  /** The figure to land on. */
  value: number;
  /** Formats the running number. */
  format?: (value: number) => string;
  /** How long the count takes, in milliseconds. */
  duration?: number;
  /** Placed before the number, e.g. a currency symbol. */
  prefix?: string;
  /** Placed after the number, e.g. a plus sign. */
  suffix?: string;
  className?: string;
}

export function Counter({
  value,
  format,
  duration = 900,
  prefix = '',
  suffix = '',
  className,
}: CounterProps) {
  const ref = React.useRef<HTMLSpanElement | null>(null);
  const reduced = usePrefersReducedMotion();
  const [shown, setShown] = React.useState(0);
  const running = React.useRef<number | null>(null);
  const current = React.useRef(0);

  React.useEffect(() => {
    const node = ref.current;
    if (!node) return;

    // A visitor who has asked for less movement is given the figure at
    // once, so there is nothing to count.
    if (reduced) return;

    let frame: number | null = null;
    let startedAt: number | null = null;
    const from = current.current;

    const tick = (now: number) => {
      if (startedAt === null) startedAt = now;
      const progress = Math.min(1, (now - startedAt) / duration);
      // Ease out cubic: fast at first, then settling onto the figure.
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = from + (value - from) * eased;
      current.current = next;
      setShown(next);
      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      } else {
        current.current = value;
        setShown(value);
        frame = null;
      }
    };

    const start = () => {
      if (running.current !== null) return;
      running.current = requestAnimationFrame(tick);
    };

    // A figure already on screen counts immediately; one further down the
    // page waits until it is scrolled to.
    if (node.getBoundingClientRect().top < window.innerHeight) {
      start();
    } else {
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            observer.disconnect();
            start();
          }
        },
        { threshold: 0.2 },
      );
      observer.observe(node);
      return () => observer.disconnect();
    }

    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      running.current = null;
    };
  }, [value, duration, reduced]);

  const display = reduced ? value : shown;
  const formatted = format ? format(display) : Math.round(display).toLocaleString('en-UG');

  return (
    <span ref={ref} className={cn('tabular-nums', className)}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}
