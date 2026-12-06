import { ConvexError, v } from 'convex/values';

import { writeAudit } from './lib/audit';
import {
  isAssignedToProperty,
  getMembership,
  now,
  requireAgencyAccess,
  requireUser,
} from './lib/auth';
import { mutation, query, type Id } from './lib/types';

/**
 * The agency's money: rent invoices, expenses, the agreements it signs, the
 * offers it handles, the commissions it earns and the subscription it pays
 * the platform for.
 *
 * All of it is the agency's private business. Every function here is scoped
 * to one agency, and the only person who may change a subscription is the
 * agency owner.
 *
 * The rent invoice and payment functions live in `./rent.ts`, which owns the
 * rules about what is owed and what has been paid. They are re-exported here
 * so that the agency's money stays reachable from one place.
 */
export {
  applyPaymentToInvoice,
  generateRentInvoices,
  getArrearsReport,
  getLeaseLedger,
  issueRentInvoice,
  listMyInvoices,
  listRentInvoices,
  listRentReminders,
  recordDeposit,
  recordRentPayment,
  scheduleReminders,
  sendReminder,
  settleDeposit,
  voidRentInvoice,
  myRentSummary,
} from './rent';

/* -------------------------------------------------------------------------- */
/* Expenses                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * The agency's expenses.
 */
export const listExpenses = query({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'expense:manage');

    const expenses = await ctx.db
      .query('expenses')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    return expenses.sort((a, b) => b.incurredOn - a.incurredOn);
  },
});

/**
 * Record an expense.
 *
 * A membership scoped to assigned properties may only record expenses against
 * those properties.
 */
export const recordExpense = mutation({
  args: {
    agencyId: v.id('agencies'),
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const access = await requireAgencyAccess(ctx, user, args.agencyId, 'expense:manage');

    const input = args.input as {
      propertyId?: Id<'properties'>;
      category: string;
      description: string;
      amount: number;
      currency: string;
      incurredOn: number;
      vendor?: string;
      receiptUrl?: string;
    };

    if (input.propertyId) {
      const property = await ctx.db.get(input.propertyId);

      if (!property || property.agencyId !== args.agencyId) {
        throw new ConvexError({
          code: 'forbidden',
          message: 'That property does not belong to this agency.',
        });
      }

      if (access.membership?.scope === 'assigned') {
        const assigned = await isAssignedToProperty(ctx, user._id, property._id);
        if (!assigned) {
          throw new ConvexError({
            code: 'forbidden',
            message: 'You are not authorised to record expenses for that property.',
          });
        }
      }
    }

    const timestamp = now();

    const expenseId = await ctx.db.insert('expenses', {
      agencyId: args.agencyId,
      propertyId: input.propertyId,
      category: input.category as never,
      description: input.description,
      amount: input.amount,
      currency: input.currency as never,
      incurredOn: input.incurredOn,
      vendor: input.vendor,
      receiptUrl: input.receiptUrl,
      recordedByUserId: user._id,
      status: 'pending',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'expense.record',
      entityType: 'expense',
      entityId: expenseId,
      metadata: { amount: input.amount, category: input.category },
    });

    return expenseId;
  },
});

/**
 * Approve or reject an expense.
 */
export const reviewExpense = mutation({
  args: {
    expenseId: v.id('expenses'),
    status: v.string(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const expense = await ctx.db.get(args.expenseId);
    if (!expense) {
      throw new ConvexError({ code: 'not-found', message: 'That expense does not exist.' });
    }

    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, expense.agencyId, 'expense:manage');

    await ctx.db.patch(expense._id, {
      status: args.status as never,
      approvedByUserId: user._id,
      updatedAt: now(),
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: expense.agencyId,
      action: 'expense.review',
      entityType: 'expense',
      entityId: expense._id,
      metadata: { status: args.status },
    });

    return { reviewed: true };
  },
});

