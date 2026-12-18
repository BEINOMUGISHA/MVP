import {
  AMENITIES,
  AMENITY_LABELS,
  FURNISHING_LEVELS,
  FURNISHING_LABELS,
  PROPERTY_TYPES,
  PROPERTY_TYPE_LABELS,
} from '../constants/property.js';
import { DISTRICTS } from '../constants/uganda.js';

/**
 * The vocabulary of the public search.
 *
 * The homepage search bar, the listings filter panel and the phone's filter
 * sheet share these lists, so a visitor who filters on one surface can
 * reproduce the same search on another. The values are the query-string keys
 * used in the URL.
 */

/** A single choice in a search control. */
export interface SearchOption {
  value: string;
  label: string;
  /** Extra context shown under the label, e.g. how many listings there are. */
  hint?: string;
}

/** Popular locations are pinned first, followed by every remaining district. */
const POPULAR_LOCATION_OPTIONS: SearchOption[] = [
  { value: '', label: 'Anywhere in Uganda' },
  { value: 'Kampala', label: 'Kampala', hint: 'Ntinda, Kololo, Kisementi' },
  { value: 'Wakiso', label: 'Wakiso', hint: 'Kisubi, Kireka, Nansana' },
  { value: 'Mukono', label: 'Mukono' },
  { value: 'Jinja', label: 'Jinja' },
  { value: 'Masaka', label: 'Masaka' },
  { value: 'Hoima', label: 'Hoima' },
  { value: 'Luwero', label: 'Luwero' },
  { value: 'Nakaseke', label: 'Nakaseke' },
  { value: 'Mpigi', label: 'Mpigi' },
  { value: 'Entebbe', label: 'Entebbe' },
];

/** Locations offered in the homepage search, including every district. */
export const LOCATION_OPTIONS: SearchOption[] = [
  ...POPULAR_LOCATION_OPTIONS,
  ...DISTRICTS.filter(
    (district) => !POPULAR_LOCATION_OPTIONS.some((option) => option.value === district),
  ).map((district) => ({ value: district, label: district })),
];

/** Every district, for the listings filter panel. */
export const ALL_DISTRICT_OPTIONS: SearchOption[] = [
  { value: '', label: 'All districts' },
  ...DISTRICTS.map((district) => ({
    value: district,
    label: district,
  })),
];

/** Property types offered in the search. */
export const PROPERTY_TYPE_OPTIONS: SearchOption[] = [
  { value: '', label: 'Any type' },
  ...PROPERTY_TYPES.map((type) => ({ value: type, label: PROPERTY_TYPE_LABELS[type] })),
];

/**
 * The amenities offered in the filter panel.
 *
 * Every one chosen has to be present, so the results narrow as more are
 * picked rather than widening.
 */
export const AMENITY_OPTIONS: SearchOption[] = AMENITIES.map((amenity) => ({
  value: amenity,
  label: AMENITY_LABELS[amenity],
}));

/**
 * The furnishing levels, as filter choices.
 *
 * "Furnished or better" is what the filter means, so the list is ordered
 * from the least to the most furnished.
 */
export const FURNISHING_OPTIONS: SearchOption[] = [
  { value: '', label: 'Any furnishing' },
  ...FURNISHING_LEVELS.map((level) => ({ value: level, label: FURNISHING_LABELS[level] })),
];

/**
 * Bathroom filters.
 *
 * The names carry "filter" because the shared constants already hold the
 * plain counts, and a search control needs a label as well as a value.
 */
export const BATHROOM_FILTER_OPTIONS: SearchOption[] = [
  { value: '', label: 'Any baths' },
  { value: '1', label: '1+ baths' },
  { value: '2', label: '2+ baths' },
  { value: '3', label: '3+ baths' },
  { value: '4', label: '4+ baths' },
];

