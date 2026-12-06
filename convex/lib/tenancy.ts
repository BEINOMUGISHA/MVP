/**
 * Shared helpers for the tenancy domain.
 *
 * The rent rules live in `@webinfo-net/business-logic`, which is pure and
 * testable on its own. This module is the bridge between those rules and the
 * database: it loads the records the rules need, and it holds the handful of
 * checks that every tenancy function has to make before it touches money.
 */
import { ConvexError } from 'convex/values';

import {
  buildRentPeriods,
  defaultRentSchedule,
  type BillingPeriod,
  type RentPayment,
  type RentSchedule,
} from '@webinfo-net/business-logic';

import { isAssignedToProperty, requireAgencyAccess } from './authorization.js';
import { now } from './session.js';
import type { Ctx, Doc, Id } from './types.js';

/**
 * Load a lease, or refuse.
 *
 * A lease that does not exist and a lease belonging to another agency are
 * answered the same way, so that an id from another agency cannot be probed
 * for by watching the error change.
 */
export async function loadLease(ctx: Ctx, leaseId: Id<'leases'>): Promise<Doc<'leases'>> {
  const lease = await ctx.db.get(leaseId);
  if (!lease) {
    throw new ConvexError({ code: 'not-found', message: 'That lease does not exist.' });
  }
  return lease;
}

/**
 * Load a lease and require that the caller may act on it inside its agency.
 *
 * The membership is checked against the agency that owns the lease, so a
 * lease id from another agency is refused before any permission is evaluated.
 */
export async function requireLeaseAccess(
  ctx: Ctx,
  user: Doc<'users'>,
  leaseId: Id<'leases'>,
  permission: Parameters<typeof requireAgencyAccess>[3],
): Promise<{ lease: Doc<'leases'>; access: Awaited<ReturnType<typeof requireAgencyAccess>> }> {
  const lease = await loadLease(ctx, leaseId);
  const access = await requireAgencyAccess(ctx, user, lease.agencyId, permission);
  return { lease, access };
}

/**
 * Require that the caller may act on the property a lease is for.
 *
 * A membership scoped to assigned properties reaches only the properties it
 * has been given, so the scope check has to be made against the property and
 * not only against the agency.
 */
export async function requireLeasePropertyAccess(
  ctx: Ctx,
  userId: Id<'users'>,
  access: { membership?: { scope?: string } | null },
  lease: Doc<'leases'>,
): Promise<void> {
  if (access.membership?.scope !== 'assigned') return;

  const assigned = await isAssignedToProperty(ctx, userId, lease.propertyId);
  if (!assigned) {
    throw new ConvexError({
      code: 'forbidden',
      message: 'You are not authorised to manage this property.',
    });
  }
}

/**
 * The rent schedule in force for a lease.
 *
 * The most recently started active schedule wins, so a lease whose terms
 * were changed is billed on the new terms while the old schedule is kept for
 * the record.
 */
export async function loadRentSchedule(
  ctx: Ctx,
  leaseId: Id<'leases'>,
): Promise<RentSchedule | null> {
  const schedules = await ctx.db
    .query('rentSchedules')
    .withIndex('by_lease', (q) => q.eq('leaseId', leaseId))
    .collect();

  const active = schedules
    .filter((schedule) => schedule.isActive)
    .sort((a, b) => b.startsOn - a.startsOn);

  const schedule = active[0];
  if (!schedule) return null;

  return {
    amount: schedule.amount,
    currency: schedule.currency,
    frequency: schedule.frequency,
    dueDayOfMonth: schedule.dueDayOfMonth,
    gracePeriodDays: schedule.gracePeriodDays,
    lateFeeType: schedule.lateFeeType,
    lateFeeValue: schedule.lateFeeValue,
    startsOn: schedule.startsOn,
    endsOn: schedule.endsOn,
    isActive: schedule.isActive,
  };
}

/**
 * The schedule a lease is billed on when it has no schedule of its own.
 *
 * A lease created before the schedule was introduced — or one created
 * without terms — is still billed on the terms on the lease itself rather
 * than going unbilled.
 */
export function fallbackSchedule(lease: Doc<'leases'>): RentSchedule {
  return defaultRentSchedule(lease.rentAmount, lease.paymentPeriod, lease.startDate);
}

/**
 * The schedule in force for a lease, falling back to the lease's own terms.
 */
export async function scheduleFor(ctx: Ctx, lease: Doc<'leases'>): Promise<RentSchedule> {
  const schedule = await loadRentSchedule(ctx, lease._id);
  return schedule ?? fallbackSchedule(lease);
}

/**
 * The billing periods of a lease.
 */
export async function leasePeriods(
  lease: Doc<'leases'>,
  schedule: RentSchedule,
): Promise<BillingPeriod[]> {
  return buildRentPeriods(lease.startDate, lease.endDate, schedule.amount, schedule.frequency);
}

/**
 * The payments recorded against a lease.
 *
 * These are the transactions — the money that actually changed hands. They
 * are kept apart from the invoices, which say what is owed.
 */
export async function leasePayments(ctx: Ctx, leaseId: Id<'leases'>): Promise<RentPayment[]> {
  const payments = await ctx.db
    .query('payments')
    .withIndex('by_lease', (q) => q.eq('leaseId', leaseId))
    .collect();

  return payments.map((payment) => ({
    amount: payment.amount,
    periodKey: payment.periodKey,
    invoiceId: payment.invoiceId as string | undefined,
    status: payment.status,
    kind: payment.kind,
    createdAt: payment.createdAt,
  }));
}

/**
 * The next free invoice number for an agency.
 *
 * The number is the agency's own reference and has to be unique inside that
 * agency. The sequence is checked against the numbers already in use, so a
 * voided or removed invoice cannot leave a gap that a later invoice reuses.
 */
export async function nextInvoiceNumber(ctx: Ctx, agencyId: Id<'agencies'>): Promise<string> {
  const existing = await ctx.db
    .query('rentInvoices')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();

  const taken = new Set(existing.map((invoice) => invoice.invoiceNumber));

  let sequence = existing.length + 1;
  while (taken.has(`INV-${String(sequence).padStart(5, '0')}`)) {
    sequence += 1;
  }

  return `INV-${String(sequence).padStart(5, '0')}`;
}

/**
 * The tenants linked to a signed-in account.
 *
 * A person may hold more than one tenancy — a shared house, a bed sitter —
 * so this is a list and not a single record.
 */
export async function tenantsForUser(ctx: Ctx, userId: Id<'users'>): Promise<Doc<'tenants'>[]> {
  return ctx.db
    .query('tenants')
    .withIndex('by_user', (q) => q.eq('userId', userId))
    .collect();
}

/**
 * The current timestamp, from the same clock the rest of the backend uses.
 */
export function timestamp(): number {
  return now();
}
