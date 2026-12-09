/**
 * Rental management schemas: tenants, rent schedules, invoices, deposits,
 * renewals, ownership records and landlord statements.
 *
 * These are the contracts the backend validates against and the clients
 * validate their forms with, so a rule stated here holds in both places.
 */
import { z } from 'zod';

import { CURRENCIES, IN_APP_PAYMENT_METHODS, PAYMENT_PERIODS } from '@webinfo-net/shared';

import {
  emailSchema,
  idSchema,
  percentageSchema,
  positiveUgxAmountSchema,
  shortTextSchema,
  timestampSchema,
  ugandanPhoneSchema,
  ugxAmountSchema,
} from './common.js';

/**
 * A Ugandan phone number.
 *
 * This is the shared schema, so a tenant's number is normalised to
 * `+256XXXXXXXXX` here exactly as it is everywhere else. A local copy that
 * left the number as it was typed meant the same tenant could be reached on
 * two different numbers depending on which form they filled in.
 */
const phoneSchema = ugandanPhoneSchema;

/**
 * Register a tenant.
 *
 * Onboarding a tenant is the moment the agency takes them on: their details
 * are checked, their identity is recorded, and they are attached to the
 * property they are taking.
 */
export const onboardTenantSchema = z.object({
  agencyId: idSchema,
  propertyId: idSchema,
  fullName: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  phone: phoneSchema,
  email: emailSchema.optional(),
  nationalIdNumber: z.string().trim().max(40).optional(),
  occupation: z.string().trim().max(120).optional(),
  emergencyContactName: z.string().trim().max(120).optional(),
  emergencyContactPhone: phoneSchema.optional(),
  notes: z.string().trim().max(2000).optional(),
});

export type OnboardTenantInput = z.infer<typeof onboardTenantSchema>;

/** Update a tenant's profile. */
export const updateTenantProfileSchema = z.object({
  tenantId: idSchema,
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: phoneSchema.optional(),
  email: emailSchema.optional(),
  occupation: z.string().trim().max(120).optional(),
  emergencyContactName: z.string().trim().max(120).optional(),
  emergencyContactPhone: phoneSchema.optional(),
  notes: z.string().trim().max(2000).optional(),
});

export type UpdateTenantProfileInput = z.infer<typeof updateTenantProfileSchema>;

/**
 * The terms on which rent is charged on a lease.
 *
 * The due day is a day of the month, not a date, so a lease that runs for
 * years keeps billing on the same day every period.
 */
export const rentScheduleSchema = z
  .object({
    leaseId: idSchema,
    amount: positiveUgxAmountSchema,
    currency: z.enum(CURRENCIES).default('UGX'),
    frequency: z.enum(PAYMENT_PERIODS).default('monthly'),
    dueDayOfMonth: z
      .number()
      .int('The due day must be a whole number')
      .min(1, 'The due day must be between 1 and 31')
      .max(31, 'The due day must be between 1 and 31')
      .default(1),
    gracePeriodDays: z
      .number()
      .int('The grace period must be a whole number of days')
      .min(0, 'The grace period cannot be negative')
      .max(90, 'The grace period cannot be longer than 90 days')
      .default(0),
    lateFeeType: z.enum(['none', 'percent', 'flat']).default('none'),
    lateFeeValue: ugxAmountSchema.default(0),
    startsOn: timestampSchema,
  })
  .refine((value) => value.lateFeeType === 'none' || value.lateFeeValue > 0, {
    message: 'A late fee needs an amount',
    path: ['lateFeeValue'],
  })
  .refine((value) => value.lateFeeType !== 'percent' || value.lateFeeValue <= 100, {
    message: 'A percentage late fee cannot exceed 100%',
    path: ['lateFeeValue'],
  });

export type RentScheduleInput = z.infer<typeof rentScheduleSchema>;

/**
 * Raise invoices for a range of periods.
 *
 * The whole range is generated at once so that a quarter's rent is billed in
 * one go, exactly as a tenant expects to be billed.
 */
