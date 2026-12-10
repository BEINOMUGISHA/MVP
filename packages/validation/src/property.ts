/**
 * Property listing, search and management schemas.
 */
import { z } from 'zod';

import {
  AMENITIES,
  AVAILABILITY_STATUSES,
  CURRENCIES,
  DISTRICTS,
  FURNISHING_LEVELS,
  LISTING_STATUSES,
  NEGOTIABILITY_OPTIONS,
  PAYMENT_PERIODS,
  PROPERTY_TYPES,
  PROPERTY_SORT_OPTIONS,
  TRANSACTION_TYPES,
} from '@webinfo-net/shared';

import { idSchema, positiveUgxAmountSchema, shortTextSchema, ugxAmountSchema } from './common.js';

/** Amenities are stored as a plain string array so the schema stays portable. */
const amenitySchema = z.enum(AMENITIES);

/**
 * The agency's own reference for the property.
 *
 * Optional on the way in — the backend issues one when the agency leaves it
 * blank — but when it is supplied it has to look like a reference the platform
 * issued.
 */
const propertyReferenceSchema = z
  .string()
  .trim()
  .regex(/^WIN-[A-Z]{3}-\d{5}$/, 'Enter a reference in the form WIN-KLA-00421')
  .optional();

/** The landlord behind the listing. */
const landlordSchema = z.object({
  name: shortTextSchema,
  phone: z.string().trim().min(1, 'Landlord phone number is required').max(30),
  email: z.email('Enter a valid email address').optional(),
});

/**
 * The fields of a listing, without any defaults.
 *
 * The creation defaults are applied separately, because an update schema has
 * to leave a field alone when the client did not send it. Zod's `.partial()`
 * does not remove a field's default — it still fills the field in — so the two
 * shapes are built from the same base but applied differently.
 */
const propertyFieldSchemas = {
  agencyId: idSchema,
  title: shortTextSchema,
  reference: propertyReferenceSchema,
  description: z
    .string()
    .trim()
    .min(20, 'Describe the property in at least 20 characters')
    .max(5000),
  propertyType: z.enum(PROPERTY_TYPES),
  transactionType: z.enum(TRANSACTION_TYPES),
  price: ugxAmountSchema.optional(),
  rentAmount: positiveUgxAmountSchema.optional(),
  /**
   * What the agency charges for one viewing of this listing, in shillings.
   *
   * Zero means the viewing is free: the customer asks and the agency confirms
   * it, as it always has. A fee makes it a paid viewing: the customer pays
   * while they are arranging it, and the address unlocks the moment the money
   * settles.
   */
  viewingFee: ugxAmountSchema.optional(),
  currency: z.enum(CURRENCIES),
  paymentPeriod: z.enum(PAYMENT_PERIODS).optional(),
  negotiability: z.enum(NEGOTIABILITY_OPTIONS),
  bedrooms: z.number().int().min(0).max(20),
  bathrooms: z.number().int().min(0).max(20),
  sizeSqm: z.number().positive('Size must be greater than zero').max(1_000_000).optional(),
  plotSizeSqm: z.number().positive().max(10_000_000).optional(),
  parkingSpaces: z.number().int().min(0).max(500),
  furnishing: z.enum(FURNISHING_LEVELS),
  district: z.enum(DISTRICTS),
  city: z.string().trim().max(120).optional(),
  area: z.string().trim().max(120).optional(),
  address: z.string().trim().max(300).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  availabilityStatus: z.enum(AVAILABILITY_STATUSES),
  availableFrom: z.number().int().nonnegative().optional(),
  landlord: landlordSchema.optional(),
  amenities: z.array(amenitySchema),
  imageUrls: z.array(z.string().min(1)).max(20, 'A listing can hold at most 20 images'),
  videoUrls: z.array(z.string().min(1)).max(5, 'A listing can hold at most 5 videos'),
};

/**
 * The unrefined creation schema.
 *
 * A new listing starts with sensible values for the fields the agency did
 * not think about.
 */
const createPropertyObjectSchema = z.object({
  ...propertyFieldSchemas,
  currency: propertyFieldSchemas.currency.default('UGX'),
  negotiability: propertyFieldSchemas.negotiability.default('negotiable'),
  bedrooms: propertyFieldSchemas.bedrooms.default(0),
  bathrooms: propertyFieldSchemas.bathrooms.default(0),
  parkingSpaces: propertyFieldSchemas.parkingSpaces.default(0),
  furnishing: propertyFieldSchemas.furnishing.default('unfurnished'),
  availabilityStatus: propertyFieldSchemas.availabilityStatus.default('available-now'),
  amenities: propertyFieldSchemas.amenities.default([]),
  imageUrls: propertyFieldSchemas.imageUrls.default([]),
  videoUrls: propertyFieldSchemas.videoUrls.default([]),
});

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
  })
  .refine(
    (value) => value.availabilityStatus !== 'available-from' || value.availableFrom !== undefined,
    {
      message: 'Choose the date the property becomes available',
      path: ['availableFrom'],
    },
  )
  .refine((value) => (value.latitude === undefined) === (value.longitude === undefined), {
    message: 'Provide both coordinates together, or leave both empty',
    path: ['latitude'],
  });

