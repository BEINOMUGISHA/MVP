import { ConvexError, v } from 'convex/values';

import { renewalTerms, settleDeposit as settleDepositLedger } from '@webinfo-net/business-logic';

import { writeAudit } from './lib/audit';
import { isAssignedToProperty, now, requireAgencyAccess, requireUser } from './lib/auth';
import { notify } from './lib/notifications';
import { requireLeaseAccess, requireLeasePropertyAccess, scheduleFor } from './lib/tenancy';
import { mutation, query, type Id } from './lib/types';
import { isScheduledRun, platformActorId } from './lib/sweeps';

/**
 * Leases: the agreement between a tenant and a landlord, and everything that
 * happens to it — signing it, renewing it and ending it.
 *
 * A lease is only ever a draft until somebody activates it, and it is never
 * deleted. A tenancy that has ended is kept, because the record of who lived
 * in a property and when is part of the property's history.
 */

/* -------------------------------------------------------------------------- */
/* Reading leases                                                               */
/* -------------------------------------------------------------------------- */

/**
 * The agency's leases.
 */
export const listLeases = query({
  args: {
    agencyId: v.id('agencies'),
    propertyId: v.optional(v.id('properties')),
    status: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const access = await requireAgencyAccess(ctx, user, args.agencyId, 'lease:manage');

    const leases = args.propertyId
      ? await ctx.db
          .query('leases')
          .withIndex('by_property', (q) => q.eq('propertyId', args.propertyId!))
          .collect()
      : await ctx.db
          .query('leases')
          .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
          .collect();

    const scoped = leases.filter(
      (lease) => lease.agencyId === args.agencyId && (!args.status || lease.status === args.status),
    );

    if (access.membership?.scope !== 'assigned') {
      return scoped.sort((a, b) => b.startDate - a.startDate);
    }

    const allowed: Id<'leases'>[] = [];
    for (const lease of scoped) {
      if (await isAssignedToProperty(ctx, user._id, lease.propertyId)) allowed.push(lease._id);
    }

    return scoped
      .filter((lease) => allowed.includes(lease._id))
      .sort((a, b) => b.startDate - a.startDate);
  },
});

/**
 * One lease, with its rent schedule.
 */
