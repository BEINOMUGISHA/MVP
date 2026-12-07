'use client';

import { MapPin, Search, Building2, Wallet } from 'lucide-react';
import { useRouter } from 'next/navigation';
import * as React from 'react';

import { Button } from '@/components/ui/button';
import {
  LOCATION_OPTIONS,
  PROPERTY_TYPE_OPTIONS,
  RENT_BANDS,
  SALE_BANDS,
  TRANSACTION_OPTIONS,
  parseBudgetBand,
  type SearchOption,
} from '@/lib/search-options';
import { cn } from '@/lib/utils';

/**
 * The homepage search bar.
 *
 * This is the most important control on the site, and it carries one rule:
 * a visitor can search without an account. There is no sign-in step, no
 * "create an account to continue", no modal. The form navigates to the
 * listings page with the filters in the URL, so a search can be bookmarked
 * or pasted into a message.
 *
 * Native `<select>` elements are used throughout. On a phone they open the
 * OS picker, which is what people expect, and they work without JavaScript.
 */
export interface PropertySearchFormProps {
  /** Pre-fills the controls, e.g. when returning to the homepage. */
  defaults?: {
    district?: string;
    propertyType?: string;
    transactionType?: string;
    budget?: string;
    search?: string;
  };
  /** `hero` sits over a photograph; `panel` is the boxed variant. */
  variant?: 'hero' | 'panel';
  className?: string;
}

/**
 * One of the labelled boxes in the search bar.
 *
 * Named `SearchField` rather than `Field` so that the one `Field` in the
 * codebase — the labelled row of a form, in `@/components/ui/field` — stays
 * the only one called that. The two do different jobs: this one carries an
 * icon and an uppercase micro-label and wraps a control; that one carries a
 * label, a hint and an error and belongs to a form.
 */
function SearchField({
  icon: Icon,
  label,
  children,
  className,
}: {
  icon: typeof MapPin;
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('relative flex min-w-0 flex-col', className)}>
      <label className="flex items-center gap-1.5 px-1 pb-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-ink-500">
        <Icon className="size-3.5 text-emerald-700" aria-hidden />
        {label}
      </label>
      {children}
    </div>
  );
}

/**
 * A styled native select that matches the search bar.
 */
function SearchSelect({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  options: SearchOption[];
  label: string;
  className?: string;
}) {
  return (
    <select
      value={value}
      aria-label={label}
      onChange={(event) => onChange(event.target.value)}
      className={cn(
        'h-11 w-full appearance-none rounded-lg border border-ink-200 bg-white px-3 pr-9 text-sm font-medium text-ink-900',
        'transition-[border-color,box-shadow] duration-150 ease-standard',
        'focus:outline-none focus:border-emerald-600 focus:ring-[3px] focus:ring-emerald-600/25',
        className,
      )}
    >
      {options.map((option) => (
        <option key={option.value || 'any'} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

export function PropertySearchForm({
  defaults,
  variant = 'hero',
  className,
}: PropertySearchFormProps) {
  const router = useRouter();

  const [district, setDistrict] = React.useState(defaults?.district ?? '');
  const [propertyType, setPropertyType] = React.useState(defaults?.propertyType ?? '');
  const [transactionType, setTransactionType] = React.useState(defaults?.transactionType ?? '');
  const [budget, setBudget] = React.useState(defaults?.budget ?? '');

  // The budget bands differ between rent and sale, so the list has to follow
  // the transaction type. A band that is no longer valid is treated as "any",
  // which is derived rather than stored so the control can never show a
  // budget that does not belong to the chosen transaction type.
  const bands = transactionType === 'sale' ? SALE_BANDS : RENT_BANDS;
  const budgetValue = bands.some((band) => band.value === budget) ? budget : '';

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const params = new URLSearchParams();
    if (district) params.set('district', district);
    if (propertyType) params.set('propertyType', propertyType);
    if (transactionType) params.set('transactionType', transactionType);

    const { min, max } = parseBudgetBand(budgetValue, bands);
    if (min !== undefined) params.set('minPrice', String(min));
    if (max !== undefined) params.set('maxPrice', String(max));

    const query = params.toString();
    router.push(query ? `/listings?${query}` : '/listings');
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-label="Search properties"
      className={cn(
        'rounded-2xl border border-ink-200/80 bg-white/95 p-4 shadow-xl backdrop-blur-md',
        'sm:p-5',
        variant === 'panel' && 'shadow-lg',
        className,
      )}
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1fr_auto] lg:items-end lg:gap-2">
        <SearchField icon={MapPin} label="Location">
          <SearchSelect
            label="Location"
            value={district}
            onChange={setDistrict}
            options={LOCATION_OPTIONS}
          />
        </SearchField>

        <SearchField icon={Building2} label="Property type">
          <SearchSelect
            label="Property type"
            value={propertyType}
            onChange={setPropertyType}
            options={PROPERTY_TYPE_OPTIONS}
          />
        </SearchField>

        <SearchField icon={Wallet} label="Buy or rent">
          <SearchSelect
            label="Buy or rent"
            value={transactionType}
            onChange={setTransactionType}
            options={TRANSACTION_OPTIONS}
          />
        </SearchField>

        <SearchField icon={Wallet} label="Budget">
          <SearchSelect label="Budget" value={budgetValue} onChange={setBudget} options={bands} />
        </SearchField>

        <Button type="submit" variant="action" size="lg" className="w-full lg:w-auto lg:px-8">
          <Search aria-hidden />
          Search
        </Button>
      </div>

      <p className="mt-3 flex items-center gap-1.5 text-[12px] text-ink-500">
        <span className="size-1.5 rounded-full bg-green-500" aria-hidden />
        Free to search. No account needed to browse listings and photos.
      </p>
    </form>
  );
}
