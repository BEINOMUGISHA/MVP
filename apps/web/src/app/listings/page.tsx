import type { Metadata } from 'next';
import { Suspense } from 'react';

import { ListingFilters } from '@/components/property/listing-filters';
import { ListingResults } from '@/components/property/listing-results';
import { ResultsToolbar } from '@/components/property/results-toolbar';
import { CompareTray } from '@/components/property/compare-tray';
import { SaveSearchButton } from '@/components/property/save-search-button';
import { RecentlyViewedRail } from '@/components/property/recently-viewed-rail';
import { SampleDataNotice } from '@/components/marketing/sample-data-notice';
import { mayUseSampleData } from '@/lib/data/convex-client';
import { getAgencies, getComparison, getListings, recordSearchEvent } from '@/lib/data/repository';
import { describeResultSummary, parseListingFilters } from '@/lib/search-params';

export const metadata: Metadata = {
  title: 'Property listings in Uganda',
  description:
    'Search houses for rent, apartments, shops, offices and land for sale across Kampala, Wakiso and 30+ districts. Free to browse — no account needed.',
  alternates: { canonical: '/listings' },
};

/**
 * The property listings page.
 *
 * The filters live in the URL, so the page reads them from `searchParams` on
 * the server and renders the correct result set directly. That keeps the
 * first paint useful — a visitor following a shared link sees their results
 * immediately, not an empty grid that fills in afterwards.
 */
export default async function ListingsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = new URLSearchParams();

  const raw = await searchParams;
  for (const [key, value] of Object.entries(raw)) {
    if (Array.isArray(value)) {
      value.forEach((entry) => params.append(key, entry));
    } else if (value !== undefined) {
      params.set(key, value);
    }
  }

  const filters = parseListingFilters(params);
  const [page, comparison] = await Promise.all([
    getListings({ ...filters, limit: 12 }),
    getComparison(),
  ]);
  const source = mayUseSampleData() ? 'sample' : 'live';
  await recordSearchEvent({ ...filters }, page.total);

  // When the listing is an agency's own portfolio, the heading names them.
  const agency = filters.agencyId
    ? (await getAgencies({ limit: 60 })).find((item) => item.id === filters.agencyId)
    : undefined;

  const heading =
    filters.transactionType === 'sale'
      ? 'Property for sale'
      : filters.transactionType === 'rent'
        ? 'Property for rent'
        : agency
          ? `${agency.name} listings`
          : 'All property listings';

  const summary = describeResultSummary(filters, page.total, agency?.name);

  return (
    <div className="container-page py-10 lg:py-14">
      <header className="mb-8">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
          Marketplace
        </p>
        <h1 className="mt-2 font-display text-h1 font-extrabold tracking-[-0.024em] text-ink-900">
          {heading}
        </h1>
        <div className="mt-2 flex flex-col items-start gap-3 sm:flex-row sm:items-end sm:justify-between">
          <p className="max-w-2xl text-body text-ink-500">{summary}</p>
          <SaveSearchButton resultCount={page.total} />
        </div>
      </header>

      {source === 'sample' ? <SampleDataNotice source={source} className="mb-8" /> : null}

      <div className="grid gap-8 lg:grid-cols-[18rem_1fr] lg:gap-10">
        <aside aria-label="Filter listings" className="lg:sticky lg:top-24 lg:self-start">
          {/* `useSearchParams` needs a Suspense boundary in a production build. */}
          <Suspense fallback={<div className="h-96 rounded-2xl bg-ink-100" />}>
            <ListingFilters total={page.total} />
          </Suspense>
        </aside>

        <section aria-label="Search results">
          <Suspense fallback={<div className="mb-4 h-16 rounded-xl bg-ink-100" />}>
            <ResultsToolbar total={page.total} />
          </Suspense>
          <Suspense fallback={<div className="h-96 rounded-2xl bg-ink-100" />}>
            {/* The key is the query string: a filter change remounts the
                results with a fresh first page from the server. */}
            <ListingResults key={params.toString()} initialPage={page} />
          </Suspense>
        </section>
      </div>

      <div className="mt-14">
        <RecentlyViewedRail />
      </div>

      {/* The tray appears as soon as the visitor has something to compare. */}
      <CompareTray
        listings={comparison.properties.map((property) => ({
          id: property.id,
          title: property.title,
          imageUrls: property.imageUrls,
        }))}
      />
    </div>
  );
}