export const getLease = query({
  args: {
    leaseId: v.id('leases'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const { lease } = await requireLeaseAccess(ctx, user, args.leaseId, 'lease:manage');

    const schedule = await scheduleFor(ctx, lease);

    const renewals = await ctx.db
      .query('leaseRenewals')
      .withIndex('by_lease', (q) => q.eq('leaseId', lease._id))
      .collect();

    return { lease, schedule, renewals: renewals.sort((a, b) => b.createdAt - a.createdAt) };
  },
});

/**
 * The leases that are close to their end date.
 *
 * These are the ones the agency needs to talk to a tenant about before the
 * tenancy lapses.
 */
export const listExpiringLeases = query({
  args: {
    agencyId: v.id('agencies'),
    withinDays: v.optional(v.number()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'lease:manage');

    const withinDays = args.withinDays ?? 60;
    const timestamp = now();
    const horizon = timestamp + withinDays * 24 * 60 * 60 * 1000;

    const leases = await ctx.db
      .query('leases')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    return leases
      .filter(
        (lease) =>
          lease.agencyId === args.agencyId &&
          lease.status === 'active' &&
          lease.endDate > timestamp &&
          lease.endDate <= horizon,
      )
      .sort((a, b) => a.endDate - b.endDate);
  },
});

/* -------------------------------------------------------------------------- */
/* Writing leases                                                               */
/* -------------------------------------------------------------------------- */

/**
 * Create a lease.
 *
 * The lease is created as a draft, together with the rent schedule that says
 * how it is charged and the deposit that is owed. Nothing is billed and
 * nobody is billed until the lease is activated.
 */
export const createLease = mutation({
  args: {
    agencyId: v.id('agencies'),
    propertyId: v.id('properties'),
    tenantId: v.id('tenants'),
    rentAmount: v.number(),
    paymentPeriod: v.optional(
      v.union(
        v.literal('monthly'),
        v.literal('quarterly'),
        v.literal('semi-annual'),
        v.literal('annual'),
      ),
    ),
    securityDeposit: v.optional(v.number()),
    startDate: v.number(),
    endDate: v.number(),
    escalationPercent: v.optional(v.number()),
    dueDayOfMonth: v.optional(v.number()),
    gracePeriodDays: v.optional(v.number()),
    lateFeeType: v.optional(v.union(v.literal('none'), v.literal('percent'), v.literal('flat'))),
    lateFeeValue: v.optional(v.number()),
    currency: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const access = await requireAgencyAccess(ctx, user, args.agencyId, 'lease:manage');

    const property = await ctx.db.get(args.propertyId);
    if (!property || property.agencyId !== args.agencyId) {
      throw new ConvexError({
        code: 'forbidden',
        message: 'That property does not belong to this agency.',
      });
    }

    const tenant = await ctx.db.get(args.tenantId);
    if (!tenant || tenant.agencyId !== args.agencyId) {
      throw new ConvexError({
        code: 'forbidden',
        message: 'That tenant does not belong to this agency.',
      });
    }

    if (args.endDate <= args.startDate) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'The lease must end after it starts.',
      });
    }

    if (args.rentAmount <= 0) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'The rent must be greater than zero.',
      });
    }

    if (access.membership?.scope === 'assigned') {
      const assigned = await isAssignedToProperty(ctx, user._id, property._id);
      if (!assigned) {
        throw new ConvexError({
          code: 'forbidden',
          message: 'You are not authorised to manage that property.',
        });
      }
    }

    // A property may only have one live lease at a time.
    const existing = await ctx.db
      .query('leases')
      .withIndex('by_property', (q) => q.eq('propertyId', args.propertyId))
      .collect();

    const clashing = existing.find(
      (lease) => lease.status === 'active' || lease.status === 'draft',
    );

    if (clashing) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'That property already has a lease on it.',
      });
    }

    const timestamp = now();
    const securityDeposit = args.securityDeposit ?? 0;

    const leaseId = await ctx.db.insert('leases', {
      agencyId: args.agencyId,
      propertyId: args.propertyId,
      tenantId: args.tenantId,
      rentAmount: args.rentAmount,
      paymentPeriod: args.paymentPeriod ?? 'monthly',
      securityDeposit,
      startDate: args.startDate,
      endDate: args.endDate,
      escalationPercent: args.escalationPercent ?? 0,
      status: 'draft',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    // The schedule is written with the lease so that the terms of collection
    // are never separated from the agreement they belong to.
    await ctx.db.insert('rentSchedules', {
      agencyId: args.agencyId,
      leaseId,
      amount: args.rentAmount,
      currency: (args.currency ?? 'UGX') as never,
      frequency: (args.paymentPeriod ?? 'monthly') as never,
      dueDayOfMonth: args.dueDayOfMonth ?? 1,
      gracePeriodDays: args.gracePeriodDays ?? 0,
      lateFeeType: args.lateFeeType ?? 'none',
      lateFeeValue: args.lateFeeValue ?? 0,
      startsOn: args.startDate,
      isActive: true,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    if (securityDeposit > 0) {
      await ctx.db.insert('deposits', {
        agencyId: args.agencyId,
        leaseId,
        tenantId: args.tenantId,
        amount: securityDeposit,
        amountHeld: 0,
        amountDeducted: 0,
        amountRefunded: 0,
        currency: (args.currency ?? 'UGX') as never,
        status: 'owed',
        deductions: [],
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'lease.create',
      entityType: 'lease',
      entityId: leaseId,
      metadata: {
        propertyId: args.propertyId,
        tenantId: args.tenantId,
        rentAmount: args.rentAmount,
        startDate: args.startDate,
        endDate: args.endDate,
      },
      severity: 'notice',
    });

    return leaseId;
  },
});

/**
 * Sign a lease.
 *
 * Activating a lease makes it real: the tenancy begins, the tenant becomes
 * active, and the landlord is told that the property is let.
 */
export const activateLease = mutation({
  args: {
    leaseId: v.id('leases'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const { lease, access } = await requireLeaseAccess(ctx, user, args.leaseId, 'lease:manage');
    await requireLeasePropertyAccess(ctx, user._id, access, lease);

    if (lease.status !== 'draft') {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'Only a draft lease can be signed.',
      });
    }

    const timestamp = now();

    await ctx.db.patch(lease._id, { status: 'active', updatedAt: timestamp });

    const tenant = await ctx.db.get(lease.tenantId);
    if (tenant) {
      await ctx.db.patch(tenant._id, { status: 'active', updatedAt: timestamp });

      if (tenant.userId) {
        await notify(ctx, {
          userId: tenant.userId,
          agencyId: lease.agencyId,
          type: 'lease',
          title: 'Your lease is signed',
          body: `Your tenancy starts on ${new Date(lease.startDate).toLocaleDateString('en-GB')}. Rent is UGX ${lease.rentAmount.toLocaleString('en-UG')}.`,
          href: '/dashboard/leases',
        });
      }
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: lease.agencyId,
      action: 'lease.activate',
      entityType: 'lease',
      entityId: lease._id,
      metadata: { startDate: lease.startDate, endDate: lease.endDate },
      severity: 'notice',
    });

    return { activated: true };
  },
});