/** The property types that appear on the homepage category tiles. */
export const CATEGORY_TYPE_OPTIONS: SearchOption[] = [
  { value: 'house', label: 'House' },
  { value: 'bungalow', label: 'Bungalow' },
  { value: 'townhouse', label: 'Townhouse' },
  { value: 'apartment', label: 'Apartment' },
  { value: 'flat', label: 'Flat' },
  { value: 'serviced-apartment', label: 'Serviced Apartment' },
  { value: 'commercial-shop', label: 'Commercial Shop' },
  { value: 'office-space', label: 'Office Space' },
  { value: 'warehouse', label: 'Warehouse' },
  { value: 'industrial-space', label: 'Industrial Space' },
  { value: 'land', label: 'Land' },
  { value: 'plot', label: 'Plot' },
  { value: 'farmland', label: 'Farmland' },
];

/** How a visitor says whether they want to rent or to buy. */
export const TRANSACTION_OPTIONS: SearchOption[] = [
  { value: '', label: 'Buy or rent' },
  { value: 'rent', label: 'Rent' },
  { value: 'sale', label: 'Buy' },
];

/** A price band. The values are shillings. */
export interface BudgetBand extends SearchOption {
  min?: number;
  max?: number;
}

/** Budget bands for rental listings, in shillings per month. */
export const RENT_BANDS: BudgetBand[] = [
  { value: '', label: 'Any monthly rent' },
  { value: '0-500000', label: 'Under UGX 500,000', min: 0, max: 500_000 },
  { value: '500000-1000000', label: 'UGX 500,000 – 1,000,000', min: 500_000, max: 1_000_000 },
  { value: '1000000-2000000', label: 'UGX 1,000,000 – 2,000,000', min: 1_000_000, max: 2_000_000 },
  { value: '2000000-5000000', label: 'UGX 2,000,000 – 5,000,000', min: 2_000_000, max: 5_000_000 },
  { value: '5000000-', label: 'Above UGX 5,000,000', min: 5_000_000 },
];

/** Budget bands for sale listings, in shillings. */
export const SALE_BANDS: BudgetBand[] = [
  { value: '', label: 'Any price' },
  { value: '0-50000000', label: 'Under UGX 50,000,000', min: 0, max: 50_000_000 },
  {
    value: '50000000-150000000',
    label: 'UGX 50,000,000 – 150,000,000',
    min: 50_000_000,
    max: 150_000_000,
  },
  {
    value: '150000000-500000000',
    label: 'UGX 150,000,000 – 500,000,000',
    min: 150_000_000,
    max: 500_000_000,
  },
  {
    value: '500000000-1000000000',
    label: 'UGX 500,000,000 – 1,000,000,000',
    min: 500_000_000,
    max: 1_000_000_000,
  },
  { value: '1000000000-', label: 'Above UGX 1,000,000,000', min: 1_000_000_000 },
];

/** How results are ordered. */
export const SORT_OPTIONS: SearchOption[] = [
  { value: 'newest', label: 'Newest first' },
  { value: 'price-asc', label: 'Price: low to high' },
  { value: 'price-desc', label: 'Price: high to low' },
  { value: 'popular', label: 'Most viewed' },
  { value: 'featured', label: 'Featured' },
  { value: 'largest', label: 'Largest first' },
  { value: 'most-bedrooms', label: 'Most bedrooms' },
];

/** Bedroom filters. */
export const BEDROOM_FILTER_OPTIONS: SearchOption[] = [
  { value: '', label: 'Any beds' },
  { value: '1', label: '1+ beds' },
  { value: '2', label: '2+ beds' },
  { value: '3', label: '3+ beds' },
  { value: '4', label: '4+ beds' },
  { value: '5', label: '5+ beds' },
];

/**
 * Read a budget band key such as `1000000-2000000` into its bounds.
 */
export function parseBudgetBand(
  value: string,
  bands: BudgetBand[],
): { min?: number; max?: number } {
  const band = bands.find((item) => item.value === value);
  if (!band) return {};
  return { min: band.min, max: band.max };
}
