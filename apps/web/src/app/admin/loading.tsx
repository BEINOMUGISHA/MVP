import { Skeleton, SkeletonTableRow } from '@/components/ui/skeleton';

/**
 * The loading state for the platform administration screens.
 *
 * The administrator's screens are tables of records with a heading above
 * them, so the skeleton is a heading and a table.
 */
export default function Loading() {
  return (
    <div className="container-page py-12" role="status" aria-live="polite">
      <span className="sr-only">Loading…</span>

      <Skeleton className="h-4 w-32" />
      <Skeleton className="mt-3 h-9 w-80" />
      <Skeleton className="mt-2 h-4 w-full max-w-lg" />

      <div className="mt-8 overflow-hidden rounded-2xl border border-ink-200/80 bg-white shadow-sm">
        <div className="flex items-center gap-4 px-5 py-4">
          <Skeleton className="h-9 w-full max-w-xs" />
        </div>
        <SkeletonTableRow columns={5} />
        <SkeletonTableRow columns={5} />
        <SkeletonTableRow columns={5} />
      </div>
    </div>
  );
}
