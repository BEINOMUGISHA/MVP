/**
 * Transaction schemas: offers, counter-offers, agreements, documents,
 * signatures and payments.
 *
 * These are the contracts the backend validates against and the clients
 * validate their forms with, so a rule stated here holds in both places.
 *
 * The shape of the module is a pipeline, and each schema is one step of it:
 *
 *   offer → counter-offer → acceptance → agreement → document → signature →
 *   payment → completion
 */
import { z } from 'zod';

import { CURRENCIES, IN_APP_PAYMENT_METHODS, PAYMENT_PERIODS } from '@webinfo-net/shared';

import {
  idSchema,
  longTextSchema,
  percentageSchema,
  positiveUgxAmountSchema,
  shortTextSchema,
  timestampSchema,
  ugxAmountSchema,
} from './common.js';

/**
 * A note on defaults in this module.
 *
 * A request schema never supplies a default for a field the backend works out
 * for itself. The backend falls back to the listing's currency, to the offer's
 * kind, to the parent transaction's method — and a default here would turn
 * "not mentioned" into an explicit value and quietly override it. A field
 * that has a fallback in the backend is therefore optional here, and the
 * fallback belongs to the backend.
 */

/** The kind of deal an offer or a transaction is on. */
export const dealKindSchema = z.enum(['rental', 'purchase']);

/** Who made an offer. */
export const offeredBySchema = z.enum(['buyer', 'agent', 'landlord']);

/**
 * Make an offer on a listing.
 *
 * A rental offer says what the rent will be and for how long; a purchase
 * offer says what the buyer will pay. The two are kept on one schema because
 * the rest of the pipeline treats them the same way — the difference shows up
 * in the fields, not in the shape.
 */
export const createOfferSchema = z.object({
  propertyId: idSchema,
  /** The customer the offer is for, when it is known. */
  customerId: idSchema.optional(),
  /** The negotiation this offer belongs to. Leave out to start a new one. */
  threadId: idSchema.optional(),
  /** The kind of deal. Worked out from the listing when it is left out. */
  kind: dealKindSchema.optional(),
  offeredBy: offeredBySchema.default('buyer'),
  amount: positiveUgxAmountSchema,
  /**
   * The currency of the offer.
   *
   * Left out, the backend uses the listing's own currency.
   */
  currency: z.enum(CURRENCIES).optional(),
  /** How often the rent is paid, for a rental offer. */
  paymentPeriod: z.enum(PAYMENT_PERIODS).optional(),
  /** How many months the tenancy runs for, for a rental offer. */
  termMonths: z.number().int().min(1).max(600).optional(),
  /** The deposit being offered with the deal. */
  depositAmount: ugxAmountSchema.optional(),
  /** Conditions the offer is subject to. */
  conditions: longTextSchema.optional(),
  /** When the offer stops being open. */
  expiresAt: timestampSchema.optional(),
  notes: longTextSchema.optional(),
});

export type CreateOfferInput = z.infer<typeof createOfferSchema>;

/**
 * Counter an offer.
 *
 * The counter-offer is a new offer in its own right — it has its own amount,
 * its own conditions and its own expiry — and it points at the offer it
 * counters. That is what keeps the whole chain of negotiation readable
 * instead of collapsing it into the last number.
 */
export const counterOfferSchema = z.object({
  /** The offer being countered. */
  offerId: idSchema,
  amount: positiveUgxAmountSchema,
  /**
   * The currency of the counter-offer.
   *
   * Left out, the backend keeps the currency of the offer being countered.
   */
  currency: z.enum(CURRENCIES).optional(),
  paymentPeriod: z.enum(PAYMENT_PERIODS).optional(),
  /** How many months the tenancy runs for, for a rental counter-offer. */
  termMonths: z.number().int().min(1).max(600).optional(),
  depositAmount: ugxAmountSchema.optional(),
  conditions: longTextSchema.optional(),
  expiresAt: timestampSchema.optional(),
  /** Who is countering — the other side of the negotiation. */
  offeredBy: offeredBySchema.optional(),
  notes: longTextSchema.optional(),
});

export type CounterOfferInput = z.infer<typeof counterOfferSchema>;

/**
 * Accept an offer.
 *
 * Accepting is what closes the negotiation and starts the paperwork.
 */
export const acceptOfferSchema = z.object({
  offerId: idSchema,
  /** Note the acceptance, for the record. */
  note: longTextSchema.optional(),
});

