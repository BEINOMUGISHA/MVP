/**
 * The vocabulary of the public search.
 *
 * The lists live in the shared package now, because the phone's filter sheet
 * offers the same choices as the website's filter panel — a visitor who
 * filters on one surface can reproduce the same search on another.
 */
export {
  ALL_DISTRICT_OPTIONS,
  AMENITY_OPTIONS,
  BATHROOM_FILTER_OPTIONS,
  BEDROOM_FILTER_OPTIONS,
  CATEGORY_TYPE_OPTIONS,
  FURNISHING_OPTIONS,
  LOCATION_OPTIONS,
  PROPERTY_TYPE_OPTIONS,
  RENT_BANDS,
  SALE_BANDS,
  SORT_OPTIONS,
  TRANSACTION_OPTIONS,
  parseBudgetBand,
} from '@webinfo-net/shared';
export type { BudgetBand, SearchOption } from '@webinfo-net/shared';

import {
  BATHROOM_FILTER_OPTIONS,
  BEDROOM_FILTER_OPTIONS,
} from '@webinfo-net/shared';

/**
 * The bedroom and bathroom choices, under the names this application has
 * always used. The shared package calls them "filter options" because the
 * plain counts live there too.
 */
export const BEDROOM_OPTIONS = BEDROOM_FILTER_OPTIONS;
export const BATHROOM_OPTIONS = BATHROOM_FILTER_OPTIONS;