/**
 * Change the terms on which a lease is charged.
 *
 * The old schedule is closed off and a new one takes its place, so the terms
 * that applied to each period are still on record.
 */
export const setRentSchedule = mutation({
  args: {
    leaseId: v.id('leases'),
    amount: v.number(),
    dueDayOfMonth: v.optional(v.number()),
    gracePeriodDays: v.optional(v.number()),
    lateFeeType: v.optional(v.union(v.literal('none'), v.literal('percent'), v.literal('flat'))),
    lateFeeValue: v.optional(v.number()),
    frequency: v.optional(
      v.union(
        v.literal('monthly'),
        v.literal('quarterly'),
        v.literal('semi-annual'),
        v.literal('annual'),
      ),
    ),
    startsOn: v.optional(v.number()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const { lease, access } = await requireLeaseAccess(ctx, user, args.leaseId, 'lease:manage');
    await requireLeasePropertyAccess(ctx, user._id, access, lease);

    if (lease.status === 'terminated') {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'That lease has been terminated.',
      });
    }

    if (args.amount <= 0) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'The rent must be greater than zero.',
      });
    }

    const timestamp = now();
    const startsOn = args.startsOn ?? timestamp;

    const existing = await ctx.db
      .query('rentSchedules')
      .withIndex('by_lease', (q) => q.eq('leaseId', lease._id))
      .collect();

    for (const schedule of existing) {
      if (!schedule.isActive) continue;
      await ctx.db.patch(schedule._id, {
        isActive: false,
        endsOn: startsOn,
        updatedAt: timestamp,
      });
    }

    const previous = existing.find((schedule) => schedule.isActive);

    const scheduleId = await ctx.db.insert('rentSchedules', {
      agencyId: lease.agencyId,
      leaseId: lease._id,
      amount: args.amount,
      currency: previous?.currency ?? 'UGX',
      frequency: args.frequency ?? previous?.frequency ?? lease.paymentPeriod,
      dueDayOfMonth: args.dueDayOfMonth ?? previous?.dueDayOfMonth ?? 1,
      gracePeriodDays: args.gracePeriodDays ?? previous?.gracePeriodDays ?? 0,
      lateFeeType: args.lateFeeType ?? previous?.lateFeeType ?? 'none',
      lateFeeValue: args.lateFeeValue ?? previous?.lateFeeValue ?? 0,
      startsOn,
      isActive: true,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: lease.agencyId,
      action: 'lease.set-schedule',
      entityType: 'lease',
      entityId: lease._id,
      metadata: {
        amount: args.amount,
        previousAmount: previous?.amount,
        dueDayOfMonth: args.dueDayOfMonth ?? previous?.dueDayOfMonth,
      },
      severity: 'notice',
    });

    return { scheduleId };
  },
});

/* -------------------------------------------------------------------------- */
/* Renewal                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Offer a renewal of a lease.
 *
 * The renewal is offered before it becomes a lease, so the tenant can accept
 * or decline it and the existing lease ends on its own terms either way.
 */
