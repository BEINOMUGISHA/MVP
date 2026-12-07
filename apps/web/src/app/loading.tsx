import { Skeleton, SkeletonPropertyCard, SkeletonText } from '@/components/ui/skeleton';

/**
 * The loading state for every route.
 *
 * Next.js shows this while the server prepares a page. Without it the
 * browser holds whatever was on screen and then swaps the whole thing, which
 * reads as the site having frozen; with it the reader sees the shape of what
 * is coming and the page does not jump when the data lands.
 *
 * The skeleton is deliberately shaped like a listing grid, because that is
 * what most of the site's pages are.
 */
export default function Loading() {
  return (
    <div className="container-page py-16" role="status" aria-live="polite">
      <span className="sr-only">Loading…</span>

      <Skeleton className="h-3.5 w-28" />
      <Skeleton className="mt-4 h-10 w-2/3 max-w-xl" />
      <SkeletonText className="mt-4 max-w-xl" lines={2} />

      <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        <SkeletonPropertyCard />
        <SkeletonPropertyCard />
        <SkeletonPropertyCard className="hidden lg:block" />
      </div>
    </div>
  );
}
