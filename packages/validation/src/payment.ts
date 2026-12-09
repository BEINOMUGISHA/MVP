/**
 * Schemas for the payment gateway.
 *
 * The same rules run in the web app, in the mobile app and in the backend, so
 * that a request the interface accepted is a request the backend understands,
 * and a request the backend refuses is refused with a message a person can
 * read.
 *
 * The vocabulary — which providers exist, which methods a payer can choose,
 * what a payment is for — comes from `@webinfo-net/payments` rather than
 * being written out again here, so the two can never disagree.
 */
import { z } from 'zod';

import { CURRENCIES } from '@webinfo-net/shared';
import {
  PAYMENT_METHODS,
  PAYMENT_PURPOSES,
  PAYMENT_PROVIDERS,
  PAYMENT_STATUSES,
} from '@webinfo-net/payments';

import { idSchema, shortTextSchema } from './common.js';

/** What a payment is for. */
export const paymentPurposeSchema = z.enum(PAYMENT_PURPOSES);

export type PaymentPurposeInput = z.infer<typeof paymentPurposeSchema>;

/** The provider that takes the money. */
export const paymentProviderSchema = z.enum(PAYMENT_PROVIDERS);

export type PaymentProviderInput = z.infer<typeof paymentProviderSchema>;

/** How the payer pays. */
export const paymentMethodSchema = z.enum(PAYMENT_METHODS);

export type PaymentMethodInput = z.infer<typeof paymentMethodSchema>;

/** The state of a payment. */
export const paymentStatusSchema = z.enum(PAYMENT_STATUSES);

export type PaymentStatusInput = z.infer<typeof paymentStatusSchema>;

/**
 * An amount in the smallest unit of the currency.
 *
 * Whole numbers only. A fractional shilling is a bug somewhere upstream, and
 * accepting one would put a rounding error into the receipt.
 */
export const paymentAmountSchema = z
  .number({ error: 'Enter a valid amount' })
  .int('Amount must be a whole number')
  .positive('Amount must be greater than zero')
  .max(50_000_000_000, 'Amount is unrealistically large');

/**
 * The key that makes a request to pay idempotent.
 *
 * The client generates it before the request is sent, so a double submit is
 * one payment and not two.
 */
export const paymentIdempotencyKeySchema = z
  .string()
  .trim()
  .min(8, 'The request key is too short')
  .max(128, 'The request key is too long')
  .regex(
    /^[A-Za-z0-9._:-]+$/,
    'The request key may only contain letters, digits, dots, colons, dashes and underscores',
  );

/**
 * Start a payment.
 */
export const initiatePaymentSchema = z.object({
  /** What the money is for. */
  purpose: paymentPurposeSchema,
  /** The provider that should take the money. */
  provider: paymentProviderSchema,
  /** How the payer is paying. */
  method: paymentMethodSchema,
  /**
   * The amount, in the smallest unit of the currency.
   *
   * Optional, because the server prices almost every payment from the record
   * it is for — the pass, the bill, the subscription — and a client that had
   * to send the amount would be sending a number the backend ignores. The one
   * purpose the client does price is an authorised transaction, and that one
   * says so.
   */
  amount: paymentAmountSchema.optional(),
  currency: z.enum(CURRENCIES),
  /** The key that makes this request idempotent. */
  idempotencyKey: paymentIdempotencyKeySchema.optional(),
  /** The thing being paid for. */
  relatedId: idSchema.optional(),
  /** The agency the money is for. */
  agencyId: idSchema.optional(),
  /** The payer's phone number, for mobile money. */
  payerPhone: z.string().trim().max(32).optional(),
  /** The payer's name, for the receipt. */
  payerName: shortTextSchema.optional(),
  /** The line shown on the payer's statement. */
  narration: shortTextSchema.optional(),
});

export type InitiatePaymentInput = z.infer<typeof initiatePaymentSchema>;

/**
 * Ask for a refund.
 */
export const refundPaymentSchema = z.object({
  /** The payment to refund. */
  reference: z.string().trim().min(4, 'The payment reference is too short').max(120),
  /** How much to return. Defaults to everything that was paid. */
  amount: paymentAmountSchema.optional(),
  /** Why the money is being returned. */
  reason: z.string().trim().max(500).optional(),
});

export type RefundPaymentInput = z.infer<typeof refundPaymentSchema>;

/**
 * Record a settlement the platform has been told about by hand.
 *
 * This is how a bank transfer is confirmed, and how a statement line that
 * the platform has not seen before is entered into the reconciliation.
 */
export const recordSettlementSchema = z.object({
  /** The payment the settlement is for. */
  reference: z.string().trim().min(4, 'The payment reference is too short').max(120),
  /** The amount the provider says it took. */
  amount: paymentAmountSchema,
  currency: z.enum(CURRENCIES).optional(),
  /** The provider's own identifier for the payment. */
  providerReference: z.string().trim().max(200).optional(),
  /** When the money arrived. */
  settledAt: z.number().int().nonnegative().optional(),
});

export type RecordSettlementInput = z.infer<typeof recordSettlementSchema>;
