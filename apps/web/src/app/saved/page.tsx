import type { Metadata } from 'next';
import Link from 'next/link';
import { Heart } from 'lucide-react';

import { ListingCard } from '@/components/property/listing-card';
import { getSavedListings, getSavedSearches } from '@/lib/data/repository';
import { SavedSearchesManager } from '@/components/property/saved-searches-manager';

export const metadata: Metadata = {
  title: 'Saved properties',
  description: 'The properties you have saved, ready to compare or come back to.',
  alternates: { canonical: '/saved' },
};

/**
 * The saved-properties page.
 *
 * A visitor saves the listings they are interested in and finds them here.
 * The page is personal, so it needs an account; without one the visitor is
 * invited to sign in rather than shown an empty list.
 */
export default async function SavedPage() {
  const saved = await getSavedListings();
  const searches = await getSavedSearches();

  if (saved.length === 0) {
    return (
      <div className="container-page py-16">
        <div className="mx-auto flex max-w-xl flex-col items-center gap-4 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
            <Heart className="size-6" aria-hidden />
          </span>
          <h1 className="font-display text-h2 font-extrabold tracking-[-0.02em] text-ink-900">
            No saved properties yet
          </h1>
          <p className="text-body text-ink-500">
            Save the listings you are interested in and they will be waiting here — on this device
            and on any other one you sign in on.
          </p>
          <Link
            href="/listings"
            className="rounded-lg bg-emerald-800 px-5 py-3 text-[13px] font-semibold text-white transition-colors hover:bg-emerald-900"
          >
            Browse properties
          </Link>
          <SavedSearchesManager searches={searches} />
        </div>
      </div>
    );
  }

  return (
    <div className="container-page py-10 lg:py-14">
      <header className="mb-8">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
          Your account
        </p>
        <h1 className="mt-2 font-display text-h1 font-extrabold tracking-[-0.024em] text-ink-900">
          Saved properties
        </h1>
        <p className="mt-2 max-w-2xl text-body text-ink-500">
          {saved.length} {saved.length === 1 ? 'property' : 'properties'} saved.
        </p>
      </header>

      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {saved.map((item) => (
          <li key={item.favoriteId}>
            <ListingCard listing={item.property} />
          </li>
        ))}
      </ul>

      <SavedSearchesManager searches={searches} />
    </div>
  );
}
