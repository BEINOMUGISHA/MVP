/**
 * Listing rules: filtering, sorting and visibility.
 *
 * These functions are pure so the same logic can run in a Convex query, on
 * the server during SSR, and on the client for optimistic filtering.
 */
import {
  FURNISHING_RANK,
  PAYMENT_PERIOD_MONTHS,
  formatCurrency,
  type Amenity,
  type MapBounds,
  type Property,
  type PropertyBudget,
  type PropertyComparisonRow,
  type PropertyFilters,
  type PropertySort,
} from '@webinfo-net/shared';

import type { AccessContext } from './permissions.js';
import { can, isPlatformStaff } from './permissions.js';

import { monthlyEquivalent } from './pricing.js';

/** The number a search should compare against for a given property. */
export function comparisonPrice(property: Property): number {
  if (property.transactionType === 'sale' || property.transactionType === 'sale-or-rent') {
    return property.price ?? 0;
  }
  return property.rentAmount ?? 0;
}

/** Whether the price belongs to the sale side or the rent side of a filter. */
function isRentSide(property: Property): boolean {
  return property.transactionType === 'rent' || property.transactionType === 'lease';
}

/**
 * Does a listing fall inside a budget the customer expressed in their own words?
 *
 * A budget carries the period it was quoted in, and a listing carries the
 * period it is collected in. Both sides are brought down to a month before
 * they are compared, so "UGX 800,000 a month" and a listing that asks
 * "UGX 9,600,000 a year" are recognised as the same money.
 *
 * A budget with no period is read as a monthly figure on the rent side,
 * because that is how rents are quoted in this market, and as the asking
 * price on the sale side. A listing quoted annually is still compared on its
 * monthly equivalent, so a customer who says "below 800,000" is not shown
 * down the rent of a yearly lease they can plainly afford.
 *
 * The floor of a range, such as "between 100 million and 200 million", is
 * honoured on both sides.
 */
export function matchesBudget(property: Property, budget: PropertyBudget): boolean {
  if (budget.currency !== 'UGX') return true;

  const ceiling = budget.amount;
  const floor = budget.floor;

  if (property.transactionType === 'sale') {
    const price = property.price ?? 0;
    return withinBound(price, ceiling, budget.bound, floor);
  }

  const rent = property.rentAmount ?? 0;
  if (rent <= 0) return false;

  // The customer's figure, brought down to a month.
  const customerMonthly = budget.period
    ? monthlyEquivalent(budget.amount, PAYMENT_PERIOD_MONTHS[budget.period])
    : budget.amount;

  // The listing's figure, brought down to a month.
  const listingMonthly = monthlyEquivalent(
    rent,
    PAYMENT_PERIOD_MONTHS[property.paymentPeriod ?? 'monthly'],
  );

  const customerFloor =
    floor === undefined
      ? undefined
      : budget.period
        ? monthlyEquivalent(floor, PAYMENT_PERIOD_MONTHS[budget.period])
        : floor;

  return withinBound(listingMonthly, customerMonthly, budget.bound, customerFloor);
}

/**
 * Compare a figure against a budget bound.
 *
 * A range is checked on both sides; a single bound is checked on one.
 */
function withinBound(
  value: number,
  target: number,
  bound: PropertyBudget['bound'],
  floor: number | undefined,
): boolean {
  if (bound === 'max' && value > target) return false;
  if (bound === 'min' && value < target) return false;
  if (bound === 'exact' && value !== target) return false;
  if (floor !== undefined && value < floor) return false;
  return true;
}

/**
 * Whether a property falls inside a map viewport.
 *
 * A property without coordinates cannot be placed on a map, so it is left out
 * of a map search rather than being shown at an assumed position.
 */
export function isWithinBounds(property: Property, bounds: MapBounds): boolean {
  if (property.latitude === undefined || property.longitude === undefined) return false;

  return (
    property.latitude <= bounds.north &&
    property.latitude >= bounds.south &&
    property.longitude <= bounds.east &&
    property.longitude >= bounds.west
  );
}

/**
 * Whether a property can be occupied now.
 *
 * A property that is let agreed or currently occupied is not one a visitor
 * can move into today.
 */
export function isAvailableNow(property: Property): boolean {
  return property.availabilityStatus === 'available-now';
}