export type AcceptOfferInput = z.infer<typeof acceptOfferSchema>;

/**
 * Answer an offer.
 */
export const respondToOfferSchema = z.object({
  offerId: idSchema,
  response: z.enum(['rejected', 'withdrawn']),
  reason: longTextSchema.optional(),
});

export type RespondToOfferInput = z.infer<typeof respondToOfferSchema>;

/**
 * Record a note on a negotiation.
 *
 * Notes do not change the offer; they are part of the history.
 */
export const commentOnOfferSchema = z.object({
  offerId: idSchema,
  note: z.string().trim().min(1, 'Write something first').max(2000),
});

export type CommentOnOfferInput = z.infer<typeof commentOnOfferSchema>;

/**
 * Generate an agreement from an accepted offer.
 */
export const generateAgreementSchema = z.object({
  /** The accepted offer the agreement comes from. */
  offerId: idSchema,
  /**
   * The kind of agreement.
   *
   * Left out, the backend works it out from the offer — a rental offer gets a
   * lease, a purchase offer gets a purchase agreement.
   */
  type: z
    .enum(['purchase', 'sale', 'rent', 'lease', 'management', 'mandate', 'viewing', 'other'])
    .optional(),
  title: shortTextSchema,
  landlordId: idSchema.optional(),
  tenantId: idSchema.optional(),
  customerId: idSchema.optional(),
  /** The value of the deal the agreement records. */
  propertyAmount: ugxAmountSchema.optional(),
  /**
   * The currency of the agreement.
   *
   * Left out, the backend uses the currency of the offer it came from.
   */
  currency: z.enum(CURRENCIES).optional(),
  /** When the agreement stops being open. */
  expiresAt: timestampSchema.optional(),
});

export type GenerateAgreementInput = z.infer<typeof generateAgreementSchema>;

/**
 * Attach a document to an agreement.
 */
export const addAgreementDocumentSchema = z.object({
  agreementId: idSchema,
  name: shortTextSchema,
  /**
   * The kind of document.
   *
   * Left out, the backend records it as `other` rather than assuming it is
   * the agreement itself.
   */
  kind: z
    .enum([
      'agreement',
      'addendum',
      'receipt',
      'identity',
      'valuation',
      'receipt-of-payment',
      'other',
    ])
    .optional(),
  fileName: shortTextSchema.optional(),
  mimeType: z.string().trim().max(120).optional(),
  sizeBytes: z.number().int().nonnegative().optional(),
  documentUrl: z.url().optional(),
  storageId: z.string().trim().max(200).optional(),
  /** The document as text, when it was generated rather than uploaded. */
  content: longTextSchema.optional(),
});

export type AddAgreementDocumentInput = z.infer<typeof addAgreementDocumentSchema>;

/**
 * Ask a party to sign an agreement.
 */
export const requestSignatureSchema = z.object({
  agreementId: idSchema,
  documentId: idSchema.optional(),
  party: z.enum([
    'buyer',
    'seller',
    'landlord',
    'tenant',
    'agent',
    'agency',
    'referral-partner',
    'platform',
  ]),
  signerName: shortTextSchema,
  signerEmail: z.email('Enter a valid email address').optional(),
  signerUserId: idSchema.optional(),
  signerRole: shortTextSchema.optional(),
  method: z.enum(['electronic', 'wet-ink', 'one-time-code']).default('electronic'),
});

export type RequestSignatureInput = z.infer<typeof requestSignatureSchema>;

/**
 * Sign an agreement.
 */
export const signAgreementSchema = z.object({
  agreementId: idSchema,
  /** The signature being given. */
  signatureId: idSchema.optional(),
  /** The signer's name, as they write it. */
  signerName: shortTextSchema,
  /**
   * How the signature is given.
   *
   * Left out, the backend keeps the method of the signature already on file.
   */
  method: z.enum(['electronic', 'wet-ink', 'one-time-code']).optional(),
});

export type SignAgreementInput = z.infer<typeof signAgreementSchema>;

/**
 * Decline to sign.
 */
export const declineSignatureSchema = z.object({
  agreementId: idSchema,
  signatureId: idSchema.optional(),
  reason: longTextSchema.optional(),
});

export type DeclineSignatureInput = z.infer<typeof declineSignatureSchema>;

/**
 * Schedule a payment on a deal.
 */
