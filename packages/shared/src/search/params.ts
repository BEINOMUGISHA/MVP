import type {
  Amenity,
  FurnishingLevel,
  PropertyType,
  TransactionType,
} from '../constants/property.js';
import type { District } from '../constants/uganda.js';
import type { ListingFilters } from '../catalogue.js';
import { formatCurrency } from '../utils/currency.js';

import {
  ALL_DISTRICT_OPTIONS,
  PROPERTY_TYPE_OPTIONS,
  RENT_BANDS,
  SALE_BANDS,
  parseBudgetBand,
} from './options.js';

/**
 * Reads the listing filters out of a query string.
 *
 * The same parser is used by the listings page, by the "load more" API route
 * and by the phone, so a second page of results is filtered exactly like the
 * first — and a search typed on one platform reads the same on the other.
 */

/**
 * The part of a query string this parser needs.
 *
 * `URLSearchParams` satisfies it, and so does the plain object the phone's
 * router hands back, which is why the phone can read the same filters without
 * building a query string first.
 */
export interface QueryParams {
  get(name: string): string | null;
  getAll(name: string): string[];
}

/** Read a single value out of the query string. */
function read(params: QueryParams, key: string): string | undefined {
  const value = params.get(key);
  return value && value.length > 0 ? value : undefined;
}

