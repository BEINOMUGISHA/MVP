/**
 * Inquiry and favourite schemas.
 */
import { z } from 'zod';

import { idSchema, shortTextSchema } from './common.js';

/** Send an inquiry about a property. */
export const createInquirySchema = z.object({
  propertyId: idSchema,
  message: z
    .string()
    .trim()
    .min(10, 'Tell the agent a little more, at least 10 characters')
    .max(2000),
  contactPreference: z.enum(['phone', 'email', 'whatsapp']).default('phone'),
});

export type CreateInquiryInput = z.infer<typeof createInquirySchema>;

/** Toggle a property in the user's favourites. */
export const toggleFavoriteSchema = z.object({
  propertyId: idSchema,
});

export type ToggleFavoriteInput = z.infer<typeof toggleFavoriteSchema>;

/** Submit a review for an agency or agent. */
export const createReviewSchema = z.object({
  agencyId: idSchema,
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1500).optional(),
});

export type CreateReviewInput = z.infer<typeof createReviewSchema>;

/** Short label used across form inputs. */
export const labelSchema = shortTextSchema;