export const generateInvoicesSchema = z
  .object({
    leaseId: idSchema,
    /** Generate for every period from here to the end of the lease. */
    periodStart: timestampSchema.optional(),
    /** Generate up to here. */
    periodEnd: timestampSchema.optional(),
    /** Only generate periods that have not been invoiced before. */
    skipExisting: z.boolean().default(true),
  })
  .refine(
    (value) =>
      value.periodStart === undefined ||
      value.periodEnd === undefined ||
      value.periodEnd > value.periodStart,
    {
      message: 'The period must end after it starts',
      path: ['periodEnd'],
    },
  );

export type GenerateInvoicesInput = z.infer<typeof generateInvoicesSchema>;

/**
 * Record a rent payment.
 *
 * The payment is the record of money that changed hands. It is reconciled
 * against an invoice when one is named, and against a period otherwise.
 */
export const recordRentPaymentSchema = z
  .object({
    leaseId: idSchema,
    amount: positiveUgxAmountSchema,
    /** The invoice this settles. */
    invoiceId: idSchema.optional(),
    /** The period this settles, as a `YYYY-MM` label. */
    periodKey: z
      .string()
      .trim()
      .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Enter the period as YYYY-MM')
      .optional(),
    /**
     * How the money was paid.
     *
     * Every method the app takes itself, and nothing else: a rent payment the
     * app did not take is a rent payment nobody can prove.
     */
    method: z.enum(IN_APP_PAYMENT_METHODS),
    /** The provider's reference for the payment. */
    reference: z.string().trim().max(120).optional(),
    kind: z.enum(['rent', 'deposit', 'late-fee', 'utility', 'other']).default('rent'),
    /** When the money was received, when it was not received today. */
    receivedAt: timestampSchema.optional(),
  })
  .refine((value) => value.invoiceId !== undefined || value.periodKey !== undefined, {
    message: 'Name the invoice or the period the payment settles',
    path: ['periodKey'],
  });

export type RecordRentPaymentInput = z.infer<typeof recordRentPaymentSchema>;

/** Record the deposit a tenant has paid. */
export const recordDepositSchema = z.object({
  leaseId: idSchema,
  tenantId: idSchema,
  amount: positiveUgxAmountSchema,
  currency: z.enum(CURRENCIES).default('UGX'),
  receivedAt: timestampSchema.optional(),
  notes: z.string().trim().max(1000).optional(),
});

export type RecordDepositInput = z.infer<typeof recordDepositSchema>;

/** A reason for taking money off a deposit. */
export const depositDeductionSchema = z.object({
  reason: shortTextSchema,
  amount: positiveUgxAmountSchema,
});

export type DepositDeductionInput = z.infer<typeof depositDeductionSchema>;

/**
 * Settle a deposit at the end of a tenancy.
 *
 * What to give back and what to take off are both amounts of money, and
 * together they cannot come to more than a number the platform can add up
 * without losing a shilling. That is the most this schema can know: how much
 * of the deposit is actually held is a fact about the lease, not about this
 * form, and the rule that a refund may not exceed it is enforced where the
 * deposit is known — in the domain layer, when the ledger is settled.
 */
