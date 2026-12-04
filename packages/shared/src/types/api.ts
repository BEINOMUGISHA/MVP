/**
 * Transport-level contracts shared by the Convex backend and the clients.
 */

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