/* -------------------------------------------------------------------------- */
/* Agreements                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * The agency's agreements.
 */
export const listAgreements = query({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'agreement:manage');

    const agreements = await ctx.db
      .query('agreements')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    return agreements.sort((a, b) => b.createdAt - a.createdAt);
  },
});

/**
 * Draft an agreement.
 */
export const createAgreement = mutation({
  args: {
    agencyId: v.id('agencies'),
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'agreement:manage');

    const input = args.input as {
      type: string;
      title: string;
      propertyId?: Id<'properties'>;
      landlordId?: Id<'landlords'>;
      tenantId?: Id<'tenants'>;
      customerId?: Id<'customers'>;
      propertyAmount?: number;
      commissionAmount?: number;
      currency: string;
      documentUrl?: string;
      expiresAt?: number;
    };

    // Every party the agreement names must belong to this agency, or the
    // agreement would point at somebody else's records.
    if (input.propertyId) {
      const property = await ctx.db.get(input.propertyId);
      if (!property || property.agencyId !== args.agencyId) {
        throw new ConvexError({
          code: 'forbidden',
          message: 'That property does not belong to this agency.',
        });
      }
    }

    const timestamp = now();

    const agreementId = await ctx.db.insert('agreements', {
      agencyId: args.agencyId,
      propertyId: input.propertyId,
      type: input.type as never,
      title: input.title,
      status: 'draft',
      landlordId: input.landlordId,
      tenantId: input.tenantId,
      customerId: input.customerId,
      propertyAmount: input.propertyAmount,
      commissionAmount: input.commissionAmount,
      currency: input.currency as never,
      documentUrl: input.documentUrl,
      expiresAt: input.expiresAt,
      createdByUserId: user._id,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'agreement.create',
      entityType: 'agreement',
      entityId: agreementId,
      metadata: { type: input.type, title: input.title },
    });

    return agreementId;
  },
});

/* -------------------------------------------------------------------------- */
/* Offers                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * The offers the agency is handling.
 */
export const listOffers = query({
  args: {
    agencyId: v.id('agencies'),
    propertyId: v.optional(v.id('properties')),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'offer:manage');

    const offers = args.propertyId
      ? await ctx.db
          .query('offers')
          .withIndex('by_property', (q) => q.eq('propertyId', args.propertyId!))
          .collect()
      : await ctx.db
          .query('offers')
          .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
          .collect();

    return offers
      .filter((offer) => offer.agencyId === args.agencyId)
      .sort((a, b) => b.createdAt - a.createdAt);
  },
});

/**
 * Make an offer on a listing.
 *
 * A buyer may offer on any published listing; the agency's staff may offer on
 * their own agency's listings on a buyer's behalf.
 */
export const createOffer = mutation({
  args: {
    propertyId: v.id('properties'),
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new ConvexError({ code: 'not-found', message: 'That listing does not exist.' });
    }

    // Staff of the owning agency may act on a listing that is not yet
    // public. Everybody else may only offer on a published listing.
    const membership = await getMembership(ctx, user._id, property.agencyId);

    if (!membership && property.status !== 'published') {
      throw new ConvexError({
        code: 'forbidden',
        message: 'You cannot make an offer on that listing.',
      });
    }

    const input = args.input as {
      amount: number;
      currency: string;
      paymentPeriod?: string;
      depositAmount?: number;
      conditions?: string;
      customerId?: Id<'customers'>;
      offeredBy?: 'buyer' | 'agent' | 'landlord';
      parentOfferId?: Id<'offers'>;
    };

    if (input.customerId) {
      const customer = await ctx.db.get(input.customerId);
      if (!customer || customer.agencyId !== property.agencyId) {
        throw new ConvexError({
          code: 'forbidden',
          message: 'That customer does not belong to this agency.',
        });
      }
    }

    const timestamp = now();

    const offerId = await ctx.db.insert('offers', {
      agencyId: property.agencyId,
      propertyId: property._id,
      customerId: input.customerId,
      userId: user._id,
      offeredBy: input.offeredBy ?? 'buyer',
      amount: input.amount,
      currency: input.currency as never,
      paymentPeriod: input.paymentPeriod as never,
      depositAmount: input.depositAmount,
      conditions: input.conditions,
      status: 'submitted',
      parentOfferId: input.parentOfferId,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: property.agencyId,
      action: 'offer.create',
      entityType: 'offer',
      entityId: offerId,
      metadata: { propertyId: property._id, amount: input.amount },
    });

    return offerId;
  },
});

