import * as React from 'react';

import { cn } from '@/lib/utils';

/**
 * Tooltip — a short label on hover or focus.
 *
 * Pure CSS on hover and focus, so it needs no JavaScript and never delays
 * interaction. Reserve tooltips for supplementary detail; anything a user
 * must read belongs in the page.
 */
export interface TooltipProps {
  /** Tooltip body. */
  content: React.ReactNode;
  /** The element the tooltip describes. */
  children: React.ReactElement;
  /** Preferred side. */
  side?: 'top' | 'bottom' | 'left' | 'right';
  className?: string;
}

const SIDE_POSITION = {
  top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
  bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
  left: 'right-full top-1/2 -translate-y-1/2 mr-2',
  right: 'left-full top-1/2 -translate-y-1/2 ml-2',
} as const;

export function Tooltip({ content, children, side = 'top', className }: TooltipProps) {
  return (
    <span className={cn('group/tt relative inline-flex', className)}>
      {children}
      <span
        role="tooltip"
        className={cn(
          'pointer-events-none absolute z-[80] whitespace-nowrap rounded-lg bg-emerald-950 px-2.5 py-1.5',
          'text-[12px] font-medium text-white opacity-0 shadow-lg transition-opacity duration-150',
          'group-hover/tt:opacity-100 group-focus-within/tt:opacity-100',
          SIDE_POSITION[side],
        )}
      >
        {content}
      </span>
    </span>
  );
}
