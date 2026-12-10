'use client';

import * as React from 'react';

import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { cn } from '@/lib/utils';

/**
 * The reveal primitive.
 *
 * An element waits just below the fold and arrives when it is scrolled to:
 * it fades up from a short distance and settles into place. It is the
 * connective tissue of the marketing pages — a long page reads as a series
 * of arrivals rather than one flat wall of content.
 *
 * The distance is deliberately small. Sixteen pixels reads as the page
 * settling; forty reads as decoration and delays the reading.
 *
 * The element is rendered hidden, so it is only ever visible once the
 * browser has had a chance to animate it. Two escapes keep that honest:
 * a stylesheet turns every reveal visible when the visitor has asked for
 * reduced motion, and a `<noscript>` rule does the same when scripting is
 * unavailable.
 */
export type RevealDirection = 'up' | 'down' | 'left' | 'right' | 'none';

export interface RevealProps {
  children: React.ReactNode;
  /** The element to render. Defaults to a `div`. */
  as?: 'div' | 'section' | 'article' | 'span' | 'li' | 'ul' | 'figure';
  /** Milliseconds to wait before the reveal begins. */
  delay?: number;
  /** How far the element travels as it arrives, in pixels. */
  distance?: number;
  /** Where the element travels from. */
  direction?: RevealDirection;
  /** Reveal only the first time the element is seen. */
  once?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export function Reveal({
  children,
  as = 'div',
  delay = 0,
  distance = 16,
  direction = 'up',
  once = true,
  className,
  style,
}: RevealProps) {
  const ref = React.useRef<HTMLElement | null>(null);
  const reduced = usePrefersReducedMotion();
  const [revealed, setRevealed] = React.useState(false);

  React.useEffect(() => {
    const node = ref.current;
    if (!node) return;

    if (typeof IntersectionObserver === 'undefined') {
      // Nothing to observe with, so the content is shown as it is.
      const timer = setTimeout(() => setRevealed(true), 0);
      return () => clearTimeout(timer);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setRevealed(true);
            if (once) observer.unobserve(entry.target);
          } else if (!once) {
            setRevealed(false);
          }
        }
      },
      // Start the arrival a little before the element reaches the edge, so
      // it has finished moving by the time it is properly in view.
      { rootMargin: '0px 0px -10% 0px', threshold: 0.01 },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [once]);

  // A visitor who has asked for reduced motion is given the content at
  // once. The stylesheet says the same, so the two agree.
  const shown = revealed || reduced;

  const Tag = as as React.ElementType;

  return React.createElement(
    Tag,
    {
      ref,
      'data-reveal': shown ? 'shown' : 'hidden',
      'data-direction': direction,
      style: {
        '--reveal-delay': `${delay}ms`,
        '--reveal-distance': `${distance}px`,
        ...style,
      } as React.CSSProperties,
      className: cn('reveal', className),
    },
    children,
  );
}