export type CreatePropertyInput = z.infer<typeof createPropertySchema>;

/**
 * Update an existing listing.
 *
 * Every field is optional and none of them carries a default, so a field the
 * client did not send keeps the value it already had.
 */
export const updatePropertySchema = z
  .object(propertyFieldSchemas)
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

/**
 * A geographic viewport, used by the map search.
 *
 * The bounds are checked here so a hand-edited URL cannot ask the backend for
 * the whole world.
 */
const mapBoundsSchema = z
  .object({
    north: z.number().min(-90).max(90),
    south: z.number().min(-90).max(90),
    east: z.number().min(-180).max(180),
    west: z.number().min(-180).max(180),
  })
  .refine((value) => value.north >= value.south, {
    message: 'The top of the map must be north of the bottom',
    path: ['north'],
  })
  .refine((value) => value.east >= value.west, {
    message: 'The right of the map must be east of the left',
    path: ['east'],
  });

export type MapBoundsInput = z.infer<typeof mapBoundsSchema>;

/** Filters accepted by the property search query. */
export const searchPropertiesSchema = z.object({
  district: z.enum(DISTRICTS).optional(),
  city: z.string().trim().max(120).optional(),
  area: z.string().trim().max(120).optional(),
  propertyType: z.enum(PROPERTY_TYPES).optional(),
  /** Several property types at once. */
  propertyTypes: z.array(z.enum(PROPERTY_TYPES)).max(PROPERTY_TYPES.length).optional(),
  transactionType: z.enum(TRANSACTION_TYPES).optional(),
  minPrice: ugxAmountSchema.optional(),
  maxPrice: ugxAmountSchema.optional(),
  minRent: ugxAmountSchema.optional(),
  maxRent: ugxAmountSchema.optional(),
  /**
   * A budget the customer expressed in their own words.
   *
   * The natural-language assistant produces this. It is kept apart from the
   * price bounds because a budget carries the period it was quoted in.
   */
  budget: z
    .object({
      amount: ugxAmountSchema,
      currency: z.enum(CURRENCIES).default('UGX'),
      period: z.enum(PAYMENT_PERIODS).optional(),
      bound: z.enum(['max', 'min', 'exact']),
      floor: ugxAmountSchema.optional(),
    })
    .optional(),
  /** The payment period the customer asked for, e.g. a monthly lease. */
  paymentPeriod: z.enum(PAYMENT_PERIODS).optional(),
  bedrooms: z.number().int().min(0).max(20).optional(),
  bathrooms: z.number().int().min(0).max(20).optional(),
  amenities: z.array(amenitySchema).optional(),
  /** Minimum furnishing level. */
  furnishing: z.enum(FURNISHING_LEVELS).optional(),
  /** Only listings whose documents have been verified. */
  verifiedOnly: z.boolean().optional(),
  /** Only listings a visitor could move into now. */
  availableNow: z.boolean().optional(),
  /** Only listings available from this date onwards. */
  availableFrom: z.number().int().nonnegative().optional(),
  agencyId: idSchema.optional(),
  agentId: idSchema.optional(),
  isFeatured: z.boolean().optional(),
  search: z.string().trim().max(120).optional(),
  bounds: mapBoundsSchema.optional(),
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

/* -------------------------------------------------------------------------- */
/* What an agent asks a listing to do                                          */
/* -------------------------------------------------------------------------- */

/**
 * The body the website posts when an agent changes what a listing is doing.
 *
 * The action decides which fields matter, so the body is a union rather than a
 * flat object: a request that asks to publish a listing and gives no state is
 * refused here, with a message written for the person who pressed the button,
 * rather than reaching the backend and failing there.
 *
 * The action defaults to `status`, which is what a body that names no action
 * has always meant on this site.
 */
export const propertyActionRequestSchema = z.preprocess(
  (value) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return value;

    const body = value as { action?: unknown };

    return { ...body, action: body.action ?? 'status' };
  },
  z.discriminatedUnion(
    'action',
    [
      z.object({
        action: z.literal('status'),
        status: z.enum(LISTING_STATUSES),
      }),
      z.object({ action: z.literal('archive') }),
      z.object({ action: z.literal('restore') }),
      z.object({
        action: z.literal('verify'),
        status: z.enum(['verified', 'unverified']).optional(),
      }),
    ],
    { error: 'That action is not supported.' },
  ),
);

export type PropertyActionRequest = z.infer<typeof propertyActionRequestSchema>;
