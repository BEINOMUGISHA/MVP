'use client';

import { Building2, Loader2 } from 'lucide-react';
import { usePathname, useSearchParams } from 'next/navigation';
import * as React from 'react';

import { ListingCard } from '@/components/property/listing-card';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/states';
import type { ListingPage } from '@/lib/data/types';

/**
 * The results grid.
 *
 * The first page arrives from the server, already rendered. "Load more" asks
 * the API for the next page and appends it, so the visitor keeps their place
 * and the scroll position is not lost.
 *
 * The page gives this component a `key` built from the query string. When a
 * filter changes, React remounts the component with a fresh first page
 * rather than the component having to reset its own state.
 */
export interface ListingResultsProps {
  initialPage: ListingPage;
  /** A message shown when the filters match nothing. */
  emptyTitle?: string;
  emptyDescription?: string;
}

export function ListingResults({
  initialPage,
  emptyTitle = 'No properties match those filters',
  emptyDescription = 'Try widening the budget, clearing the district, or searching a nearby area.',
}: ListingResultsProps) {
  const [items, setItems] = React.useState(initialPage.items);
  const [cursor, setCursor] = React.useState(initialPage.continueCursor);
  const [isDone, setIsDone] = React.useState(initialPage.isDone);
  const [total, setTotal] = React.useState(initialPage.total);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const pathname = usePathname();
  const searchParams = useSearchParams();

  async function loadMore() {
    if (!cursor || loading) return;

    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams(searchParams.toString());
      params.set('cursor', cursor);

      const response = await fetch(`/api/listings?${params.toString()}`);
      if (!response.ok) throw new Error('Could not load more listings.');

      const page = (await response.json()) as ListingPage;

      setItems((current) => [...current, ...page.items]);
      setCursor(page.continueCursor);
      setIsDone(page.isDone);
      setTotal(page.total);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load more listings.');
    } finally {
      setLoading(false);
    }
  }

  if (items.length === 0) {
    return (
      <EmptyState
        icon={Building2}
        layout="page"
        title={emptyTitle}
        description={emptyDescription}
        action={{ label: 'Clear filters', href: pathname }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((listing) => (
          <ListingCard key={listing.id} listing={listing} />
        ))}
      </div>

      <div className="flex flex-col items-center gap-3 border-t border-ink-200 pt-6">
        <p className="text-[13px] text-ink-500">
          Showing <span className="font-semibold text-ink-800">{items.length}</span> of{' '}
          <span className="font-semibold text-ink-800">{total}</span> properties
        </p>

        {error ? (
          <p role="alert" className="text-[13px] text-danger">
            {error}
          </p>
        ) : null}

        {!isDone ? (
          <Button
            variant="outline"
            size="lg"
            onClick={loadMore}
            loading={loading}
            loadingText="Loading"
          >
            Load more properties
          </Button>
        ) : (
          <p className="flex items-center gap-2 text-[13px] text-ink-400">
            <Loader2 className="size-3.5" aria-hidden />
            That is every property matching these filters.
          </p>
        )}
      </div>
    </div>
  );
}
