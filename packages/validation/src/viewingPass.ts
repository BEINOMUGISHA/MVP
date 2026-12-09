/**
 * Schemas for the multi-property viewing pass system.
 *
 * These describe every input the package catalogue, the wallet and the
 * booking flow accept. They run in two places: in the web app, to give the
 * administrator and the customer immediate feedback, and in the Convex
 * backend, as the authoritative check before anything is written.
 *
 * Because both use the same schema, the two can never disagree about what a
 * valid package looks like — and, more importantly, the backend can never be
 * talked into accepting a package with a negative price or a fractional
 * number of credits.
 */
import { IN_APP_PAYMENT_METHODS } from '@webinfo-net/shared';
import { z } from 'zod';

import { idSchema, positiveUgxAmountSchema, shortTextSchema, timestampSchema } from './common.js';

/* -------------------------------------------------------------------------- */
/* Packages                                                                     */
/* -------------------------------------------------------------------------- */

/** The commercial kinds of package an administrator may configure. */
export const VIEWING_PACKAGE_TYPE_VALUES = [
  'three-property',
  'five-property',
  'ten-property',
  'custom',
  'promotional',
  'agency',
  'platform-wide',
] as const;

export const viewingPackageTypeSchema = z.enum(VIEWING_PACKAGE_TYPE_VALUES);

export type ViewingPackageTypeInput = z.infer<typeof viewingPackageTypeSchema>;

/** Where a package may be used. */
export const VIEWING_PACKAGE_SCOPE_VALUES = ['agency', 'participating', 'platform-wide'] as const;

export const viewingPackageScopeSchema = z.enum(VIEWING_PACKAGE_SCOPE_VALUES);

export type ViewingPackageScopeInput = z.infer<typeof viewingPackageScopeSchema>;

/**
 * How many credits a package may grant.
 *
 * The ceiling is a guard rail against a typo creating a ten-million-credit
 * pass, not a product limit: the number itself is administrator-configured.
 */
export const creditCountSchema = z
  .number({ error: 'Enter the number of credits' })
  .int('Credits must be a whole number')
  .min(1, 'A package must grant at least one credit')
  .max(500, 'A package may not grant more than 500 credits');

/**
 * How long a package stays valid, in days.
 */
export const validityDaysSchema = z
  .number({ error: 'Enter the validity period' })
  .int('The validity period must be a whole number of days')
  .min(1, 'A package must be valid for at least one day')
  .max(3650, 'A package may not be valid for more than ten years');

/**
 * A policy, written in the operator's own words.
 *
 * The platform stores the text as given — it does not paraphrase an agency's
 * policy, because a customer is entitled to read exactly what was agreed.
 */
export const policyTextSchema = z.string().trim().max(2000, 'This policy is too long');

/**
 * The configurable fields of a package.
 *
 * Nothing here carries a default price or a default number of credits: both
 * are required, so a package can never be created with an accidental zero.
 *
 * The cross-field rules live in `viewingPackageInputSchema` rather than in
 * this object, because Zod does not allow a refined schema to be reshaped
 * with `.omit()` — and the administrator's patch is built by reshaping.
 */
const viewingPackageFieldsSchema = z.object({
  /** The agency that sells the package. Platform packages name the platform catalogue owner. */
  agencyId: idSchema,
  packageType: viewingPackageTypeSchema,
  scope: viewingPackageScopeSchema,
  name: shortTextSchema,
  description: shortTextSchema.optional(),
  price: positiveUgxAmountSchema,
  currency: z.literal('UGX').default('UGX'),
  credits: creditCountSchema,
  validityDays: validityDaysSchema,
  /** The agencies whose listings the package may be used against. */
  participatingAgencyIds: z.array(idSchema).max(100).optional(),
  /** The listings the package may be used against. Empty means every eligible listing in scope. */
  eligiblePropertyIds: z.array(idSchema).max(500).optional(),
  cancellationPolicy: policyTextSchema.optional(),
  reschedulingPolicy: policyTextSchema.optional(),
  refundPolicy: policyTextSchema.optional(),
  promoLabel: shortTextSchema.optional(),
  isActive: z.boolean().default(true),
  isPublished: z.boolean().default(false),
});

/**
 * Create a package.
 *
 * The cross-field rules are checked here: a participating package that names
 * no agency would silently behave like an agency-only package, so the
 * administrator is told rather than left to discover it later.
 */
export const viewingPackageInputSchema = viewingPackageFieldsSchema.superRefine((value, ctx) => {
  if (value.scope === 'participating') {
    const agencies = value.participatingAgencyIds ?? [];
    if (agencies.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['participatingAgencyIds'],
        message: 'Choose at least one participating agency',
      });
    }
    if (value.participatingAgencyIds?.includes(value.agencyId)) {
      ctx.addIssue({
        code: 'custom',
        path: ['participatingAgencyIds'],
        message: 'The selling agency already covers its own listings',
      });
    }
  }
});

