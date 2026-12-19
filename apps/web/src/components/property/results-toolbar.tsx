'use client';

import { Map as MapIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { Select } from '@/components/ui/select';
import { SORT_OPTIONS } from '@/lib/search-options';

export function ResultsToolbar({ total }: { total: number }) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedSort = searchParams.get('sort');
  const sort = SORT_OPTIONS.some((option) => option.value === requestedSort)
    ? requestedSort!
    : 'newest';
  const paramsForMap = new URLSearchParams(searchParams.toString());
  paramsForMap.delete('cursor');
  const query = paramsForMap.toString();

  function changeSort(value: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.set('sort', value);
    params.delete('cursor');
    const nextQuery = params.toString();
    router.push(nextQuery ? `${pathname}?${nextQuery}` : pathname, { scroll: false });
  }

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ink-200/80 bg-white p-3 sm:px-4">
      <p className="text-[13px] text-ink-600" aria-live="polite">
        <span className="font-semibold text-ink-900">{total}</span>{' '}
        {total === 1 ? 'property found' : 'properties found'}
      </p>
      <div className="flex w-full items-center gap-2 sm:w-auto">
        <label className="sr-only" htmlFor="results-sort">Sort listings</label>
        <div className="min-w-0 flex-1 sm:w-48 sm:flex-none">
          <Select
            id="results-sort"
            value={sort}
            onChange={(event) => changeSort(event.target.value)}
            options={SORT_OPTIONS}
            className="h-10 w-full text-[13px]"
          />
        </div>
        <Link
          href={query ? `/map?${query}` : '/map'}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-ink-200 bg-white px-3 text-[13px] font-semibold text-ink-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-900 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
        >
          <MapIcon className="size-4" aria-hidden />
          Map view
        </Link>
      </div>
    </div>
  );
}