export const scheduleTransactionPaymentSchema = z.object({
  transactionId: idSchema,
  kind: z
    .enum([
      'deposit',
      'first-payment',
      'instalment',
      'final-payment',
      'balance',
      'commission',
      'other',
    ])
    .default('final-payment'),
  amount: positiveUgxAmountSchema,
  /**
   * The currency of the payment.
   *
   * Left out, the backend uses the currency of the deal it is scheduled on.
   */
  currency: z.enum(CURRENCIES).optional(),
  dueDate: timestampSchema.optional(),
  /** A note about the payment, kept with it. */
  notes: longTextSchema.optional(),
});

export type ScheduleTransactionPaymentInput = z.infer<typeof scheduleTransactionPaymentSchema>;

/**
 * Record money received against a scheduled payment.
 */
export const recordTransactionPaymentSchema = z.object({
  paymentId: idSchema,
  /** How much was received. */
  amount: positiveUgxAmountSchema,
  /**
   * How the money was paid.
   *
   * Every method the app takes itself, and nothing else. A deal payment that
   * was handed over in cash is not a payment this platform can record, because
   * it cannot prove it happened.
   */
  method: z.enum(IN_APP_PAYMENT_METHODS),
  /**
   * The gateway's reference for the payment that was taken in the app.
   *
   * The backend checks it against the gateway's own record: the payment has to
   * exist, to have settled, and to be for this agency, this amount and this
   * method. A payment the platform did not take cannot be recorded.
   */
  paymentReference: z.string().trim().min(4).max(120),
  reference: z.string().trim().max(120).optional(),
  /** When the money arrived, when it was not today. */
  receivedAt: timestampSchema.optional(),
});

export type RecordTransactionPaymentInput = z.infer<typeof recordTransactionPaymentSchema>;

/**
 * Complete a deal.
 *
 * A deal is only complete when the paperwork is done and the final payment
 * has been received. The rule is enforced on the server; this schema only
 * carries the facts it needs to check them.
 */
export const completeTransactionSchema = z.object({
  transactionId: idSchema,
  /** The final payment that settled the deal. */
  finalPaymentId: idSchema.optional(),
  note: longTextSchema.optional(),
});

export type CompleteTransactionInput = z.infer<typeof completeTransactionSchema>;

/**
 * Cancel a deal.
 */
export const cancelTransactionSchema = z.object({
  transactionId: idSchema,
  reason: shortTextSchema,
});

export type CancelTransactionInput = z.infer<typeof cancelTransactionSchema>;

/**
 * The share of a commission a beneficiary takes.
 *
 * The same schema validates a share on a rule and a share given for one
 * deal, so the two can never drift apart.
 */
export const commissionBeneficiarySchema = z.object({
  beneficiaryType: z.enum(['platform', 'agency', 'lead-agent', 'co-agent', 'referral-partner']),
  shareType: z.enum(['percentage', 'fixed']).default('percentage'),
  /** The percentage of the gross, or the amount in shillings. */
  share: z.number({ error: 'Enter a valid share' }).min(0, 'A share cannot be negative'),
  /** The agent who receives it, for a lead agent or a co-agent. */
  userId: idSchema.optional(),
  /** The partner who receives it, for a referral partner. */
  partnerId: idSchema.optional(),
  label: shortTextSchema.optional(),
});

export type CommissionBeneficiaryInput = z.infer<typeof commissionBeneficiarySchema>;

/**
 * The rules a commission is worked out from.
 */
export const commissionRuleSchema = z
  .object({
    agencyId: idSchema.optional(),
    name: shortTextSchema,
    transactionKind: dealKindSchema,
    basis: z.enum(['percentage-of-deal', 'percentage-of-rent', 'fixed']),
    /** The rate, as a percentage, for a percentage basis. */
    rate: percentageSchema.default(0),
    /** The total, for a fixed basis. */
    fixedAmount: positiveUgxAmountSchema.optional(),
    minAmount: ugxAmountSchema.optional(),
    maxAmount: ugxAmountSchema.optional(),
    /** How long after approval a commission stays payable. */
    payoutDays: z.number().int().min(0).max(365).default(30),
    /** Which rule wins when more than one matches. Higher wins. */
    priority: z.number().int().min(0).max(1000).default(0),
    isActive: z.boolean().default(true),
    effectiveFrom: timestampSchema,
    effectiveTo: timestampSchema.optional(),
    /** Who gets what, when the rule carries its own arrangement. */
    beneficiaries: z.array(commissionBeneficiarySchema).default([]),
  })
  .refine((value) => value.basis === 'fixed' || value.rate > 0, {
    message: 'A percentage rule needs a rate above zero',
    path: ['rate'],
  })
  .refine(
    (value) =>
      value.basis !== 'fixed' || (value.fixedAmount !== undefined && value.fixedAmount > 0),
    { message: 'A fixed rule needs an amount', path: ['fixedAmount'] },
  )
  .refine(
    (value) =>
      value.minAmount === undefined ||
      value.maxAmount === undefined ||
      value.minAmount <= value.maxAmount,
    { message: 'The minimum cannot be above the maximum', path: ['minAmount'] },
  )
  .refine((value) => value.effectiveTo === undefined || value.effectiveTo > value.effectiveFrom, {
    message: 'The rule must end after it starts',
    path: ['effectiveTo'],
  });

