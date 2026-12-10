'use client';

import { usePathname } from 'next/navigation';
import * as React from 'react';

/**
 * The page transition.
 *
 * Moving between two pages should feel like one surface sliding rather than
 * a document being replaced, so the content fades up a few pixels as the new
 * route arrives.
 *
 * There are two animation names and they are identical. The browser starts
 * an animation again when its name changes, and because the name changes in
 * the same commit as the page does, the new content is never shown at full
 * strength for a frame first.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [previousPath, setPreviousPath] = React.useState(pathname);
  const [restart, setRestart] = React.useState(false);

  /*
   * React's documented way of reacting to something that changes: adjust
   * the state during the render, so React commits once instead of twice.
   */
  if (pathname !== previousPath) {
    setPreviousPath(pathname);
    setRestart((value) => !value);
  }

  return (
    <main data-page-state={restart ? 'enter-b' : 'enter-a'} className="flex-1">
      {children}
    </main>
  );
}