export const proposeRenewal = mutation({
  args: {
    leaseId: v.id('leases'),
    proposedEndDate: v.number(),
    proposedRent: v.optional(v.number()),
    proposedEscalationPercent: v.optional(v.number()),
    termMonths: v.optional(v.number()),
    notes: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const { lease, access } = await requireLeaseAccess(ctx, user, args.leaseId, 'lease:manage');
    await requireLeasePropertyAccess(ctx, user._id, access, lease);

    if (lease.status !== 'active') {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'Only an active lease can be renewed.',
      });
    }

    const timestamp = now();

    if (args.proposedEndDate <= timestamp) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'The renewed lease must end in the future.',
      });
    }

    const escalation = args.proposedEscalationPercent ?? lease.escalationPercent;
    const terms = renewalTerms({
      currentRent: lease.rentAmount,
      escalationPercent: escalation,
      currentEndDate: lease.endDate,
      termMonths: args.termMonths ?? 12,
    });

    const proposedRent = args.proposedRent ?? terms.rent;

    // There is only ever one live offer on a lease.
    const existing = await ctx.db
      .query('leaseRenewals')
      .withIndex('by_lease', (q) => q.eq('leaseId', lease._id))
      .collect();

    for (const renewal of existing) {
      if (renewal.status === 'proposed') {
        await ctx.db.patch(renewal._id, { status: 'withdrawn', updatedAt: timestamp });
      }
    }

    const renewalId = await ctx.db.insert('leaseRenewals', {
      agencyId: lease.agencyId,
      leaseId: lease._id,
      tenantId: lease.tenantId,
      proposedEndDate: args.proposedEndDate,
      proposedRent,
      proposedEscalationPercent: escalation,
      status: 'proposed',
      proposedByUserId: user._id,
      notes: args.notes,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    const tenant = await ctx.db.get(lease.tenantId);
    if (tenant?.userId) {
      await notify(ctx, {
        userId: tenant.userId,
        agencyId: lease.agencyId,
        type: 'lease',
        title: 'Your lease can be renewed',
        body: `Your tenancy can run on to ${new Date(args.proposedEndDate).toLocaleDateString('en-GB')} at UGX ${proposedRent.toLocaleString('en-UG')}.`,
        href: '/dashboard/leases',
      });
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: lease.agencyId,
      action: 'lease.propose-renewal',
      entityType: 'leaseRenewal',
      entityId: renewalId,
      metadata: { proposedRent, proposedEndDate: args.proposedEndDate },
      severity: 'notice',
    });

    return { renewalId, proposedRent };
  },
});

/**
 * Answer a renewal.
 *
 * Accepting a renewal creates the new lease, which runs straight on from the
 * old one, and closes the old lease off. Declining leaves the old lease to
 * end on its own terms.
 */
