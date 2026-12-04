/**
 * Property, listing and amenity vocabulary shared by every application.
 */

export const PROPERTY_TYPES = [
  'apartment',
  'flat',
  'house',
  'bungalow',
  'townhouse',
  'serviced-apartment',
  'hostel',
  'guest-house',
  'hotel',
  'commercial-shop',
  'office-space',
  'warehouse',
  'industrial-space',
  'land',
  'plot',
  'farmland',
] as const;

export type PropertyType = (typeof PROPERTY_TYPES)[number];

export const PROPERTY_TYPE_LABELS: Record<PropertyType, string> = {
  apartment: 'Apartment',
  flat: 'Flat',
  house: 'House',
  bungalow: 'Bungalow',
  townhouse: 'Townhouse',
  'serviced-apartment': 'Serviced Apartment',
  hostel: 'Hostel',
  'guest-house': 'Guest House',
  hotel: 'Hotel',
  'commercial-shop': 'Commercial Shop',
  'office-space': 'Office Space',
  warehouse: 'Warehouse',
  'industrial-space': 'Industrial Space',
  land: 'Land',
  plot: 'Plot',
  farmland: 'Farmland',
};

/**
 * The broad categories the marketplace groups listings under.
 *
 * The category a listing belongs to is derived from its type, so an agency
 * never has to pick a category by hand and the two can never disagree.
 */
export const PROPERTY_CATEGORIES = [
  'residential',
  'commercial',
  'hospitality',
  'industrial',
  'land',
] as const;

export type PropertyCategory = (typeof PROPERTY_CATEGORIES)[number];

export const PROPERTY_CATEGORY_LABELS: Record<PropertyCategory, string> = {
  residential: 'Residential',
  commercial: 'Commercial',
  hospitality: 'Hospitality',
  industrial: 'Industrial',
  land: 'Land',
};

/** The category each property type belongs to. */
export const PROPERTY_TYPE_CATEGORY: Record<PropertyType, PropertyCategory> = {
  apartment: 'residential',
  flat: 'residential',
  house: 'residential',
  bungalow: 'residential',
  townhouse: 'residential',
  'serviced-apartment': 'residential',
  hostel: 'hospitality',
  'guest-house': 'hospitality',
  hotel: 'hospitality',
  'commercial-shop': 'commercial',
  'office-space': 'commercial',
  warehouse: 'industrial',
  'industrial-space': 'industrial',
  land: 'land',
  plot: 'land',
  farmland: 'land',
};

/** The broad category a property type belongs to. */
export function propertyCategoryOf(type: PropertyType): PropertyCategory {
  return PROPERTY_TYPE_CATEGORY[type];
}

export const TRANSACTION_TYPES = ['sale', 'rent', 'sale-or-rent', 'lease'] as const;

export type TransactionType = (typeof TRANSACTION_TYPES)[number];

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  sale: 'For Sale',
  rent: 'For Rent',
  'sale-or-rent': 'For Sale or Rent',
  lease: 'For Lease',
};

/** Lifecycle of a property advertisement. */
export const LISTING_STATUSES = [
  'draft',
  'pending-review',
  'published',
  'rejected',
  'expired',
  'rented',
  'sold',
] as const;

export type ListingStatus = (typeof LISTING_STATUSES)[number];

export const AMENITIES = [
  'water',
  'electricity',
  'fenced',
  'parking',
  'borehole',
  'standby-generator',
  'security-guard',
  'pets-allowed',
  'balcony',
  'gym',
  'elevator',
  'air-conditioning',
  'solar',
  'water-heater',
  'internet',
  'garden',
  'servants-quarters',
  'tiles',
  'parking-space',
  'cable-tv',
] as const;

export type Amenity = (typeof AMENITIES)[number];

export const AMENITY_LABELS: Record<Amenity, string> = {
  water: 'Water',
  electricity: 'Electricity',
  fenced: 'Fenced compound',
  parking: 'Parking',
  borehole: 'Borehole',
  'standby-generator': 'Standby generator',
  'security-guard': 'Security guard',
  'pets-allowed': 'Pets allowed',
  balcony: 'Balcony',
  gym: 'Gym',
  elevator: 'Elevator',
  'air-conditioning': 'Air conditioning',
  solar: 'Solar power',
  'water-heater': 'Water heater',
  internet: 'Internet (fibre)',
  garden: 'Garden',
  'servants-quarters': "Servant's quarters",
  tiles: 'Tiled',
  'parking-space': 'Parking space',
  'cable-tv': 'Cable TV',
};

/** Bedrooms / bathrooms are stored as whole numbers. */
export const BEDROOM_OPTIONS = [0, 1, 2, 3, 4, 5, 6] as const;
export const BATHROOM_OPTIONS = [0, 1, 2, 3, 4, 5] as const;

/** How often rent is collected. */
export const PAYMENT_PERIODS = ['monthly', 'quarterly', 'semi-annual', 'annual'] as const;

