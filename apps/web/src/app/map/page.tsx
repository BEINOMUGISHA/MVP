import type { Metadata } from 'next';
import Link from 'next/link';
import { Map as MapIcon } from 'lucide-react';

import { MapView } from '@/components/property/map-view';
import { SampleDataNotice } from '@/components/marketing/sample-data-notice';
import { mayUseSampleData } from '@/lib/data/convex-client';
import { getMapListings } from '@/lib/data/repository';
import { parseListingFilters } from '@/lib/search-params';

export const metadata: Metadata = {
  title: 'Properties on the map',
  description:
    'See where every property sits across Uganda. Pan the Google map to explore a district and select a property to see the details.',
  alternates: { canonical: '/map' },
};

/**
 * The map page.
 *
 * A visitor who knows roughly where they want to live panning the map beats
 * reading a list of addresses.
 *
 * The pins are approximate — the map plots every published listing at once,
 * and an exact map of every home is not something the public is owed. The
 * exact position of a listing is released to a customer who holds a confirmed
 * viewing.
 */
export default async function MapPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const raw = await searchParams;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    if (Array.isArray(value)) value.forEach((entry) => params.append(key, entry));
    else if (value !== undefined) params.set(key, value);
  }
  const filters = parseListingFilters(params);
  const query = params.toString();
  const listings = await getMapListings(
    {
      north: 4.3,
      south: -1.6,
      east: 35.1,
      west: 29.5,
    },
    filters,
  );
  const hasSearchFilters = Boolean(
    filters.district ||
      filters.city ||
      filters.area ||
      filters.propertyType ||
      filters.propertyTypes?.length ||
      filters.transactionType ||
      filters.minPrice !== undefined ||
      filters.maxPrice !== undefined ||
      filters.minRent !== undefined ||
      filters.maxRent !== undefined ||
      filters.bedrooms !== undefined ||
      filters.bathrooms !== undefined ||
      filters.amenities?.length ||
      filters.furnishing ||
      filters.verifiedOnly ||
      filters.availableNow ||
      filters.search,
  );

  // The pins below are either real listings or invented ones, and a visitor
  // is entitled to know which.
  const source = mayUseSampleData() ? 'sample' : 'live';

  return (
    <div className="container-page py-10 lg:py-14">
      <header className="mb-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
              Discovery
            </p>
            <h1 className="mt-2 font-display text-h1 font-extrabold tracking-[-0.024em] text-ink-900">
              Properties on the map
            </h1>
            <p className="mt-2 max-w-2xl text-body text-ink-500">
              {listings.length > 0
                ? `${listings.length} ${listings.length === 1 ? 'property is' : 'properties are'} plotted at an approximate position, with the area they may really be in shown around each pin.`
                : hasSearchFilters
                  ? 'No properties with map coordinates match these filters. Adjust your search or browse the filtered list.'
                  : 'No listing on this deployment carries coordinates yet, so there is nothing to plot. An agency adds them when it registers a property.'}
            </p>
          </div>
          <Link
            href={query ? `/listings?${query}` : '/listings'}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-ink-200 bg-white px-4 text-[13px] font-semibold text-ink-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-900 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
          >
            Browse as a list
          </Link>
        </div>
      </header>

      {source === 'sample' ? <SampleDataNotice source={source} className="mb-8" /> : null}

      {listings.length > 0 ? (
        <MapView listings={listings} />
      ) : (
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-ink-300 bg-white px-6 py-16 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
            <MapIcon className="size-6" aria-hidden />
          </span>
          <h2 className="font-display text-h3 font-bold text-ink-900">
            {hasSearchFilters ? 'No mapped properties match' : 'Nothing to plot yet'}
          </h2>
          <p className="max-w-md text-body text-ink-500">
            {hasSearchFilters
              ? 'Try broader filters or see every property matching your search in the list view.'
              : 'Every listing on this deployment is published without coordinates. Ask the agency for the exact location, or browse the listings by district instead.'}
          </p>
          <Link
            href={query ? `/listings?${query}` : '/listings'}
            className="rounded-lg bg-emerald-800 px-5 py-3 text-[13px] font-semibold text-white transition-colors hover:bg-emerald-900"
          >
            {hasSearchFilters ? 'View matching listings' : 'Browse all listings'}
          </Link>
        </div>
      )}
    </div>
  );
}
