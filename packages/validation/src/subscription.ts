/**
 * Subscription and plan schemas.
 *
 * These are the single definition of what a plan may contain and what a
 * subscription may be asked to do. The backend parses with them and the
 * administrator's interface builds its forms from them, so a rule can never
 * be enforced in one place and forgotten in the other.
 *
 * Nothing here holds a price or a limit. The numbers come from the database
 * and are written here, so the platform's administrator decides them.
 */
import { z } from 'zod';

import {
  CURRENCIES,
  IN_APP_PAYMENT_METHODS,
  PLAN_CAPABILITIES,
  PLAN_LIMIT_KEYS,
} from '@webinfo-net/shared';

import { idSchema, longTextSchema, shortTextSchema, ugxAmountSchema } from './common.js';

/**
 * A limit on a plan.
 *
 * `null` means unlimited, which is a real setting and not the same as
 * leaving the number out — so the field is nullable rather than optional, and
 * the two cases are told apart deliberately.
 */
const limitSchema = z
  .number()
  .int('Limits must be whole numbers')
  .nonnegative('Limits cannot be negative')
  .max(1_000_000, 'That limit is unreasonably large')
  .nullable();

/** The allowances a plan sets. */
export const planLimitsSchema = z.object({
  maxProperties: limitSchema,
  maxActiveListings: limitSchema,
  maxTeamMembers: limitSchema,
  maxBranches: limitSchema,
  maxLandlords: limitSchema,
  maxViewingsPerMonth: limitSchema,
  maxReportExportsPerMonth: limitSchema,
});

export type PlanLimitsInput = z.infer<typeof planLimitsSchema>;

/**
 * A plan's code.
 *
 * Lowercase letters, digits and dashes. The code appears in URLs and in
 * exported reports, so it has to survive being written down and read back.
 */
export const planCodeSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, 'The plan code must be at least 2 characters')
  .max(40, 'The plan code must be at most 40 characters')
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, digits and dashes only');

/**
 * Create a plan.
 *
 * The price, the allowances and the capabilities are all administrator
 * decisions, so nothing here has a default that would quietly put a number
 * into the database.
 */
export const createPlanSchema = z.object({
  code: planCodeSchema,
  name: shortTextSchema,
  description: longTextSchema,
  features: z.array(shortTextSchema).max(24, 'That is too many feature lines'),
  rank: z
    .number()
    .int()
    .min(0, 'The rank cannot be negative')
    .max(1000, 'The rank is unreasonably large'),
  isActive: z.boolean(),
  isPublic: z.boolean(),
  monthlyPrice: ugxAmountSchema,
  annualPrice: ugxAmountSchema,
  currency: z.enum(CURRENCIES),
  trialDays: z
    .number()
    .int()
    .min(1, 'A subscription plan must include at least one trial day')
    .max(365, 'The trial cannot be longer than a year'),
  gracePeriodDays: z
    .number()
    .int()
    .min(0, 'The grace period cannot be negative')
    .max(90, 'The grace period cannot be longer than 90 days'),
  limits: planLimitsSchema,
  capabilities: z.array(z.enum(PLAN_CAPABILITIES)),
});

export type CreatePlanInput = z.infer<typeof createPlanSchema>;

/**
 * Update a plan.
 *
 * Every field is optional: a field the administrator did not send is left
 * alone rather than blanked.
 */
export const updatePlanSchema = createPlanSchema.partial();

export type UpdatePlanInput = z.infer<typeof updatePlanSchema>;

/** How a subscription may be billed. */
export const billingCycleSchema = z.enum(['monthly', 'annual']);

/**
 * Register a subscription.
 *
 * The plan is named by its code so that a caller cannot subscribe to a plan
 * that does not exist, and the cycle is part of the request because the price
 * depends on it.
 */
export const registerSubscriptionSchema = z.object({
  agencyId: idSchema,
  planCode: planCodeSchema,
  billingCycle: billingCycleSchema,
  /** Whether to start the trial instead of charging immediately. */
  startTrial: z.boolean(),
});

export type RegisterSubscriptionInput = z.infer<typeof registerSubscriptionSchema>;

/**
 * Move a subscription to another plan.
 *
 * A downgrade is scheduled for the end of the period already paid for; an
 * upgrade takes effect at once. The client does not say which it wants — the
 * backend works that out from the two plans' ranks, so the two cannot disagree.
 */
export const changePlanSchema = z.object({
  agencyId: idSchema,
  planCode: planCodeSchema,
  billingCycle: billingCycleSchema.optional(),
  /**
   * Whether the platform administrator is forcing the change.
   *
   * A downgrade that would break an allowance is refused for an agency, but an
   * administrator may make it anyway.
   */
  force: z.boolean().optional(),
});

export type ChangePlanInput = z.infer<typeof changePlanSchema>;

/**
 * Cancel a subscription.
 *
 * The agency may choose to stop at the end of the period it has paid for, or
 * to stop at once.
 */
export const cancelSubscriptionSchema = z.object({
  agencyId: idSchema,
  /** Whether the cancellation waits for the end of the period. */
  atPeriodEnd: z.boolean(),
  /** Why the agency is leaving, kept so the platform can see patterns. */
  reason: z.string().trim().max(500).optional(),
});

export type CancelSubscriptionInput = z.infer<typeof cancelSubscriptionSchema>;

/**
 * Record a payment against a subscription.
 *
 * The amount is recorded, not trusted: the backend confirms it against the
 * invoice before it marks the invoice paid.
 *
 * The `paymentReference` is the important field. It names the payment the
 * gateway took, and the backend checks the gateway's own record before it
 * records anything — so a subscription cannot be paid by typing in a
 * reference, and cannot be paid with money that never moved.
 */
export const recordSubscriptionPaymentSchema = z.object({
  agencyId: idSchema,
  invoiceId: idSchema.optional(),
  amount: ugxAmountSchema,
  currency: z.enum(CURRENCIES),
  provider: z.string().trim().min(2).max(40),
  providerReference: z.string().trim().min(3).max(120),
  /**
   * The gateway's reference for the payment that was taken in the app.
   */
  paymentReference: z.string().trim().min(4).max(120),
  /**
   * How the agency paid.
   *
   * Every method the app takes itself. There is no "recorded by the platform"
   * option, because that option is how money that never moved ends up
   * recorded as though it had.
   */
  method: z.enum(IN_APP_PAYMENT_METHODS),
});

export type RecordSubscriptionPaymentInput = z.infer<typeof recordSubscriptionPaymentSchema>;

/**
 * The identifiers of the allowances, for a form that edits them by name.
 */
export const planLimitKeys = PLAN_LIMIT_KEYS;
