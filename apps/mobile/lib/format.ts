import {
  PROPERTY_TYPE_LABELS,
  TRANSACTION_TYPE_LABELS,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatPrice,
  formatRelativeTime,
} from '@webinfo-net/shared';
import type { PropertyType, TransactionType } from '@webinfo-net/shared';
import type { ListingSummary } from '@webinfo-net/shared/catalogue';

export { formatCurrency, formatDate, formatDateTime, formatPrice, formatRelativeTime };

/**
 * The name of a property type, in the words a person would use.
 *
 * The wording comes from the shared vocabulary, so the phone says exactly what
 * the site says.
 */
export function propertyTypeName(type: PropertyType): string {
  return PROPERTY_TYPE_LABELS[type] ?? type;
}

/**
 * The name of a transaction type, in the words a person would use.
 */
export function transactionTypeName(type: TransactionType): string {
  return TRANSACTION_TYPE_LABELS[type] ?? type;
}

/**
 * The price of a listing, with its period.
 *
 * A rent is shown with the period it is charged for, because "UGX 1,200,000"
 * on its own does not say whether that is a month or a year.
 */
export function listingPrice(
  listing: Pick<ListingSummary, 'price' | 'rentAmount' | 'transactionType' | 'paymentPeriod'>,
): string {
  if (listing.transactionType === 'rent' || listing.rentAmount) {
    return formatPrice(listing.rentAmount, { period: listing.paymentPeriod ?? 'monthly' });
  }

  return formatPrice(listing.price);
}

/**
 * Where a listing is.
 *
 * The neighbourhood first and the district after it, because the neighbourhood
 * is what a person searches for and the district is what they recognise.
 */
export function listingLocation(
  listing: Partial<Pick<ListingSummary, 'area' | 'city' | 'district'>>,
): string {
  const area = listing.area ?? listing.city;

  if (area && listing.district && area !== listing.district) {
    return `${area}, ${listing.district}`;
  }

  return area ?? listing.district ?? 'Uganda';
}

/**
 * The number of bedrooms and bathrooms, in the words a person would use.
 */
export function listingFacts(listing: Pick<ListingSummary, 'bedrooms' | 'bathrooms'>): string {
  const parts: string[] = [];

  if (listing.bedrooms > 0) {
    parts.push(`${listing.bedrooms} bed${listing.bedrooms === 1 ? '' : 's'}`);
  }
  if (listing.bathrooms > 0) {
    parts.push(`${listing.bathrooms} bath${listing.bathrooms === 1 ? '' : 's'}`);
  }

  return parts.join(' · ');
}

/**
 * The size of a listing, when it is known.
 */
export function listingSize(
  listing: Pick<ListingSummary, 'sizeSqm' | 'plotSizeSqm'>,
): string | null {
  const size = listing.sizeSqm ?? listing.plotSizeSqm;
  if (!size) return null;

  return `${size} m²`;
}