/**
 * Apply the search filters to a set of properties.
 *
 * `minPrice`/`maxPrice` apply to sale prices and `minRent`/`maxRent` apply to
 * rents, so a combined "sale or rent" search can narrow both sides.
 *
 * The generic keeps the caller's own type — a Convex document stays a Convex
 * document, so the joins that follow the filter still type-check.
 */
export function filterProperties<T extends Property>(
  properties: readonly T[],
  filters: PropertyFilters,
): T[] {
  const search = filters.search?.trim().toLowerCase();

  return properties.filter((property) => {
    if (filters.district && property.district !== filters.district) return false;

    if (filters.city && property.city?.toLowerCase() !== filters.city.toLowerCase()) {
      return false;
    }

    if (filters.area && property.area?.toLowerCase() !== filters.area.toLowerCase()) return false;

    if (filters.propertyType && property.propertyType !== filters.propertyType) return false;

    if (filters.propertyTypes?.length && !filters.propertyTypes.includes(property.propertyType)) {
      return false;
    }

    if (
      filters.transactionType &&
      property.transactionType !== filters.transactionType &&
      property.transactionType !== 'sale-or-rent'
    ) {
      return false;
    }
    if (filters.agencyId && property.agencyId !== filters.agencyId) return false;
    if (filters.agentId && property.agentId !== filters.agentId) return false;
    if (filters.isFeatured !== undefined && property.isFeatured !== filters.isFeatured)
      return false;

    if (filters.bedrooms !== undefined && property.bedrooms < filters.bedrooms) return false;
    if (filters.bathrooms !== undefined && property.bathrooms < filters.bathrooms) return false;

    if (filters.amenities?.length) {
      const owned = new Set(property.amenities);
      if (!filters.amenities.every((amenity) => owned.has(amenity as Amenity))) return false;
    }

    // A "furnished" filter also matches a fully furnished property.
    if (filters.furnishing) {
      if (FURNISHING_RANK[property.furnishing] < FURNISHING_RANK[filters.furnishing]) {
        return false;
      }
    }

    if (filters.verifiedOnly && !property.isVerified) return false;

    if (filters.availableNow && !isAvailableNow(property)) return false;

    if (filters.availableFrom !== undefined) {
      const from = property.availableFrom ?? 0;
      if (from < filters.availableFrom) return false;
    }

    if (filters.bounds && !isWithinBounds(property, filters.bounds)) return false;

    const rentSide = isRentSide(property);
    const price = comparisonPrice(property);

    // The price filter bounds whatever the listing is asking for — the sale
    // price of a listing for sale, the rent of a listing to let. A visitor
    // who asks for "over 300 million" should not be shown a 1.5 million
    // shilling rental.
    if (filters.minPrice !== undefined && price < filters.minPrice) return false;
    if (filters.maxPrice !== undefined && price > filters.maxPrice) return false;

    // The rent filter narrows the rental side further.
    if (rentSide) {
      if (filters.minRent !== undefined && price < filters.minRent) return false;
      if (filters.maxRent !== undefined && price > filters.maxRent) return false;
    }

    // A budget quoted in the customer's own words, with its period.
    if (filters.budget && !matchesBudget(property, filters.budget)) return false;

    // A payment period the customer asked for, e.g. a monthly lease.
    if (
      filters.paymentPeriod !== undefined &&
      property.paymentPeriod !== undefined &&
      property.paymentPeriod !== filters.paymentPeriod
    ) {
      return false;
    }

    if (search) {
      const haystack =
        `${property.title} ${property.description} ${property.area ?? ''} ${property.district} ${
          property.city ?? ''
        } ${property.reference ?? ''}`.toLowerCase();
      if (!haystack.includes(search)) return false;
    }

    return true;
  });
}

