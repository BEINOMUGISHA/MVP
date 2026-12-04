import { formatCompactCurrency, formatCurrency } from '@webinfo-net/shared';

import type { ListingSummary } from '@/lib/data/types';

/**
 * Presentation helpers for listings.
 *
 * The rule in this product is that a visitor always sees Ugandan shillings
 * and never has to guess whether a price is per month or a one-off.
 */

/** The price of a listing, split into an amount and a qualifier. */
export interface PriceLabel {
  /** The amount, e.g. "UGX 1,200,000". */
  amount: string;
  /** The qualifier, e.g. "per month" or "for sale". */
  suffix: string;
}

/**
 * Build the price label for a listing.
 *
 * A rental is shown per month and a sale shows no suffix, because "for sale"
 * is already said by the badge on the card.
 */
export function listingPrice(listing: {
  transactionType: string;
  price?: number;
  rentAmount?: number;
  paymentPeriod?: string;
}): PriceLabel {
  if (listing.transactionType === 'rent' || listing.transactionType === 'lease') {
    const period = listing.paymentPeriod ?? 'monthly';

    return {
      amount: formatCurrency(listing.rentAmount ?? 0),
      suffix: period === 'monthly' ? 'per month' : `per ${period.replace('-', ' ')}`,
    };
  }

  if (listing.transactionType === 'sale-or-rent') {
    return {
      amount: `${formatCompactCurrency(listing.price ?? 0)} · ${formatCompactCurrency(listing.rentAmount ?? 0)}`,
      suffix: 'sale · per month',
    };
  }

  return { amount: formatCurrency(listing.price ?? 0), suffix: 'for sale' };
}

/**
 * Where a listing is, as one line: "Ntinda, Kampala".
 */
export function locationLabel(listing: { area?: string; district: string }): string {
  if (!listing.area) return listing.district;
  if (listing.area.toLowerCase() === listing.district.toLowerCase()) return listing.district;
  return `${listing.area}, ${listing.district}`;
}

/**
 * The size of a listing, preferring floor area and falling back to plot area.
 */
export function sizeLabel(listing: { sizeSqm?: number; plotSizeSqm?: number }): string | null {
  if (listing.sizeSqm) return `${listing.sizeSqm} m²`;
  if (listing.plotSizeSqm) return `${listing.plotSizeSqm} m² plot`;
  return null;
}

/**
 * How many bedrooms a listing has, as words.
 */
export function bedroomLabel(bedrooms: number): string {
  if (bedrooms === 0) return 'Studio';
  return `${bedrooms} ${bedrooms === 1 ? 'bedroom' : 'bedrooms'}`;
}

/**
 * How many bathrooms a listing has, as words.
 */
export function bathroomLabel(bathrooms: number): string {
  if (bathrooms === 0) return 'No bathroom';
  return `${bathrooms} ${bathrooms === 1 ? 'bathroom' : 'bathrooms'}`;
}

/**
 * The search terms a listing should match against.
 */
export function listingSearchText(listing: ListingSummary): string {
  return [listing.title, listing.area, listing.district, listing.address]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}
