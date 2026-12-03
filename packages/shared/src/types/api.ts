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
  area?: string;
  propertyType?: string;
  transactionType?: TransactionTypeFilter;
  minPrice?: number;
  maxPrice?: number;
  /** Rent range, applied to the rent side of a listing. */
  minRent?: number;
  maxRent?: number;
  bedrooms?: number;
  bathrooms?: number;
  amenities?: string[];
  agencyId?: string;
  agentId?: string;
  isFeatured?: boolean;
  search?: string;
}

export type TransactionTypeFilter = 'sale' | 'rent' | 'sale-or-rent' | 'lease';

/** Sort options offered on the listing screen. */
export const PROPERTY_SORT_OPTIONS = [
  'newest',
  'price-asc',
  'price-desc',
  'popular',
  'featured',
] as const;

export type PropertySort = (typeof PROPERTY_SORT_OPTIONS)[number];
