/**
 * Lease, payment and maintenance schemas.
 */
import { z } from 'zod';

import { IN_APP_PAYMENT_METHODS, PAYMENT_PERIODS } from '@webinfo-net/shared';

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
  /** How the money was paid. Every method is one the app takes itself. */
  method: z.enum(IN_APP_PAYMENT_METHODS),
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
  /** Photographs of the fault. */
  photoUrls: z.array(z.string().trim().url('Enter a valid image address')).max(10).default([]),
});

export type CreateMaintenanceRequestInput = z.infer<typeof createMaintenanceRequestSchema>;

/**
 * Update a maintenance request.
 *
 * The estimate and the actual cost are separate: the difference between them
 * is what tells an agency whether its estimates are honest.
 */
export const updateMaintenanceRequestSchema = z.object({
  requestId: idSchema,
  status: z.enum(['open', 'in-progress', 'resolved', 'cancelled']).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  estimatedCost: ugxAmountSchema.optional(),
  actualCost: ugxAmountSchema.optional(),
  assignedToUserId: idSchema.optional(),
  scheduledFor: timestampSchema.optional(),
  photoUrls: z.array(z.string().trim().url('Enter a valid image address')).max(10).optional(),
});

export type UpdateMaintenanceRequestInput = z.infer<typeof updateMaintenanceRequestSchema>;

/**
 * Sign a maintenance job off.
 *
 * The work is only finished when somebody says so, and what it cost is
 * recorded against the property so that the landlord's statement is right.
 */
export const completeMaintenanceSchema = z
  .object({
    requestId: idSchema,
    actualCost: ugxAmountSchema.optional(),
    resolutionNotes: z.string().trim().min(3, 'Say what was done').max(2000),
    photoUrls: z.array(z.string().trim().url('Enter a valid image address')).max(10).default([]),
  })
  .refine((value) => value.actualCost === undefined || value.actualCost >= 0, {
    message: 'The cost cannot be negative',
    path: ['actualCost'],
  });

export type CompleteMaintenanceInput = z.infer<typeof completeMaintenanceSchema>;
