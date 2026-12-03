/**
 * Reusable field schemas.
 *
 * Every schema in this package is the single definition of a field's contract.
 * The Convex backend uses these for argument validation and the clients use
 * them for form validation, so a rule can never drift between the two.
 */
import { z } from 'zod';

import { normalizeUgandanPhone } from '@webinfo-net/shared';

/** A valid email address. */
export const emailSchema = z.email('Enter a valid email address');

/** A password long enough to be useful and explicit about what it requires. */
export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[a-z]/, 'Password must contain a lowercase letter')
  .regex(/[A-Z]/, 'Password must contain an uppercase letter')
  .regex(/[0-9]/, 'Password must contain a number');

/** A Ugandan phone number, normalised to +256XXXXXXXXX. */
export const ugandanPhoneSchema = z
  .string()
  .trim()
  .min(1, 'Phone number is required')
  .transform((value, ctx) => {
    const normalized = normalizeUgandanPhone(value);
    if (!normalized) {
      ctx.addIssue({
        code: 'custom',
        message: 'Enter a valid Ugandan phone number, e.g. 0772 123 456',
      });
      return z.NEVER;
    }
    return normalized;
  });

/** A full name. */
export const fullNameSchema = z
  .string()
  .trim()
  .min(2, 'Name must be at least 2 characters')
  .max(120, 'Name must be at most 120 characters');

/** An amount in Ugandan shillings. Whole numbers only. */
export const ugxAmountSchema = z
  .number({ error: 'Enter a valid amount' })
  .int('Amount must be a whole number of shillings')
  .nonnegative('Amount cannot be negative')
  .max(50_000_000_000, 'Amount is unrealistically large');

/** A required, non-zero shilling amount. */
export const positiveUgxAmountSchema = ugxAmountSchema.refine(
  (value) => value > 0,
  'Amount must be greater than zero',
);

/** A percentage such as a commission rate (0–100). */
export const percentageSchema = z
  .number({ error: 'Enter a valid percentage' })
  .min(0, 'Percentage cannot be negative')
  .max(100, 'Percentage cannot exceed 100');

/** A URL. */
export const urlSchema = z.url('Enter a valid URL');

/** An optional URL that also accepts an empty string. */
export const optionalUrlSchema = z
  .union([urlSchema, z.literal('')])
  .optional()
  .transform((value) => (value === '' ? undefined : value));

/** A timestamp in milliseconds, or a date string that can be coerced to one. */
export const timestampSchema = z.union([
  z.number().int().nonnegative(),
  z.coerce.date().transform((date) => date.getTime()),
]);

/** Trimmed, non-empty short text (titles, names, labels). */
export const shortTextSchema = z.string().trim().min(1, 'This field is required').max(160);

/** Free-form long text. */
export const longTextSchema = z.string().trim().max(5000, 'Text is too long');

/** A Convex document id (non-empty string). */
export const idSchema = z.string().min(1, 'Identifier is required');

/** Cursor pagination arguments shared by list queries. */
export const paginationSchema = z.object({
  cursor: z.string().optional(),
  limit: z.number().int().min(1).max(100).optional(),
});

export type Pagination = z.infer<typeof paginationSchema>;