export const respondToRenewal = mutation({
  args: {
    renewalId: v.id('leaseRenewals'),
    response: v.union(v.literal('accepted'), v.literal('declined')),
    notes: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const renewal = await ctx.db.get(args.renewalId);
    if (!renewal) {
      throw new ConvexError({ code: 'not-found', message: 'That renewal does not exist.' });
    }

    if (renewal.status !== 'proposed') {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'That renewal has already been answered.',
      });
    }

    const user = await requireUser(ctx, args.token);
    const lease = await ctx.db.get(renewal.leaseId);
    if (!lease) {
      throw new ConvexError({ code: 'not-found', message: 'That lease does not exist.' });
    }

    // A tenant may answer their own renewal; anybody else needs to be staff
    // of the agency that owns the lease.
    const tenant = await ctx.db.get(renewal.tenantId);
    const isTheTenant = tenant?.userId === user._id;

    if (!isTheTenant) {
      await requireAgencyAccess(ctx, user, renewal.agencyId, 'lease:manage');
    }

    const timestamp = now();

    await ctx.db.patch(renewal._id, {
      status: args.response,
      respondedAt: timestamp,
      notes: args.notes ?? renewal.notes,
      updatedAt: timestamp,
    });

    if (args.response === 'declined') {
      await writeAudit(ctx, {
        actorUserId: user._id,
        agencyId: renewal.agencyId,
        action: 'lease.decline-renewal',
        entityType: 'leaseRenewal',
        entityId: renewal._id,
        metadata: { leaseId: renewal.leaseId },
        severity: 'notice',
      });

      return { declined: true, newLeaseId: null };
    }

    // The renewed lease runs on from the old one, so there is no gap.
    const newLeaseId = await ctx.db.insert('leases', {
      agencyId: lease.agencyId,
      propertyId: lease.propertyId,
      tenantId: lease.tenantId,
      rentAmount: renewal.proposedRent,
      paymentPeriod: lease.paymentPeriod,
      securityDeposit: lease.securityDeposit,
      startDate: lease.endDate,
      endDate: renewal.proposedEndDate,
      escalationPercent: renewal.proposedEscalationPercent,
      status: 'active',
      renewedFromLeaseId: lease._id,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await ctx.db.patch(lease._id, {
      status: 'expired',
      renewedToLeaseId: newLeaseId,
      updatedAt: timestamp,
    });

    await ctx.db.patch(renewal._id, { newLeaseId, updatedAt: timestamp });

    await ctx.db.insert('rentSchedules', {
      agencyId: lease.agencyId,
      leaseId: newLeaseId,
      amount: renewal.proposedRent,
      currency: 'UGX',
      frequency: lease.paymentPeriod,
      dueDayOfMonth: 1,
      gracePeriodDays: 0,
      lateFeeType: 'none',
      lateFeeValue: 0,
      startsOn: lease.endDate,
      isActive: true,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: lease.agencyId,
      action: 'lease.accept-renewal',
      entityType: 'leaseRenewal',
      entityId: renewal._id,
      metadata: { newLeaseId, proposedRent: renewal.proposedRent },
      severity: 'notice',
    });

    return { declined: false, newLeaseId };
  },
});

/* -------------------------------------------------------------------------- */
/* Ending a tenancy                                                             */
/* -------------------------------------------------------------------------- */

/**
 * End a lease early.
 *
 * The lease is marked terminated, the tenant is told they have moved out, and
 * the deposit may be settled in the same step.
 */
export const terminateLease = mutation({
  args: {
    leaseId: v.id('leases'),
    reason: v.string(),
    effectiveAt: v.optional(v.number()),
    settleDeposit: v.optional(v.boolean()),
    depositDeductions: v.optional(
      v.array(
        v.object({
          /** Why the money was taken. */
          reason: v.string(),
          /** How much was taken, in shillings. */
          amount: v.number(),
        }),
      ),
    ),
    refundAmount: v.optional(v.number()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const { lease, access } = await requireLeaseAccess(ctx, user, args.leaseId, 'lease:manage');
    await requireLeasePropertyAccess(ctx, user._id, access, lease);

    if (lease.status === 'terminated') {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'That lease has already been ended.',
      });
    }

    const timestamp = now();
    const effectiveAt = args.effectiveAt ?? timestamp;

    await ctx.db.patch(lease._id, {
      status: 'terminated',
      terminatedAt: timestamp,
      terminationReason: args.reason,
      endDate: Math.min(lease.endDate, effectiveAt),
      updatedAt: timestamp,
    });

    const tenant = await ctx.db.get(lease.tenantId);
    if (tenant) {
      await ctx.db.patch(tenant._id, { status: 'moved-out', updatedAt: timestamp });

      if (tenant.userId) {
        await notify(ctx, {
          userId: tenant.userId,
          agencyId: lease.agencyId,
          type: 'lease',
          title: 'Your tenancy has ended',
          body: `Your tenancy ended on ${new Date(effectiveAt).toLocaleDateString('en-GB')}. Reason: ${args.reason}.`,
          href: '/dashboard/leases',
        });
      }
    }

    // The deposit may be settled as part of ending the tenancy, so that the
    // money is not left hanging once the tenant has gone.
    let depositResult: { amountDeducted: number; amountRefunded: number } | null = null;

    if (args.settleDeposit) {
      const deposit = await ctx.db
        .query('deposits')
        .withIndex('by_lease', (q) => q.eq('leaseId', lease._id))
        .first();

      if (deposit) {
        const deductions = args.depositDeductions ?? [];
        const claimed = deductions.reduce((total, d) => total + (d?.amount ?? 0), 0);
        const available = Math.max(0, deposit.amountHeld - deposit.amountDeducted);

        if (claimed > available) {
          throw new ConvexError({
            code: 'invalid-argument',
            message: 'The deductions are more than the deposit that is held.',
          });
        }

        // The deposit rules are the shared ones, so a tenancy that ends with a
        // deposit settled reads the same as one settled from the ledger.
        const settled = settleDepositLedger(
          {
            amount: deposit.amount,
            amountHeld: deposit.amountHeld,
            amountDeducted: deposit.amountDeducted,
            amountRefunded: deposit.amountRefunded,
            status: deposit.status,
          },
          deductions,
          args.refundAmount,
        );

        await ctx.db.patch(deposit._id, {
          amountDeducted: settled.amountDeducted,
          amountRefunded: settled.amountRefunded,
          status: settled.status,
          deductions: [...deposit.deductions, ...deductions],
          refundedAt: timestamp,
          updatedAt: timestamp,
        });

        depositResult = {
          amountDeducted: settled.amountDeducted,
          amountRefunded: settled.amountRefunded,
        };
      }
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: lease.agencyId,
      action: 'lease.terminate',
      entityType: 'lease',
      entityId: lease._id,
      metadata: { reason: args.reason, effectiveAt, deposit: depositResult },
      severity: 'warning',
    });

    return { terminated: true, deposit: depositResult };
  },
});

