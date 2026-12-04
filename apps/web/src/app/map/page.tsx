import type { Metadata } from 'next';
import Link from 'next/link';
import { Map as MapIcon } from 'lucide-react';

import { MapView } from '@/components/property/map-view';
import { getMapListings } from '@/lib/data/repository';

export const metadata: Metadata = {
  title: 'Properties on the map',
  description:
    'See where every property sits across Uganda. Plot listings by their exact coordinates and pan the map to explore a district.',
  alternates: { canonical: '/map' },
};

/**
 * The map page.
 *
 * A visitor who knows roughly where they want to live panning the map beats
 * reading a list of addresses.
 */
export default async function MapPage() {
  const listings = await getMapListings({
    north: 4.3,
    south: -1.6,
    east: 35.1,
    west: 29.5,
  });

  return (
    <div className="container-page py-10 lg:py-14">
      <header className="mb-8">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">Discovery</p>
        <h1 className="mt-2 font-display text-h1 font-extrabold tracking-[-0.024em] text-ink-900">
          Properties on the map
        </h1>
        <p className="mt-2 max-w-2xl text-body text-ink-500">
          {listings.length > 0
            ? `${listings.length} ${listings.length === 1 ? 'property is' : 'properties are'} plotted at their exact coordinates.`
            : 'No listing on this deployment carries coordinates yet, so there is nothing to plot. An agency adds them when it registers a property.'}
        </p>
      </header>

      {listings.length > 0 ? (
        <MapView listings={listings} />
      ) : (
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-ink-300 bg-white px-6 py-16 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
            <MapIcon className="size-6" aria-hidden />
          </span>
          <h2 className="font-display text-h3 font-bold text-ink-900">Nothing to plot yet</h2>
          <p className="max-w-md text-body text-ink-500">
            Every listing on this deployment is published without coordinates. Ask the agency for
            the exact location, or browse the listings by district instead.
          </p>
          <Link
            href="/listings"
            className="rounded-lg bg-emerald-800 px-5 py-3 text-[13px] font-semibold text-white transition-colors hover:bg-emerald-900"
          >
            Browse all listings
          </Link>
        </div>
      )}
    </div>
  );
}
