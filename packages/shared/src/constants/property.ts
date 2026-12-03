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
  'commercial-shop': 'Commercial Shop',
  'office-space': 'Office Space',
  warehouse: 'Warehouse',
  'industrial-space': 'Industrial Space',
  land: 'Land',
  plot: 'Plot',
  farmland: 'Farmland',
};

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