export const settleDepositSchema = z
  .object({
    depositId: idSchema,
    deductions: z.array(depositDeductionSchema).default([]),
    /** What to give back. Leave empty to return whatever is not deducted. */
    refundAmount: ugxAmountSchema.optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .refine(
    (value) =>
      value.refundAmount === undefined ||
      value.deductions.reduce((total, deduction) => total + deduction.amount, 0) +
        value.refundAmount <=
        Number.MAX_SAFE_INTEGER,
    { message: 'The deductions and the refund are too large', path: ['refundAmount'] },
  );

export type SettleDepositInput = z.infer<typeof settleDepositSchema>;

/**
 * Propose a renewal of a lease.
 *
 * The renewal is offered before it becomes a lease, so the tenant can accept
 * or decline it and the existing lease ends on its own terms either way.
 */
export const proposeRenewalSchema = z
  .object({
    leaseId: idSchema,
    proposedEndDate: timestampSchema,
    proposedRent: positiveUgxAmountSchema.optional(),
    proposedEscalationPercent: percentageSchema.default(0),
    /** The length of the renewed term, in months. */
    termMonths: z.number().int().min(1).max(120).default(12),
    /**
     * The moment the proposal is measured from.
     *
     * A rule that reads the clock cannot be tested — it passes on one call
     * and fails on the next — so the moment is passed in instead. The caller
     * that has one (the backend always does) says which moment it means.
     */
    now: timestampSchema.optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .refine((value) => value.proposedEndDate > (value.now ?? Date.now()), {
    message: 'The renewed lease must end in the future',
    path: ['proposedEndDate'],
  });

export type ProposeRenewalInput = z.infer<typeof proposeRenewalSchema>;

/** Answer a proposed renewal. */
export const respondToRenewalSchema = z.object({
  renewalId: idSchema,
  response: z.enum(['accepted', 'declined']),
  notes: z.string().trim().max(1000).optional(),
});

export type RespondToRenewalInput = z.infer<typeof respondToRenewalSchema>;

/** End a lease early. */
export const terminateLeaseSchema = z
  .object({
    leaseId: idSchema,
    reason: shortTextSchema,
    /** When the tenancy ends. */
    effectiveAt: timestampSchema.optional(),
    /** Give back the deposit as part of ending the tenancy. */
    settleDeposit: z.boolean().default(false),
    depositDeductions: z.array(depositDeductionSchema).default([]),
    refundAmount: ugxAmountSchema.optional(),
  })
  .refine(
    (value) =>
      !value.settleDeposit ||
      value.depositDeductions.reduce((total, deduction) => total + deduction.amount, 0) > 0 ||
      value.refundAmount !== undefined,
    {
      message: 'Say what the deposit is being kept for, or how much to return',
      path: ['depositDeductions'],
    },
  );

export type TerminateLeaseInput = z.infer<typeof terminateLeaseSchema>;

/** Record that a landlord owns a property. */
export const recordPropertyOwnershipSchema = z.object({
  propertyId: idSchema,
  landlordId: idSchema,
  ownershipType: z.enum(['freehold', 'leasehold', 'rental', 'other']).default('freehold'),
  /** The owner's share of the property. */
  sharePercent: percentageSchema.default(100),
  isPrimary: z.boolean().default(false),
  acquiredOn: timestampSchema.optional(),
  notes: z.string().trim().max(1000).optional(),
});

export type RecordPropertyOwnershipInput = z.infer<typeof recordPropertyOwnershipSchema>;

/**
 * Generate a statement for a landlord.
 *
 * The statement covers a period and, optionally, one property. A landlord
 * with several properties can have one statement for all of them.
 */
export const generateLandlordStatementSchema = z
  .object({
    landlordId: idSchema,
    propertyId: idSchema.optional(),
    periodStart: timestampSchema,
    periodEnd: timestampSchema,
    /** The agency's own fee on the rent, as a percentage. */
    managementFeePercent: percentageSchema.default(0),
  })
  .refine((value) => value.periodEnd > value.periodStart, {
    message: 'The statement period must end after it starts',
    path: ['periodEnd'],
  });

export type GenerateLandlordStatementInput = z.infer<typeof generateLandlordStatementSchema>;

/**
 * Schedule a rent reminder.
 *
 * The reminder is written down when it is scheduled, so what the platform
 * meant to tell a tenant is always on record.
 */
export const scheduleReminderSchema = z.object({
  leaseId: idSchema,
  kind: z.enum(['due-soon', 'due-today', 'overdue', 'escalation']),
  channel: z.enum(['email', 'sms', 'in-app']).default('in-app'),
  scheduledFor: timestampSchema,
  message: z.string().trim().min(1).max(1000),
  invoiceId: idSchema.optional(),
});

export type ScheduleReminderInput = z.infer<typeof scheduleReminderSchema>;

/** A period to report on. */
export const reportingPeriodSchema = z
  .object({
    periodStart: timestampSchema,
    periodEnd: timestampSchema,
  })
  .refine((value) => value.periodEnd > value.periodStart, {
    message: 'The period must end after it starts',
    path: ['periodEnd'],
  });

export type ReportingPeriod = z.infer<typeof reportingPeriodSchema>;
