import * as React from 'react';

import { cn } from '@/lib/utils';

/**
 * Skeleton — the loading placeholder.
 *
 * Skeletons mirror the shape of the content they replace. A generic grey box
 * in a listing grid makes the page jump when the data lands; a skeleton that
 * looks like a listing card does not.
 */
export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div aria-hidden className={cn('animate-pulse rounded-md bg-ink-100', className)} {...props} />
  );
}

/** A paragraph of shimmering text lines. */
export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-2.5', className)}>
      {Array.from({ length: lines }).map((_, index) => (
        <Skeleton key={index} className={cn('h-3.5', index === lines - 1 ? 'w-2/3' : 'w-full')} />
      ))}
    </div>
  );
}

/** A skeleton shaped like a property listing card. */
export function SkeletonPropertyCard({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'overflow-hidden rounded-2xl border border-ink-200/80 bg-white shadow-sm',
        className,
      )}
    >
      <Skeleton className="aspect-[16/10] w-full rounded-none" />
      <div className="flex flex-col gap-3 p-5">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
        <Skeleton className="h-5 w-1/3" />
        <div className="flex gap-2">
          <Skeleton className="h-5 w-20 rounded-full" />
          <Skeleton className="h-5 w-24 rounded-full" />
        </div>
      </div>
    </div>
  );
}

/** A skeleton shaped like a dashboard statistic card. */
export function SkeletonStatCard({ className }: { className?: string }) {
  return (
    <div className={cn('rounded-2xl border border-ink-200/80 bg-white p-5 shadow-sm', className)}>
      <div className="flex items-center justify-between">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="size-9 rounded-lg" />
      </div>
      <Skeleton className="mt-4 h-8 w-32" />
      <Skeleton className="mt-3 h-3 w-40" />
    </div>
  );
}

/** A skeleton shaped like a table row. */
export function SkeletonTableRow({ columns = 4 }: { columns?: number }) {
  return (
    <div className="flex items-center gap-4 border-t border-ink-100 px-5 py-4">
      {Array.from({ length: columns }).map((_, index) => (
        <Skeleton key={index} className={cn('h-3.5 flex-1', index === 0 && 'max-w-[30%]')} />
      ))}
    </div>
  );
}