/** Read a whole number out of the query string. */
function readNumber(params: QueryParams, key: string): number | undefined {
  const value = read(params, key);
  if (!value) return undefined;

  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/**
 * Build the filter object for a query string.
 *
 * Unknown values are dropped rather than passed through, so a hand-edited
 * URL cannot put the search into a state the interface cannot render.
 */
export function parseListingFilters(params: QueryParams): ListingFilters {
  const district = read(params, 'district');
  const propertyType = read(params, 'propertyType');
  const transactionType = read(params, 'transactionType');
  const sort = read(params, 'sort');
  const search = read(params, 'search');

  const validDistricts = new Set(ALL_DISTRICT_OPTIONS.map((option) => option.value));
  const validTypes = new Set(PROPERTY_TYPE_OPTIONS.map((option) => option.value));

  const filters: ListingFilters = {};

  if (district && validDistricts.has(district)) {
    filters.district = district as District;
  }

  if (propertyType && validTypes.has(propertyType)) {
    filters.propertyType = propertyType as PropertyType;
  }

  if (transactionType === 'sale' || transactionType === 'rent') {
    filters.transactionType = transactionType as TransactionType;
  }

  if (
    sort === 'newest' ||
    sort === 'price-asc' ||
    sort === 'price-desc' ||
    sort === 'popular' ||
    sort === 'featured' ||
    sort === 'largest' ||
    sort === 'most-bedrooms'
  ) {
    filters.sort = sort;
  }

  if (search) {
    filters.search = search.slice(0, 120);
  }

  const area = read(params, 'area');
  if (area) filters.area = area.slice(0, 120);

  const bedrooms = readNumber(params, 'bedrooms');
  if (bedrooms !== undefined && bedrooms >= 0 && bedrooms <= 20) {
    filters.bedrooms = bedrooms;
  }

  const minPrice = readNumber(params, 'minPrice');
  if (minPrice !== undefined && minPrice >= 0) filters.minPrice = minPrice;

  const maxPrice = readNumber(params, 'maxPrice');
  if (maxPrice !== undefined && maxPrice >= 0) filters.maxPrice = maxPrice;

  /**
   * A budget band, as the search form sends it when the browser submits the
   * form on its own.
   *
   * The form's JavaScript path puts the bounds in the address as
   * `minPrice` and `maxPrice`. The path that does not need JavaScript cannot
   * work that out — a `<select>` carries one value — so it sends the band
   * itself, and this reads the band back into the same bounds. A search is
   * the same search whichever way it was made.
   */
  const budget = read(params, 'budget');
  if (budget && filters.minPrice === undefined && filters.maxPrice === undefined) {
    const bands = filters.transactionType === 'sale' ? SALE_BANDS : RENT_BANDS;
    const bounds = parseBudgetBand(budget, bands);

    if (bounds.min !== undefined) filters.minPrice = bounds.min;
    if (bounds.max !== undefined) filters.maxPrice = bounds.max;
  }

  const amenities = params
    .getAll('amenity')
    .filter((value): value is Amenity => /^[a-z-]+$/.test(value));
  if (amenities.length > 0) filters.amenities = amenities;

  // Several property types at once, from the multi-select filter.
  const propertyTypes = params
    .getAll('type')
    .filter((value): value is PropertyType => validTypes.has(value as PropertyType));
  if (propertyTypes.length > 0) filters.propertyTypes = propertyTypes;

  const bathrooms = readNumber(params, 'bathrooms');
  if (bathrooms !== undefined && bathrooms >= 0 && bathrooms <= 20) {
    filters.bathrooms = bathrooms;
  }

  const city = read(params, 'city');
  if (city) filters.city = city.slice(0, 120);

  const furnishing = read(params, 'furnishing');
  if (
    furnishing === 'unfurnished' ||
    furnishing === 'semi-furnished' ||
    furnishing === 'furnished'
  ) {
    filters.furnishing = furnishing as FurnishingLevel;
  }

  // Only listings whose documents have been verified.
  if (read(params, 'verified') === 'true') filters.verifiedOnly = true;

  // Only listings a visitor could move into now.
  if (read(params, 'available') === 'now') filters.availableNow = true;

  const minRent = readNumber(params, 'minRent');
  if (minRent !== undefined && minRent >= 0) filters.minRent = minRent;

  const maxRent = readNumber(params, 'maxRent');
  if (maxRent !== undefined && maxRent >= 0) filters.maxRent = maxRent;

  // An agency's own portfolio, linked from its profile page.
  const agency = read(params, 'agency');
  if (agency) filters.agencyId = agency.slice(0, 64);

  // A map viewport, written by the map page as the visitor pans.
  const north = readNumber(params, 'north');
  const south = readNumber(params, 'south');
  const east = readNumber(params, 'east');
  const west = readNumber(params, 'west');

  if (north !== undefined && south !== undefined && east !== undefined && west !== undefined) {
    filters.bounds = { north, south, east, west };
  }

  return filters;
}

/**
 * Plural forms of the property-type labels.
 *
 * "12 apartment for rent" is wrong, so the count and the noun have to agree.
 * Mass nouns — land, farmland — have no separate plural.
 */
const PROPERTY_TYPE_PLURALS: Record<string, string> = {
  apartment: 'apartments',
  flat: 'flats',
  house: 'houses',
  bungalow: 'bungalows',
  townhouse: 'townhouses',
  'serviced-apartment': 'serviced apartments',
  'commercial-shop': 'commercial shops',
  'office-space': 'office spaces',
  warehouse: 'warehouses',
  'industrial-space': 'industrial spaces',
  land: 'land',
  plot: 'plots',
  farmland: 'farmland',
};

/** The plural noun for a property type, e.g. "apartment" → "apartments". */
function propertyTypePlural(type: string): string {
  return PROPERTY_TYPE_PLURALS[type] ?? type.replace(/-/g, ' ');
}

/**
 * The price band in force, as a phrase that fits a sentence.
 *
 * A rental is quoted per month and a sale is a one-off price, so the wording
 * changes with the transaction type. A band with only one bound is written as
 * "above" or "under" rather than as a range with a missing end.
 */
function describePriceBand(filters: ListingFilters): string {
  const { minPrice, maxPrice, transactionType } = filters;

  if (minPrice === undefined && maxPrice === undefined) return '';

  const money = (amount: number) => formatCurrency(amount);

  if (minPrice !== undefined && maxPrice !== undefined) {
    const range = `between ${money(minPrice)} and ${money(maxPrice)}`;
    return transactionType === 'sale' ? range : `${range} a month`;
  }

  if (minPrice !== undefined) {
    return transactionType === 'sale'
      ? `priced above ${money(minPrice)}`
      : `with monthly rent above ${money(minPrice)}`;
  }

  return transactionType === 'sale'
    ? `priced below ${money(maxPrice ?? 0)}`
    : `with monthly rent below ${money(maxPrice ?? 0)}`;
}

/**
 * A readable phrase describing the filters in force.
 *
 * The result is meant to read as the tail of a sentence — "12 apartments for
 * rent in Kampala" — so it returns an empty string when no filter is applied
 * and the caller supplies its own fallback.
 */
export function describeFilters(filters: ListingFilters, agencyName?: string): string {
  if (filters.agencyId && agencyName) {
    return `published by ${agencyName}`;
  }

  const type = filters.propertyType ? propertyTypePlural(filters.propertyType) : '';
  const deal =
    filters.transactionType === 'sale'
      ? 'for sale'
      : filters.transactionType === 'rent'
        ? 'for rent'
        : '';
  const where = filters.area
    ? `around ${filters.area}`
    : filters.city
      ? `in ${filters.city}`
      : filters.district
        ? `in ${filters.district}`
        : '';
  const size = filters.bedrooms
    ? `${filters.bedrooms}+ bedroom${filters.bedrooms === 1 ? '' : 's'}`
    : '';
  const price = describePriceBand(filters);

  const phrase = [type, deal, where].filter(Boolean).join(' ');
  const extra = [size, price].filter(Boolean).join(', ');

  if (!extra) return phrase;
  return phrase ? `${phrase}, ${extra}` : extra;
}

/**
 * The complete sentence shown under the listings heading.
 *
 * The count, the noun and the filters have to agree, so the number and the
 * property type are chosen together: one result is "1 apartment", several are
 * "12 apartments", and an empty result set gets its own sentence rather than
 * a lonely "0 properties".
 */
export function describeResultSummary(
  filters: ListingFilters,
  total: number,
  agencyName?: string,
): string {
  if (total === 0) {
    return 'No properties match these filters. Every listing is published by a named agency and can be viewed without an account.';
  }

  const type = filters.propertyType ? propertyTypePlural(filters.propertyType) : '';
  const noun = type || (total === 1 ? 'property' : 'properties');

  const filterPhrase = describeFilters(filters, agencyName);
  const head = `${total} ${noun}`;

  if (!filterPhrase) {
    return `${head} across Uganda. Every listing is published by a named agency and can be viewed without an account.`;
  }

  return `${head} ${filterPhrase}. Every listing is published by a named agency and can be viewed without an account.`;
}