/** Sort properties for display. The sort is stable and never mutates the input. */
export function sortProperties<T extends Property>(
  properties: readonly T[],
  sort: PropertySort,
): T[] {
  const sorted = [...properties];

  switch (sort) {
    case 'price-asc':
      sorted.sort((a, b) => comparisonPrice(a) - comparisonPrice(b));
      break;
    case 'price-desc':
      sorted.sort((a, b) => comparisonPrice(b) - comparisonPrice(a));
      break;
    case 'popular':
      sorted.sort((a, b) => b.viewCount + b.inquiryCount - (a.viewCount + a.inquiryCount));
      break;
    case 'featured':
      sorted.sort((a, b) => {
        if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
        return (b.publishedAt ?? b.createdAt) - (a.publishedAt ?? a.createdAt);
      });
      break;
    case 'largest':
      sorted.sort((a, b) => (b.sizeSqm ?? 0) - (a.sizeSqm ?? 0));
      break;
    case 'most-bedrooms':
      sorted.sort((a, b) => b.bedrooms - a.bedrooms || b.bathrooms - a.bathrooms);
      break;
    case 'newest':
    default:
      sorted.sort((a, b) => b.createdAt - a.createdAt);
      break;
  }

  return sorted;
}

/**
 * Whether a property should appear in public search results.
 * Only published listings are public.
 */
export function isPublished(property: Property): boolean {
  return property.status === 'published';
}

/**
 * Whether `viewer` may see the full details of `property`.
 *
 * Public users see published listings. Agency members and platform admins can
 * always see their own listings, including drafts awaiting review.
 */
export function canViewProperty(property: Property, viewer: AccessContext | null): boolean {
  if (!viewer) return isPublished(property);
  if (isPlatformStaff(viewer.role)) return true;
  if (viewer.membership?.agencyId === property.agencyId) return true;
  return isPublished(property);
}

/** Whether `viewer` may edit the listing. */
export function canEditProperty(property: Property, viewer: AccessContext | null): boolean {
  if (!viewer) return false;
  return can(viewer, 'property:update', property.agencyId);
}

/** Whether `viewer` may publish or unpublish a listing. */
export function canPublishProperty(property: Property, viewer: AccessContext | null): boolean {
  if (!viewer) return false;
  return can(viewer, 'property:publish', property.agencyId);
}

/**
 * The headline price shown on a listing card.
 *
 * The money is written by the shared currency helper, so the card in the
 * marketplace, the card in the search results and the panel in the
 * dashboard all spell an amount the same way — one place decides that a
 * shilling is written "UGX 1,500,000" and not "1500000 UGX".
 */
export function headlinePrice(property: Property): string {
  if (property.transactionType === 'sale') {
    return property.price ? formatCurrency(property.price) : 'Price on request';
  }
  if (property.transactionType === 'sale-or-rent') {
    return 'For Sale or Rent';
  }
  if (!property.rentAmount) return 'Rent on request';
  const period = property.paymentPeriod ?? 'monthly';
  const suffix = period === 'monthly' ? '/month' : `/${period.replace('-', ' ')}`;
  return `${formatCurrency(property.rentAmount)}${suffix}`;
}

/* -------------------------------------------------------------------------- */
/* Similar listings                                                            */
/* -------------------------------------------------------------------------- */

/**
 * How similar a candidate is to the listing the visitor is looking at.
 *
 * The score is a weighted sum of the attributes a buyer actually compares —
 * where it is, what it is, how big it is and what it costs — with a bonus for
 * sharing amenities. A score of zero means the candidate has nothing in
 * common and should not be shown.
 */
export function similarityScore(source: Property, candidate: Property): number {
  let score = 0;

  if (candidate.district === source.district) {
    score += 30;

    // The city is a subdivision of the district, so it only counts when the
    // two agree on the district too.
    if (candidate.city && source.city && candidate.city === source.city) score += 15;
  }

  if (candidate.area && source.area && candidate.area === source.area) score += 20;

  if (candidate.propertyType === source.propertyType) score += 25;
  if (candidate.transactionType === source.transactionType) score += 10;

  const bedroomGap = Math.abs(candidate.bedrooms - source.bedrooms);
  score += Math.max(0, 15 - bedroomGap * 5);

  const bathroomGap = Math.abs(candidate.bathrooms - source.bathrooms);
  score += Math.max(0, 8 - bathroomGap * 4);

  if (candidate.furnishing === source.furnishing) score += 5;

  const sourcePrice = comparisonPrice(source);
  const candidatePrice = comparisonPrice(candidate);

  if (sourcePrice > 0 && candidatePrice > 0) {
    // Within 10% of the original price is a close match; the bonus tapers off.
    const ratio = Math.min(sourcePrice, candidatePrice) / Math.max(sourcePrice, candidatePrice);
    score += Math.round(ratio * 10);
  }

  const sharedAmenities = candidate.amenities.filter((amenity) =>
    source.amenities.includes(amenity),
  );
  score += Math.min(10, sharedAmenities.length * 2);

  // The listing itself is never similar to itself.
  if (candidate._id === source._id) return 0;

  return score;
}