export type CommissionRuleInput = z.infer<typeof commissionRuleSchema>;

/**
 * Add a referral partner.
 */
export const createReferralPartnerSchema = z.object({
  agencyId: idSchema,
  name: shortTextSchema,
  contactName: shortTextSchema.optional(),
  email: z.email('Enter a valid email address').optional(),
  phone: z.string().trim().max(40).optional(),
  /** The share they are usually given. */
  defaultShare: percentageSchema.optional(),
  notes: longTextSchema.optional(),
});

export type CreateReferralPartnerInput = z.infer<typeof createReferralPartnerSchema>;

/**
 * Calculate a commission for a deal.
 */
export const calculateCommissionSchema = z.object({
  agencyId: idSchema,
  transactionId: idSchema,
  /** The rule to use. The applicable rule is found when it is left out. */
  ruleId: idSchema.optional(),
  /**
   * The arrangement to use, when it differs from the rule's own.
   *
   * This is how one set of rules can be shared between deals that split the
   * commission differently.
   */
  beneficiaries: z.array(commissionBeneficiarySchema).optional(),
  /** Deal value overrides, for a calculation run before the deal is priced. */
  dealValue: positiveUgxAmountSchema.optional(),
});

export type CalculateCommissionInput = z.infer<typeof calculateCommissionSchema>;

/**
 * Submit a commission for approval.
 */
export const submitCommissionSchema = z.object({
  commissionId: idSchema,
  note: longTextSchema.optional(),
});

export type SubmitCommissionInput = z.infer<typeof submitCommissionSchema>;

/**
 * Decide on a commission awaiting approval.
 */
export const decideCommissionSchema = z.object({
  commissionId: idSchema,
  decision: z.enum(['approved', 'rejected']),
  notes: longTextSchema.optional(),
});

export type DecideCommissionInput = z.infer<typeof decideCommissionSchema>;

/**
 * Reverse a commission.
 */
export const reverseCommissionSchema = z.object({
  commissionId: idSchema,
  reason: shortTextSchema,
});

export type ReverseCommissionInput = z.infer<typeof reverseCommissionSchema>;

/**
 * Build a settlement statement.
 */
export const createSettlementSchema = z.object({
  agencyId: idSchema,
  /** The period the statement covers. */
  periodStart: timestampSchema,
  periodEnd: timestampSchema,
  /** Which beneficiary the statement is for. */
  beneficiaryType: z.enum(['platform', 'agency', 'lead-agent', 'co-agent', 'referral-partner']),
  agentId: idSchema.optional(),
  partnerId: idSchema.optional(),
  label: shortTextSchema.optional(),
  notes: longTextSchema.optional(),
});

export type CreateSettlementInput = z.infer<typeof createSettlementSchema>;

/**
 * Authorise a settlement statement.
 *
 * Authorising is what allows the commissions it covers to be marked paid.
 */
export const authorizeSettlementSchema = z.object({
  settlementId: idSchema,
  reference: z.string().trim().max(120).optional(),
});

export type AuthorizeSettlementInput = z.infer<typeof authorizeSettlementSchema>;

/**
 * Record a payment made against a settlement.
 */
export const recordCommissionPaymentSchema = z.object({
  settlementId: idSchema,
  amount: positiveUgxAmountSchema,
  method: z.string().trim().max(60).optional(),
  reference: z.string().trim().max(120).optional(),
  /** When the money was sent. */
  paidAt: timestampSchema.optional(),
});

export type RecordCommissionPaymentInput = z.infer<typeof recordCommissionPaymentSchema>;
