/**
 * Transport-level contracts shared by the Convex backend and the clients.
 */

import type { Currency, PaymentPeriod } from '../constants/property.js';

/** Envelope returned by every backend call. */
export interface ApiResult<T> {
  data: T | null;
  error: ApiError | null;
}

export interface ApiError {
  code: ApiErrorCode;
  message: string;
  /** Field-level validation issues, keyed by field path. */
  issues?: Record<string, string[]>;
}

export const API_ERROR_CODES = [
  'unauthenticated',
  'forbidden',
  'not-found',
  'validation-failed',
  'conflict',
  'rate-limited',
  'internal',
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

/** Cursor-based pagination request. */
export interface PaginationInput {
  cursor?: string;
  limit?: number;
}

/** Cursor-based pagination response. */
export interface Paginated<T> {
  items: T[];
  continueCursor: string | null;
  hasMore: boolean;
}

/** Filter used by the property search screen. */
export interface PropertyFilters {
  district?: string;
  /** The city or town to narrow the search to. */
  city?: string;
  area?: string;
  propertyType?: string;
  /** Several property types at once, as used by the multi-select filter. */
  propertyTypes?: string[];
  transactionType?: TransactionTypeFilter;
  minPrice?: number;
  maxPrice?: number;
  /** Rent range, applied to the rent side of a listing. */
  minRent?: number;
  maxRent?: number;
  /**
   * A budget expressed the way a customer expressed it.
   *
   * This is what the natural-language assistant produces. It is kept apart
   * from `minPrice` and `maxPrice` because a budget carries the period it was
   * quoted in: "UGX 800,000 per month" and "UGX 9,600,000 per year" are the
   * same budget, and only the period tells you that.
   */
  budget?: PropertyBudget;
  /** The payment period the customer asked for, e.g. a monthly lease. */
  paymentPeriod?: PaymentPeriod;
  bedrooms?: number;
  bathrooms?: number;
  amenities?: string[];
  /** Minimum furnishing level, e.g. "semi-furnished" matches furnished too. */
  furnishing?: FurnishingLevelFilter;
  /** Only listings whose documents have been verified. */
  verifiedOnly?: boolean;
  /** Only listings that can be occupied now. */
  availableNow?: boolean;
  /** Only listings available from a given date or later. */
  availableFrom?: number;
  agencyId?: string;
  agentId?: string;
  isFeatured?: boolean;
  search?: string;
  /** Restrict results to a map viewport. */
  bounds?: MapBounds;
}

/**
 * A budget the customer named in their own words.
 *
 * The amount is stored exactly as the customer said it, together with the
 * currency and — when they gave one — the period the figure was quoted in.
 * Nothing here is converted up front, because a conversion depends on which
 * side of the market the number applies to: a monthly rent and a sale price
 * are not the same thing.
 */
export interface PropertyBudget {
  /** The figure the customer gave. */
  amount: number;
  /** The currency the customer used. */
  currency: Currency;
  /**
   * The period the figure was quoted in.
   *
   * Left out when the customer did not say. A missing period is not the same
   * as a monthly period, and the search treats it as "the amount as listed".
   */
  period?: PaymentPeriod;
  /** Whether the customer named a ceiling, a floor, or an exact figure. */
  bound: 'max' | 'min' | 'exact';
  /**
   * The lower end of a range, when the customer gave one.
   *
   * "Between 100 million and 200 million" is held here as an amount of
   * 200,000,000 with a bound of "max" and this set to 100,000,000.
   */
  floor?: number;
}

export type TransactionTypeFilter = 'sale' | 'rent' | 'sale-or-rent' | 'lease';

export type FurnishingLevelFilter = 'unfurnished' | 'semi-furnished' | 'furnished';

/** A geographic viewport used by the map search. */
export interface MapBounds {
  /** Northernmost latitude. */
  north: number;
  /** Southernmost latitude. */
  south: number;
  /** Easternmost longitude. */
  east: number;
  /** Westernmost longitude. */
  west: number;
}

/** Sort options offered on the listing screen. */
export const PROPERTY_SORT_OPTIONS = [
  'newest',
  'price-asc',
  'price-desc',
  'popular',
  'featured',
  'largest',
  'most-bedrooms',
] as const;

export type PropertySort = (typeof PROPERTY_SORT_OPTIONS)[number];

/**
 * The comparison of two listings, field by field.
 *
 * `null` in a `same` verdict means the two listings do not offer the field at
 * all, which is different from offering it with different values.
 */
export interface PropertyComparisonRow {
  field: string;
  label: string;
  values: Array<string | number | boolean | null>;
  /** Whether the values agree across the compared listings. */
  same: boolean;
}
