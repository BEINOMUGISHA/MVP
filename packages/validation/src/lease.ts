/**
 * Lease, payment and maintenance schemas.
 */
import { z } from 'zod';

import { PAYMENT_PERIODS } from '@webinfo-net/shared';

import {
  idSchema,
  positiveUgxAmountSchema,
  shortTextSchema,
  timestampSchema,
  ugxAmountSchema,
} from './common.js';

/** Create a lease between an agency and a tenant. */
export const createLeaseSchema = z
  .object({
    agencyId: idSchema,
    propertyId: idSchema,
    tenantId: idSchema,
    rentAmount: positiveUgxAmountSchema,
    paymentPeriod: z.enum(PAYMENT_PERIODS).default('monthly'),
    securityDeposit: ugxAmountSchema.default(0),
    startDate: timestampSchema,
    endDate: timestampSchema,
    escalationPercent: z.number().min(0).max(100).default(0),
  })
  .refine((value) => value.endDate > value.startDate, {
    message: 'The lease must end after it starts',
    path: ['endDate'],
  });

export type CreateLeaseInput = z.infer<typeof createLeaseSchema>;

/** Renew an existing lease. */
export const renewLeaseSchema = z.object({
  leaseId: idSchema,
  endDate: timestampSchema,
  rentAmount: positiveUgxAmountSchema.optional(),
  escalationPercent: z.number().min(0).max(100).optional(),
});

export type RenewLeaseInput = z.infer<typeof renewLeaseSchema>;

/** Record a rent payment. */
export const recordPaymentSchema = z.object({
  leaseId: idSchema,
  amount: positiveUgxAmountSchema,
  periodStart: timestampSchema,
  periodEnd: timestampSchema,
  method: z.enum(['cash', 'bank-transfer', 'mobile-money', 'cheque']),
  reference: z.string().trim().max(120).optional(),
});

export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>;

/** Raise a maintenance request against a managed property. */
export const createMaintenanceRequestSchema = z.object({
  propertyId: idSchema,
  tenantId: idSchema,
  title: shortTextSchema,
  description: z.string().trim().min(10, 'Add a short description of the problem').max(2000),
  category: z.enum(['plumbing', 'electrical', 'structural', 'appliance', 'pest-control', 'other']),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
});

export type CreateMaintenanceRequestInput = z.infer<typeof createMaintenanceRequestSchema>;

/** Update the status of a maintenance request. */
export const updateMaintenanceRequestSchema = z.object({
  requestId: idSchema,
  status: z.enum(['open', 'in-progress', 'resolved', 'cancelled']),
  estimatedCost: ugxAmountSchema.optional(),
});

export type UpdateMaintenanceRequestInput = z.infer<typeof updateMaintenanceRequestSchema>;