export type ViewingPackageInput = z.infer<typeof viewingPackageInputSchema>;

/**
 * The subset of a package an administrator may change.
 *
 * A patch may carry any of the configurable fields, but never the agency that
 * owns it — moving a package between agencies would silently move every pass
 * already sold under it.
 */
export const viewingPackagePatchSchema = viewingPackageFieldsSchema
  .omit({ agencyId: true })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Nothing to change',
  });

export type ViewingPackagePatch = z.infer<typeof viewingPackagePatchSchema>;

/* -------------------------------------------------------------------------- */
/* Payments                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * How a customer paid for a pass.
 *
 * Every method here is one the app takes itself. There is no way to buy a pass
 * by handing money over, because a pass bought that way is a pass the platform
 * has only somebody's word for.
 */
export const PASS_PAYMENT_METHODS = IN_APP_PAYMENT_METHODS;

export const passPaymentMethodSchema = z.enum(PASS_PAYMENT_METHODS);

export type PassPaymentMethodInput = z.infer<typeof passPaymentMethodSchema>;

/**
 * The gateway's reference for a payment.
 *
 * This is the idempotency key for issuing credits: one reference issues
 * credits exactly once, however many times the confirmation arrives.
 */
export const paymentReferenceSchema = z
  .string()
  .trim()
  .min(4, 'The payment reference is too short')
  .max(120, 'The payment reference is too long');

/**
 * A payment for a viewing pass.
 */
export const purchasePassSchema = z.object({
  packageId: idSchema,
  /** The gateway's unique reference for this payment. */
  paymentReference: paymentReferenceSchema,
  /** The amount the gateway says was paid. */
  amount: positiveUgxAmountSchema,
  currency: z.literal('UGX').default('UGX'),
  method: passPaymentMethodSchema,
});

export type PurchasePassInput = z.infer<typeof purchasePassSchema>;

/**
 * The outcome of a payment the gateway is reporting.
 *
 * `verified` is the only outcome that issues credits. `failed` never does,
 * and a payment may not be reported twice with contradictory outcomes.
 */
export const passPaymentOutcomeSchema = z.object({
  paymentReference: paymentReferenceSchema,
  status: z.enum(['verified', 'failed']),
  /** Why the payment failed, when it did. */
  failureReason: policyTextSchema.optional(),
  /** The amount the gateway actually settled. */
  amount: positiveUgxAmountSchema.optional(),
});

export type PassPaymentOutcome = z.infer<typeof passPaymentOutcomeSchema>;

/**
 * A request to refund a pass.
 */
export const refundPassSchema = z.object({
  entitlementId: idSchema,
  /** Why the refund is being made. */
  reason: policyTextSchema.optional(),
});

export type RefundPassInput = z.infer<typeof refundPassSchema>;

/* -------------------------------------------------------------------------- */
/* Bookings                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * A key that makes a booking request idempotent.
 *
 * The client generates it before the request is sent, so a double submit — a
 * flaky connection, an impatient click — is one booking and not two.
 */
export const requestIdSchema = z
  .string()
  .trim()
  .min(8, 'The request key is too short')
  .max(120, 'The request key is too long');

/**
 * Book a viewing with a credit.
 */
export const reserveViewingSchema = z.object({
  propertyId: idSchema,
  entitlementId: idSchema,
  /** When the viewing is booked for. */
  scheduledFor: timestampSchema,
  slot: z.enum(['morning', 'afternoon', 'evening']),
  notes: z.string().trim().max(1000).optional(),
  /** The idempotency key for this request. */
  requestId: requestIdSchema,
});

export type ReserveViewingInput = z.infer<typeof reserveViewingSchema>;

/**
 * Move a booked viewing to another time.
 *
 * Rescheduling never touches the credit: the reservation moves with it.
 */
export const rescheduleViewingSchema = z.object({
  bookingId: idSchema,
  scheduledFor: timestampSchema,
  slot: z.enum(['morning', 'afternoon', 'evening']),
  notes: z.string().trim().max(1000).optional(),
});

export type RescheduleViewingInput = z.infer<typeof rescheduleViewingSchema>;

/**
 * Cancel a booked viewing.
 *
 * Whether the credit comes back depends on the package's cancellation policy
 * and on how late the cancellation is, so the caller states the reason and the
 * backend decides.
 */
export const cancelViewingSchema = z.object({
  bookingId: idSchema,
  reason: policyTextSchema.optional(),
});

export type CancelViewingInput = z.infer<typeof cancelViewingSchema>;
