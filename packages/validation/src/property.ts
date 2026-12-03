/**
 * Property listing, search and management schemas.
 */
import { z } from 'zod';

import {
  AMENITIES,
  DISTRICTS,
  LISTING_STATUSES,
  PAYMENT_PERIODS,
  PROPERTY_TYPES,
  PROPERTY_SORT_OPTIONS,
  TRANSACTION_TYPES,
} from '@webinfo-net/shared';

import {
  idSchema,
  optionalUrlSchema,
  positiveUgxAmountSchema,
  shortTextSchema,
  ugxAmountSchema,
} from './common.js';

/** Amenities are stored as a plain string array so the schema stays portable. */
const amenitySchema = z.enum(AMENITIES);

/** Create a new property listing. */
const createPropertyFields = {
  agencyId: idSchema,
  title: shortTextSchema,
  description: z
    .string()
    .trim()
    .min(20, 'Describe the property in at least 20 characters')
    .max(5000),
  propertyType: z.enum(PROPERTY_TYPES),
  transactionType: z.enum(TRANSACTION_TYPES),
  price: ugxAmountSchema.optional(),
  rentAmount: positiveUgxAmountSchema.optional(),
  paymentPeriod: z.enum(PAYMENT_PERIODS).optional(),
  bedrooms: z.number().int().min(0).max(20).default(0),
  bathrooms: z.number().int().min(0).max(20).default(0),
  sizeSqm: z.number().positive('Size must be greater than zero').max(1_000_000).optional(),
  plotSizeSqm: z.number().positive().max(10_000_000).optional(),
  district: z.enum(DISTRICTS),
  area: z.string().trim().max(120).optional(),
  address: z.string().trim().max(300).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  amenities: z.array(amenitySchema).default([]),
  imageUrls: z.array(z.string().min(1)).max(20, 'A listing can hold at most 20 images').default([]),
  videoUrl: optionalUrlSchema,
};

/**
 * The unrefined object schema.
 *
 * Kept separate so `updatePropertySchema` can derive from it — calling
 * `.partial()` on a refined schema is not part of the Zod object API.
 */
const createPropertyObjectSchema = z.object(createPropertyFields);

export const createPropertySchema = createPropertyObjectSchema
  .refine((value) => value.transactionType !== 'sale' || value.price !== undefined, {
    message: 'A price is required for properties listed for sale',
    path: ['price'],
  })
  .refine(
    (value) =>
      value.transactionType !== 'rent' && value.transactionType !== 'lease'
        ? true
        : value.rentAmount !== undefined,
    { message: 'A rent amount is required for rental listings', path: ['rentAmount'] },
  )
  .refine((value) => value.transactionType !== 'rent' || value.paymentPeriod !== undefined, {
    message: 'Choose how often rent is collected',
    path: ['paymentPeriod'],
  });

export type CreatePropertyInput = z.infer<typeof createPropertySchema>;

/** Update an existing listing. */
export const updatePropertySchema = createPropertyObjectSchema
  .partial()
  .extend({ propertyId: idSchema })
  .omit({ agencyId: true });

export type UpdatePropertyInput = z.infer<typeof updatePropertySchema>;

/** Change the publication status of a listing. */
export const changeListingStatusSchema = z.object({
  propertyId: idSchema,
  status: z.enum(LISTING_STATUSES),
  rejectionReason: z.string().trim().max(500).optional(),
});

export type ChangeListingStatusInput = z.infer<typeof changeListingStatusSchema>;

/** Filters accepted by the property search query. */
export const searchPropertiesSchema = z.object({
  district: z.enum(DISTRICTS).optional(),
  area: z.string().trim().max(120).optional(),
  propertyType: z.enum(PROPERTY_TYPES).optional(),
  transactionType: z.enum(TRANSACTION_TYPES).optional(),
  minPrice: ugxAmountSchema.optional(),
  maxPrice: ugxAmountSchema.optional(),
  minRent: ugxAmountSchema.optional(),
  maxRent: ugxAmountSchema.optional(),
  bedrooms: z.number().int().min(0).max(20).optional(),
  bathrooms: z.number().int().min(0).max(20).optional(),
  amenities: z.array(amenitySchema).optional(),
  agencyId: idSchema.optional(),
  agentId: idSchema.optional(),
  isFeatured: z.boolean().optional(),
  search: z.string().trim().max(120).optional(),
  sort: z.enum(PROPERTY_SORT_OPTIONS).default('newest'),
  cursor: z.string().optional(),
  limit: z.number().int().min(1).max(60).default(24),
});

export type SearchPropertiesInput = z.infer<typeof searchPropertiesSchema>;

/** Filters for the price range dropdown. */
export const priceRangeSchema = z
  .object({
    min: ugxAmountSchema.optional(),
    max: ugxAmountSchema.optional(),
  })
  .refine((value) => value.min === undefined || value.max === undefined || value.min <= value.max, {
    message: 'Minimum price cannot be greater than maximum price',
    path: ['min'],
  });

export type PriceRange = z.infer<typeof priceRangeSchema>;

/**
 * Beds / baths filter options exposed by the UI.
 *
 * Numeric values are expressed as bounded integers rather than `z.enum`,
 * because Zod's enum only accepts string members.
 */
export const bedroomFilterSchema = z.number().int().min(0).max(6);
export const bathroomFilterSchema = z.number().int().min(0).max(5);