/** The lowest score a candidate must reach to be shown as a similar listing. */
export const SIMILARITY_THRESHOLD = 30;

/**
 * The listings most similar to `source`, best first.
 *
 * `limit` bounds the result and the candidate pool is capped so the scoring
 * stays cheap on a large table.
 */
export function similarProperties<T extends Property>(
  source: Property,
  candidates: readonly T[],
  limit = 6,
): T[] {
  return candidates
    .map((candidate) => ({ candidate, score: similarityScore(source, candidate) }))
    .filter((entry) => entry.score >= SIMILARITY_THRESHOLD)
    .sort((a, b) => b.score - a.score || b.candidate.viewCount - a.candidate.viewCount)
    .slice(0, limit)
    .map((entry) => entry.candidate);
}

/* -------------------------------------------------------------------------- */
/* Comparison                                                                  */
/* -------------------------------------------------------------------------- */

/** A field the comparison table shows, and how to read it off a listing. */
interface ComparisonField {
  field: string;
  label: string;
  read: (property: Property) => string | number | boolean | null;
}

/**
 * The fields shown when two or more listings are compared.
 *
 * The order is the order the rows appear in the table: what the property is,
 * where it is, how big it is, what it costs and what comes with it.
 */
const COMPARISON_FIELDS: readonly ComparisonField[] = [
  {
    field: 'price',
    label: 'Price',
    read: (property) =>
      property.transactionType === 'rent' || property.transactionType === 'lease'
        ? (property.rentAmount ?? null)
        : (property.price ?? null),
  },
  {
    field: 'propertyType',
    label: 'Property type',
    read: (property) => property.propertyType,
  },
  {
    field: 'transactionType',
    label: 'Listed as',
    read: (property) => property.transactionType,
  },
  {
    field: 'bedrooms',
    label: 'Bedrooms',
    read: (property) => property.bedrooms,
  },
  {
    field: 'bathrooms',
    label: 'Bathrooms',
    read: (property) => property.bathrooms,
  },
  {
    field: 'sizeSqm',
    label: 'Size (m²)',
    read: (property) => property.sizeSqm ?? null,
  },
  {
    field: 'parkingSpaces',
    label: 'Parking spaces',
    read: (property) => property.parkingSpaces,
  },
  {
    field: 'furnishing',
    label: 'Furnishing',
    read: (property) => property.furnishing,
  },
  {
    field: 'district',
    label: 'District',
    read: (property) => property.district,
  },
  {
    field: 'city',
    label: 'City',
    read: (property) => property.city ?? null,
  },
  {
    field: 'area',
    label: 'Neighbourhood',
    read: (property) => property.area ?? null,
  },
  {
    field: 'availabilityStatus',
    label: 'Availability',
    read: (property) => property.availabilityStatus,
  },
  {
    field: 'negotiability',
    label: 'Negotiable',
    read: (property) => property.negotiability,
  },
  {
    field: 'isVerified',
    label: 'Verified',
    read: (property) => property.isVerified,
  },
  {
    field: 'amenities',
    label: 'Amenities',
    read: (property) => property.amenities.length,
  },
];

/**
 * Build the comparison table for a set of listings.
 *
 * A row is "the same" when every listing that offers the field agrees on it.
 * A listing that does not offer the field at all is skipped rather than
 * counted as a disagreement.
 */
export function compareProperties(properties: readonly Property[]): PropertyComparisonRow[] {
  if (properties.length === 0) return [];

  return COMPARISON_FIELDS.map(({ field, label, read }) => {
    const values = properties.map((property) => read(property));

    const offered = values.filter((value) => value !== null);
    const same = offered.length > 0 && offered.every((value) => value === offered[0]);

    return { field, label, values, same };
  });
}