export type PaymentPeriod = (typeof PAYMENT_PERIODS)[number];

/** Number of months covered by one payment period. */
export const PAYMENT_PERIOD_MONTHS: Record<PaymentPeriod, number> = {
  monthly: 1,
  quarterly: 3,
  'semi-annual': 6,
  annual: 12,
};

/* -------------------------------------------------------------------------- */
/* Currency                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Currencies a listing may be quoted in.
 *
 * Shillings are the platform's default because the market is Ugandan, but a
 * listing may be priced in another currency — a landlord who built for the
 * expatriate market, or an owner selling to a buyer who remits abroad.
 */
export const CURRENCIES = ['UGX', 'USD', 'EUR', 'GBP', 'KES', 'TZS'] as const;

export type Currency = (typeof CURRENCIES)[number];

export const CURRENCY_LABELS: Record<Currency, string> = {
  UGX: 'Ugandan Shilling',
  USD: 'US Dollar',
  EUR: 'Euro',
  GBP: 'British Pound',
  KES: 'Kenyan Shilling',
  TZS: 'Tanzanian Shilling',
};

/** The symbol shown next to an amount. */
export const CURRENCY_SYMBOLS: Record<Currency, string> = {
  UGX: 'UGX',
  USD: '$',
  EUR: '€',
  GBP: '£',
  KES: 'KSh',
  TZS: 'TSh',
};

/** The currency the platform quotes in when a listing does not say. */
export const DEFAULT_CURRENCY: Currency = 'UGX';

/* -------------------------------------------------------------------------- */
/* Furnishing                                                                  */
/* -------------------------------------------------------------------------- */

/** How furnished a property is. */
export const FURNISHING_LEVELS = ['unfurnished', 'semi-furnished', 'furnished'] as const;

export type FurnishingLevel = (typeof FURNISHING_LEVELS)[number];

export const FURNISHING_LABELS: Record<FurnishingLevel, string> = {
  unfurnished: 'Unfurnished',
  'semi-furnished': 'Semi-furnished',
  furnished: 'Fully furnished',
};

/**
 * Furnishing levels ordered from least to most furnished.
 *
 * A "furnished or better" filter needs an order to compare against, so the
 * ordering lives in the vocabulary rather than being re-derived by each caller.
 */
export const FURNISHING_RANK: Record<FurnishingLevel, number> = {
  unfurnished: 0,
  'semi-furnished': 1,
  furnished: 2,
};

/* -------------------------------------------------------------------------- */
/* Parking                                                                     */
/* -------------------------------------------------------------------------- */

/** The number of parking spaces a property can offer, as filter options. */
export const PARKING_OPTIONS = [0, 1, 2, 3, 4, 5, 6, 8, 10] as const;

/** Parking space counts above this are recorded but not offered as filters. */
export const PARKING_FILTER_MAX = 10;

/* -------------------------------------------------------------------------- */
/* Availability                                                                */
/* -------------------------------------------------------------------------- */

/** When a property can be occupied. */
export const AVAILABILITY_STATUSES = [
  'available-now',
  'available-from',
  'occupied',
  'let-agreed',
] as const;

export type AvailabilityStatus = (typeof AVAILABILITY_STATUSES)[number];

export const AVAILABILITY_LABELS: Record<AvailabilityStatus, string> = {
  'available-now': 'Available now',
  'available-from': 'Available from a date',
  occupied: 'Currently occupied',
  'let-agreed': 'Let agreed',
};

/**
 * Availability statuses that mean a visitor can move in.
 *
 * An occupied property is still browseable — it may be a development or an
 * investment — but it is not one someone can book a viewing for tonight.
 */
export const IMMEDIATELY_AVAILABLE_STATUSES: readonly AvailabilityStatus[] = ['available-now'];

/* -------------------------------------------------------------------------- */
/* Negotiability                                                               */
/* -------------------------------------------------------------------------- */

/** Whether the asking price can be negotiated. */
export const NEGOTIABILITY_OPTIONS = ['negotiable', 'fixed'] as const;

export type Negotiability = (typeof NEGOTIABILITY_OPTIONS)[number];

export const NEGOTIABILITY_LABELS: Record<Negotiability, string> = {
  negotiable: 'Price negotiable',
  fixed: 'Price fixed',
};

/* -------------------------------------------------------------------------- */
/* Verification                                                                */
/* -------------------------------------------------------------------------- */

/**
 * How far a listing has been through the verification process.
 *
 * A listing is created `unverified` and only becomes `verified` once an
 * agency member with the right permission has checked the documents behind it.
 */
export const VERIFICATION_STATUSES = ['unverified', 'pending', 'verified', 'rejected'] as const;

export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const VERIFICATION_LABELS: Record<VerificationStatus, string> = {
  unverified: 'Not verified',
  pending: 'Verification pending',
  verified: 'Verified',
  rejected: 'Verification rejected',
};
