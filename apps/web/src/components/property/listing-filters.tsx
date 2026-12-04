'use client';

import { Filter, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import * as React from 'react';

import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import {
  ALL_DISTRICT_OPTIONS,
  AMENITY_OPTIONS,
  BATHROOM_OPTIONS,
  BEDROOM_OPTIONS,
  FURNISHING_OPTIONS,
  PROPERTY_TYPE_OPTIONS,
  RENT_BANDS,
  SALE_BANDS,
  SORT_OPTIONS,
  TRANSACTION_OPTIONS,
  parseBudgetBand,
} from '@/lib/search-options';
import { cn } from '@/lib/utils';

/**
 * The filter panel on the listings page.
 *
 * Every control writes straight to the URL. That is deliberate: the filters
 * are then shareable, bookmarkable and survive a refresh, and the server can
 * render the correct result set without any client state to keep in step.
 *
 * `useSearchParams` is used here, so the component that calls it is wrapped
 * in a Suspense boundary by the page.
 */
export interface ListingFiltersProps {
  /** The number of results currently shown, for the summary line. */
  total?: number;
  className?: string;
}

/** Read a single value out of the query string. */
function readParam(params: URLSearchParams, key: string): string {
  return params.get(key) ?? '';
}

export function ListingFilters({ total, className }: ListingFiltersProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [open, setOpen] = React.useState(false);

  const district = readParam(searchParams, 'district');
  const propertyType = readParam(searchParams, 'propertyType');
  const transactionType = readParam(searchParams, 'transactionType');
  const bedrooms = readParam(searchParams, 'bedrooms');
  const bathrooms = readParam(searchParams, 'bathrooms');
  const furnishing = readParam(searchParams, 'furnishing');
  const city = readParam(searchParams, 'city');
  const sort = readParam(searchParams, 'sort') || 'newest';
  const area = readParam(searchParams, 'area');
  const search = readParam(searchParams, 'search');

  // The property-type filter accepts several types at once, so the single
  // value has to be merged with the others.
  const selectedTypes = React.useMemo(() => {
    const values = searchParams.getAll('type').filter(Boolean);
    if (propertyType && !values.includes(propertyType)) values.push(propertyType);
    return values;
  }, [searchParams, propertyType]);

  // Every amenity chosen has to be present on the listing.
  const selectedAmenities = React.useMemo(
    () => searchParams.getAll('amenity').filter(Boolean),
    [searchParams],
  );

  const verifiedOnly = readParam(searchParams, 'verified') === 'true';
  const availableNow = readParam(searchParams, 'available') === 'now';

  const bands = transactionType === 'sale' ? SALE_BANDS : RENT_BANDS;

  // The price band is stored as min/max in the URL, so it has to be matched
  // back to a band before it can be shown in the control.
  const minPrice = readParam(searchParams, 'minPrice');
  const maxPrice = readParam(searchParams, 'maxPrice');
  const budgetValue = React.useMemo(() => {
    const match = bands.find(
      (band) =>
        (band.min === undefined || band.min.toString() === minPrice) &&
        (band.max === undefined || band.max.toString() === maxPrice),
    );
    return match?.value ?? '';
  }, [bands, minPrice, maxPrice]);

  const activeCount = [
    district,
    propertyType,
    transactionType,
    bedrooms,
    bathrooms,
    furnishing,
    city,
    budgetValue,
    area,
    search,
    selectedTypes.length ? 'types' : '',
    selectedAmenities.length ? 'amenities' : '',
    verifiedOnly ? 'verified' : '',
    availableNow ? 'available' : '',
  ].filter(Boolean).length;

  /**
   * Write a change into the URL and refresh the results.
   *
   * A change that removes a key removes every value of that key, which is
   * what the multi-value property-type filter needs.
   */
  function update(changes: Record<string, string | undefined>) {
    const params = new URLSearchParams(searchParams.toString());

    for (const [key, value] of Object.entries(changes)) {
      if (!value) {
        params.delete(key);
      } else {
        params.set(key, value);
      }
    }

    // Any filter change invalidates the current page and sort.
    if (!('sort' in changes)) params.delete('cursor');

    const query = params.toString();
    router.push(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  /** Add or remove one property type from the multi-select filter. */
  function toggleType(type: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.delete('type');
    params.delete('propertyType');

    const next = selectedTypes.includes(type)
      ? selectedTypes.filter((item) => item !== type)
      : [...selectedTypes, type];

    for (const value of next) params.append('type', value);

    const query = params.toString();
    router.push(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  /**
   * Add or remove one amenity from the multi-select filter.
   *
   * Every amenity chosen has to be present, so the filter narrows rather
   * than widens as more are picked.
   */
  function toggleAmenity(amenity: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.delete('amenity');

    const next = selectedAmenities.includes(amenity)
      ? selectedAmenities.filter((item) => item !== amenity)
      : [...selectedAmenities, amenity];

    for (const value of next) params.append('amenity', value);

    const query = params.toString();
    router.push(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  function clearAll() {
    router.push(pathname, { scroll: false });
  }

  const control = 'w-full';

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className="inline-flex items-center gap-2 rounded-lg border border-ink-200 bg-white px-3.5 py-2.5 text-[13px] font-semibold text-ink-800 transition-colors hover:border-emerald-300 hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30 lg:hidden"
        >
          <SlidersHorizontal className="size-4" aria-hidden />
          Filters
          {activeCount > 0 ? (
            <span className="flex size-5 items-center justify-center rounded-full bg-emerald-900 text-[10px] font-bold text-white">
              {activeCount}
            </span>
          ) : null}
        </button>

        <p className="hidden text-[13px] text-ink-500 lg:block">
          {total !== undefined ? (
            <>
              <span className="font-semibold text-ink-800">{total}</span>{' '}
              {total === 1 ? 'property' : 'properties'} found
            </>
          ) : null}
        </p>

        {activeCount > 0 ? (
          <button
            type="button"
            onClick={clearAll}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[13px] font-semibold text-emerald-700 transition-colors hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
          >
            <RotateCcw className="size-3.5" aria-hidden />
            Clear filters
          </button>
        ) : null}
      </div>

      {activeCount > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {[
            { key: 'district', label: district },
            { key: 'area', label: area },
            { key: 'city', label: city },
            { key: 'propertyType', label: propertyType.replace(/-/g, ' ') },
            { key: 'transactionType', label: transactionType === 'sale' ? 'For sale' : 'For rent' },
            { key: 'bedrooms', label: bedrooms ? `${bedrooms}+ beds` : '' },
            { key: 'bathrooms', label: bathrooms ? `${bathrooms}+ baths` : '' },
            {
              key: 'furnishing',
              label: furnishing ? `${furnishing.replace('-', ' ')} or better` : '',
            },
            { key: 'verified', label: verifiedOnly ? 'Verified only' : '' },
            { key: 'available', label: availableNow ? 'Available now' : '' },
            { key: 'search', label: search ? `“${search}”` : '' },
          ]
            .filter((chip) => chip.label)
            .map((chip) => (
              <li key={chip.key}>
                <button
                  type="button"
                  onClick={() => update({ [chip.key]: undefined })}
                  className="inline-flex items-center gap-1.5 rounded-full border border-ink-200 bg-white py-1 pl-3 pr-2 text-[12px] font-medium text-ink-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
                >
                  {chip.label}
                  <X className="size-3.5 text-ink-400" aria-hidden />
                  <span className="sr-only">Remove filter</span>
                </button>
              </li>
            ))}

          {/* The property types are a multi-select, so they are removed one at a time. */}
          {selectedTypes.map((type) => (
            <li key={`type-${type}`}>
              <button
                type="button"
                onClick={() => toggleType(type)}
                className="inline-flex items-center gap-1.5 rounded-full border border-ink-200 bg-white py-1 pl-3 pr-2 text-[12px] font-medium text-ink-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
              >
                {type.replace(/-/g, ' ')}
                <X className="size-3.5 text-ink-400" aria-hidden />
                <span className="sr-only">Remove property type</span>
              </button>
            </li>
          ))}

          {/* The amenities are a multi-select too, so they are removed one at a time. */}
          {selectedAmenities.map((amenity) => (
            <li key={`amenity-${amenity}`}>
              <button
                type="button"
                onClick={() => toggleAmenity(amenity)}
                className="inline-flex items-center gap-1.5 rounded-full border border-ink-200 bg-white py-1 pl-3 pr-2 text-[12px] font-medium text-ink-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
              >
                {amenity.replace(/-/g, ' ')}
                <X className="size-3.5 text-ink-400" aria-hidden />
                <span className="sr-only">Remove amenity</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {/* The panel is always open on a wide screen and collapsible on a phone. */}
      <div
        className={cn(
          'flex flex-col gap-5 rounded-2xl border border-ink-200/80 bg-white p-5',
          open ? 'flex' : 'hidden lg:flex',
        )}
      >
        <div className="flex items-center gap-2 lg:hidden">
          <Filter className="size-4 text-emerald-700" aria-hidden />
          <p className="font-display text-h5 font-bold text-ink-900">Filter results</p>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="filter-transaction" className="text-[12px] font-semibold text-ink-700">
            Buy or rent
          </label>
          <Select
            id="filter-transaction"
            className={control}
            value={transactionType}
            onChange={(event) => {
              const next = event.target.value;
              // The budget bands change with the transaction type, so the
              // price filter is cleared rather than left pointing at a band
              // that no longer exists.
              update({
                transactionType: next || undefined,
                minPrice: undefined,
                maxPrice: undefined,
              });
            }}
            options={TRANSACTION_OPTIONS}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="filter-district" className="text-[12px] font-semibold text-ink-700">
            District
          </label>
          <Select
            id="filter-district"
            className={control}
            value={district}
            onChange={(event) => update({ district: event.target.value || undefined })}
            options={ALL_DISTRICT_OPTIONS}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="filter-type" className="text-[12px] font-semibold text-ink-700">
            Property type
          </label>
          <Select
            id="filter-type"
            className={control}
            value={propertyType}
            onChange={(event) => update({ propertyType: event.target.value || undefined })}
            options={PROPERTY_TYPE_OPTIONS}
          />
        </div>

        {/* The visitor can narrow to several property types at once. */}
        <fieldset className="flex flex-col gap-1.5">
          <legend className="text-[12px] font-semibold text-ink-700">
            Property types
            <span className="ml-1 font-normal text-ink-400">select any</span>
          </legend>
          <div className="flex flex-wrap gap-1.5">
            {PROPERTY_TYPE_OPTIONS.slice(1).map((option) => {
              const active = selectedTypes.includes(option.value);

              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => toggleType(option.value)}
                  aria-pressed={active}
                  className={cn(
                    'rounded-full border px-2.5 py-1 text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30',
                    active
                      ? 'border-emerald-600 bg-emerald-700 text-white'
                      : 'border-ink-200 bg-white text-ink-700 hover:border-emerald-300 hover:bg-emerald-50',
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="filter-city" className="text-[12px] font-semibold text-ink-700">
            City or town
          </label>
          <input
            id="filter-city"
            type="text"
            defaultValue={city}
            placeholder="Kampala"
            onBlur={(event) => update({ city: event.target.value || undefined })}
            className="w-full rounded-lg border border-ink-200 bg-white px-3 py-2 text-[13px] text-ink-900 placeholder:text-ink-400 focus:border-emerald-500 focus:outline-none focus:ring-[3px] focus:ring-emerald-600/20"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="filter-furnishing" className="text-[12px] font-semibold text-ink-700">
            Furnishing
          </label>
          <Select
            id="filter-furnishing"
            className={control}
            value={furnishing}
            onChange={(event) => update({ furnishing: event.target.value || undefined })}
            options={FURNISHING_OPTIONS}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="filter-bathrooms" className="text-[12px] font-semibold text-ink-700">
            Bathrooms
          </label>
          <Select
            id="filter-bathrooms"
            className={control}
            value={bathrooms}
            onChange={(event) => update({ bathrooms: event.target.value || undefined })}
            options={BATHROOM_OPTIONS}
          />
        </div>

        {/* Two switches that narrow the results to the listings a buyer can act on now. */}
        <fieldset className="flex flex-col gap-2">
          <legend className="text-[12px] font-semibold text-ink-700">Listing status</legend>

          <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-ink-700">
            <input
              type="checkbox"
              checked={verifiedOnly}
              onChange={(event) => update({ verified: event.target.checked ? 'true' : undefined })}
              className="size-4 rounded border-ink-300 text-emerald-700 focus:ring-emerald-600/30"
            />
            Verified listings only
          </label>

          <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-ink-700">
            <input
              type="checkbox"
              checked={availableNow}
              onChange={(event) => update({ available: event.target.checked ? 'now' : undefined })}
              className="size-4 rounded border-ink-300 text-emerald-700 focus:ring-emerald-600/30"
            />
            Available to move into now
          </label>
        </fieldset>

        {/* The amenities a property has to offer. Every one chosen has to be
            present, so the results narrow as more are picked. */}
        <fieldset className="flex flex-col gap-1.5">
          <legend className="text-[12px] font-semibold text-ink-700">
            Amenities
            <span className="ml-1 font-normal text-ink-400">must have</span>
          </legend>
          <div className="flex flex-wrap gap-1.5">
            {AMENITY_OPTIONS.map((option) => {
              const active = selectedAmenities.includes(option.value);

              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => toggleAmenity(option.value)}
                  aria-pressed={active}
                  className={cn(
                    'rounded-full border px-2.5 py-1 text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30',
                    active
                      ? 'border-emerald-600 bg-emerald-700 text-white'
                      : 'border-ink-200 bg-white text-ink-700 hover:border-emerald-300 hover:bg-emerald-50',
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="filter-budget" className="text-[12px] font-semibold text-ink-700">
            {transactionType === 'sale' ? 'Price' : 'Monthly rent'}
          </label>
          <Select
            id="filter-budget"
            className={control}
            value={budgetValue}
            onChange={(event) => {
              const { min, max } = parseBudgetBand(event.target.value, bands);
              update({
                minPrice: min === undefined ? undefined : String(min),
                maxPrice: max === undefined ? undefined : String(max),
              });
            }}
            options={bands}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="filter-bedrooms" className="text-[12px] font-semibold text-ink-700">
            Bedrooms
          </label>
          <Select
            id="filter-bedrooms"
            className={control}
            value={bedrooms}
            onChange={(event) => update({ bedrooms: event.target.value || undefined })}
            options={BEDROOM_OPTIONS}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="filter-sort" className="text-[12px] font-semibold text-ink-700">
            Sort by
          </label>
          <Select
            id="filter-sort"
            className={control}
            value={sort}
            onChange={(event) => update({ sort: event.target.value })}
            options={SORT_OPTIONS}
          />
        </div>

        <Button variant="outline" className="w-full lg:hidden" onClick={() => setOpen(false)}>
          Show {total !== undefined ? `${total} ` : ''}results
        </Button>
      </div>
    </div>
  );
}