/**
 * End the leases that have run out.
 *
 * A lease whose end date has passed is expired, not terminated: the tenancy
 * ran its course rather than being cut short. The tenant is told, so that
 * they are not left believing they still live there.
 */
export const expireLeases = mutation({
  args: {
    agencyId: v.optional(v.id('agencies')),
    token: v.optional(v.string()),
    /**
     * The deployment's sweep secret. The scheduled job has no session, so it
     * holds this instead. It is only accepted when the deployment has a
     * `SWEEP_SECRET` set.
     */
    cronToken: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const scheduled = isScheduledRun(args.cronToken);

    let actorId: Id<'users'>;
    if (scheduled) {
      actorId = await platformActorId(ctx);
    } else {
      if (!args.agencyId) {
        throw new ConvexError({
          code: 'invalid-argument',
          message: 'Name the agency whose leases should be expired.',
        });
      }

      const user = await requireUser(ctx, args.token);
      await requireAgencyAccess(ctx, user, args.agencyId, 'lease:manage');
      actorId = user._id;
    }

    const timestamp = now();

    const leases = scheduled
      ? await ctx.db.query('leases').collect()
      : await ctx.db
          .query('leases')
          .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId!))
          .collect();

    const expired: Id<'leases'>[] = [];

    for (const lease of leases) {
      if (lease.status !== 'active') continue;
      if (lease.endDate > timestamp) continue;

      await ctx.db.patch(lease._id, { status: 'expired', updatedAt: timestamp });
      expired.push(lease._id);

      const tenant = await ctx.db.get(lease.tenantId);
      if (tenant) {
        await ctx.db.patch(tenant._id, { status: 'notice-given', updatedAt: timestamp });

        if (tenant.userId) {
          await notify(ctx, {
            userId: tenant.userId,
            agencyId: lease.agencyId,
            type: 'lease',
            title: 'Your lease has ended',
            body: `Your tenancy ended on ${new Date(lease.endDate).toLocaleDateString('en-GB')}. Contact your agent if you would like to renew it.`,
            href: '/dashboard/leases',
          });
        }
      }
    }

    if (expired.length > 0) {
      await writeAudit(ctx, {
        actorUserId: actorId,
        agencyId: args.agencyId,
        action: 'lease.expire',
        entityType: 'lease',
        entityId: expired[0]!,
        metadata: { count: expired.length, leaseIds: expired },
        severity: 'notice',
      });
    }

    return { expired: expired.length, leaseIds: expired };
  },
});