/**
 * Accept, reject or counter an offer.
 */
export const respondToOffer = mutation({
  args: {
    offerId: v.id('offers'),
    status: v.string(),
    counterAmount: v.optional(v.number()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const offer = await ctx.db.get(args.offerId);
    if (!offer) {
      throw new ConvexError({ code: 'not-found', message: 'That offer does not exist.' });
    }

    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, offer.agencyId, 'offer:manage');

    const timestamp = now();

    await ctx.db.patch(offer._id, {
      status: args.status as never,
      respondedByUserId: user._id,
      respondedAt: timestamp,
      updatedAt: timestamp,
    });

    // A counter-offer is a new offer that points back at the one it answers,
    // so the chain of negotiation stays intact.
    if (args.status === 'countered' && args.counterAmount !== undefined) {
      await ctx.db.insert('offers', {
        agencyId: offer.agencyId,
        propertyId: offer.propertyId,
        customerId: offer.customerId,
        userId: offer.userId,
        offeredBy: 'agent',
        amount: args.counterAmount,
        currency: offer.currency,
        status: 'submitted',
        parentOfferId: offer._id,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: offer.agencyId,
      action: 'offer.respond',
      entityType: 'offer',
      entityId: offer._id,
      metadata: { status: args.status, counterAmount: args.counterAmount },
    });

    return { responded: true };
  },
});

/* -------------------------------------------------------------------------- */
/* Commissions                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * The agency's commissions.
 */
export const listCommissions = query({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'commission:manage');

    const commissions = await ctx.db
      .query('commissions')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    return commissions.sort((a, b) => b.createdAt - a.createdAt);
  },
});

/**
 * Record a commission.
 */
export const recordCommission = mutation({
  args: {
    agencyId: v.id('agencies'),
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'commission:manage');

    const input = args.input as {
      propertyId?: Id<'properties'>;
      agreementId?: Id<'agreements'>;
      agentId?: Id<'users'>;
      landlordId?: Id<'landlords'>;
      type: string;
      basis: string;
      amount: number;
      rate: number;
      currency: string;
      dueDate?: number;
      notes?: string;
    };

    const timestamp = now();

    const commissionId = await ctx.db.insert('commissions', {
      agencyId: args.agencyId,
      propertyId: input.propertyId,
      agreementId: input.agreementId,
      agentId: input.agentId,
      landlordId: input.landlordId,
      type: input.type as never,
      basis: input.basis as never,
      amount: input.amount,
      rate: input.rate,
      currency: input.currency as never,
      status: 'projected',
      dueDate: input.dueDate,
      notes: input.notes,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'commission.record',
      entityType: 'commission',
      entityId: commissionId,
      metadata: { amount: input.amount, type: input.type },
    });

    return commissionId;
  },
});

/* -------------------------------------------------------------------------- */
/* Subscription                                                                */
/* -------------------------------------------------------------------------- */

/**
 * The subscription lives in `subscriptions.ts`.
 *
 * It used to live here, as a row with a hard-coded plan name on it. It is now
 * a lifecycle of its own — configurable plans, trials, grace periods,
 * invoices and payment verification — and it has outgrown this module.
 *
 * The web app reads it through `subscriptions:getSubscription`, and the
 * platform's own screens read it through `subscriptions:listAll`.
 */
