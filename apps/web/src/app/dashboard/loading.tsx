import { Skeleton, SkeletonStatCard, SkeletonTableRow } from '@/components/ui/skeleton';

/**
 * The loading state for the agency dashboard.
 *
 * The dashboard is a workspace, not a page of copy, so its skeleton is a
 * workspace: a navigation rail on the left, a row of figures along the top,
 * and a table underneath. It takes the place of the whole screen while the
 * figures are gathered, so the reader is not shown a page that is half the
 * dashboard and half nothing.
 */
export default function Loading() {
  return (
    <div className="flex min-h-screen" role="status" aria-live="polite">
      <span className="sr-only">Loading…</span>

      <div className="hidden w-64 shrink-0 bg-emerald-950 lg:block">
        <div className="flex flex-col gap-5 p-6">
          <Skeleton className="h-8 w-36 bg-white/15" />
          <div className="mt-4 flex flex-col gap-3">
            {Array.from({ length: 7 }).map((_, index) => (
              <Skeleton key={index} className="h-9 w-full bg-white/10" />
            ))}
          </div>
        </div>
      </div>

      <div className="min-w-0 flex-1 bg-surface-canvas px-5 py-8 lg:px-8">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="mt-3 h-9 w-72" />

        <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SkeletonStatCard />
          <SkeletonStatCard />
          <SkeletonStatCard />
          <SkeletonStatCard />
        </div>

        <div className="mt-8 overflow-hidden rounded-2xl border border-ink-200/80 bg-white shadow-sm">
          <div className="flex items-center gap-4 px-5 py-4">
            <Skeleton className="h-9 w-full max-w-xs" />
          </div>
          <SkeletonTableRow columns={5} />
          <SkeletonTableRow columns={5} />
          <SkeletonTableRow columns={5} />
          <SkeletonTableRow columns={5} />
        </div>
      </div>
    </div>
  );
}
