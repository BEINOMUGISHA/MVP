'use client';

import * as React from 'react';

/**
 * The media query that asks for less movement.
 */
const REDUCE_MOTION = '(prefers-reduced-motion: reduce)';

/**
 * Whether the visitor has asked for reduced motion.
 *
 * The media query is an external store: it can change at any moment, and the
 * answer has to be right on the first render, because the alternative is
 * content hidden behind an animation that will never run.
 *
 * It is read through `useSyncExternalStore` rather than through an effect,
 * so there is no first paint with the wrong answer.
 */
export function usePrefersReducedMotion(): boolean {
  const subscribe = React.useCallback((onStoreChange: () => void) => {
    const media = window.matchMedia(REDUCE_MOTION);
    media.addEventListener('change', onStoreChange);
    return () => media.removeEventListener('change', onStoreChange);
  }, []);

  const getSnapshot = React.useCallback(() => window.matchMedia(REDUCE_MOTION).matches, []);

  // The server has no way to know the answer, and the stylesheet already
  // treats the reduced-motion case correctly, so it starts as false.
  return React.useSyncExternalStore(subscribe, getSnapshot, () => false);
}
