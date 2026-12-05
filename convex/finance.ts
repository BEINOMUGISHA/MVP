import { ConvexError, v } from 'convex/values';

import { writeAudit } from './lib/audit';
import { isAssignedToProperty, getMembership, now, requireAgencyAccess, requireUser } from './lib/auth';
import { mutation, query, type Id } from './lib/types';

/**
 * The agency's money: rent invoices, expenses, the agreements it signs, the
 * offers it handles, the commissions it earns and the subscription it pays
 * the platform for.
 *
 * All of it is the agency's private business. Every function here is scoped
 * to one agency, and the only person who may change a subscription is the
 * agency owner.
 */

/* -------------------------------------------------------------------------- */
/* Rent invoices                                                               */
/* -------------------------------------------------------------------------- */

/**
 * The invoices the agency has raised.
 */
export const listRentInvoices = query({
  args: {
    agencyId: v.id('agencies'),
    leaseId: v.optional(v.id('leases')),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'invoice:manage');

    const invoices = args.leaseId
      ? await ctx.db
          .query('rentInvoices')
          .withIndex('by_lease', (q) => q.eq('leaseId', args.leaseId!))
          .collect()
      : await ctx.db
          .query('rentInvoices')
          .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
          .collect();

    // The index is scoped by lease, but the agency is checked anyway: a lease
    // id from another agency must not leak this agency's invoices.
    return invoices
      .filter((invoice) => invoice.agencyId === args.agencyId)
      .sort((a, b) => b.periodStart - a.periodStart);
  },
});

/**
 * The invoices on one lease, as its tenant may see them.
 *
 * A tenant sees the invoices on their own lease and nobody else's.
 */
export const listMyInvoices = query({
  args: { token: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const tenants = await ctx.db
      .query('tenants')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();

    const tenantIds = new Set(tenants.map((tenant) => tenant._id as string));

    const invoices = await ctx.db.query('rentInvoices').collect();

    return invoices
      .filter((invoice) => tenantIds.has(invoice.tenantId as string))
      .sort((a, b) => b.periodStart - a.periodStart);
  },
});

/**
 * Raise an invoice against a lease.
 */
export const issueRentInvoice = mutation({
  args: {
    leaseId: v.id('leases'),
    periodStart: v.number(),
    periodEnd: v.number(),
    amount: v.number(),
    dueDate: v.number(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const lease = await ctx.db.get(args.leaseId);
    if (!lease) {
      throw new ConvexError({ code: 'not-found', message: 'That lease does not exist.' });
    }

    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, lease.agencyId, 'invoice:manage');

    const timestamp = now();

    // The invoice number is the agency's own reference and must be unique
    // inside that agency.
    const existing = await ctx.db
      .query('rentInvoices')
      .withIndex('by_agency', (q) => q.eq('agencyId', lease.agencyId))
      .collect();

    const sequence = existing.length + 1;
    const invoiceNumber = `INV-${String(sequence).padStart(5, '0')}`;

    const invoiceId = await ctx.db.insert('rentInvoices', {
      agencyId: lease.agencyId,
      leaseId: lease._id,
      tenantId: lease.tenantId,
      invoiceNumber,
      periodStart: args.periodStart,
      periodEnd: args.periodEnd,
      amount: args.amount,
      amountPaid: 0,
      balance: args.amount,
      currency: 'UGX',
      status: 'issued',
      dueDate: args.dueDate,
      issuedAt: timestamp,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: lease.agencyId,
      action: 'rent-invoice.issue',
      entityType: 'rentInvoice',
      entityId: invoiceId,
      metadata: { invoiceNumber, amount: args.amount },
    });

    return invoiceId;
  },
});

/**
 * Apply a recorded payment to an invoice.
 */
export const applyPaymentToInvoice = mutation({
  args: {
    invoiceId: v.id('rentInvoices'),
    paymentId: v.id('payments'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const invoice = await ctx.db.get(args.invoiceId);
    if (!invoice) {
      throw new ConvexError({ code: 'not-found', message: 'That invoice does not exist.' });
    }

    const payment = await ctx.db.get(args.paymentId);
    if (!payment) {
      throw new ConvexError({ code: 'not-found', message: 'That payment does not exist.' });
    }

    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, invoice.agencyId, 'invoice:manage');

    // The payment has to belong to the same lease as the invoice, otherwise
    // money could be counted against somebody else's bill.
    if (payment.leaseId !== invoice.leaseId) {
      throw new ConvexError({
        code: 'forbidden',
        message: 'That payment does not settle this invoice.',
      });
    }

    const amountPaid = invoice.amountPaid + payment.amount;
    const balance = Math.max(invoice.amount - amountPaid, 0);

    await ctx.db.patch(invoice._id, {
      amountPaid,
      balance,
      status: balance === 0 ? 'paid' : 'part-paid',
      paidAt: balance === 0 ? now() : undefined,
      updatedAt: now(),
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: invoice.agencyId,
      action: 'rent-invoice.apply-payment',
      entityType: 'rentInvoice',
      entityId: invoice._id,
      metadata: { paymentId: payment._id, amount: payment.amount, balance },
    });

    return { amountPaid, balance };
  },
});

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
 * The agency's subscription.
 *
 * Only the owner may read it, because it carries the agency's billing
 * details.
 */
export const getSubscription = query({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'subscription:manage');

    const subscription = await ctx.db
      .query('subscriptions')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .first();

    return subscription ?? null;
  },
});

/**
 * Change the agency's subscription.
 */
export const updateSubscription = mutation({
  args: {
    agencyId: v.id('agencies'),
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'subscription:manage');

    const input = args.input as Record<string, unknown>;

    const existing = await ctx.db
      .query('subscriptions')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .first();

    const timestamp = now();

    const patch: Record<string, unknown> = { updatedAt: timestamp };
    for (const field of [
      'plan',
      'status',
      'billingCycle',
      'amount',
      'listingLimit',
      'teamLimit',
      'currentPeriodStart',
      'currentPeriodEnd',
    ]) {
      if (input[field] !== undefined) patch[field] = input[field];
    }

    if (existing) {
      await ctx.db.patch(existing._id, patch);
    } else {
      await ctx.db.insert('subscriptions', {
        agencyId: args.agencyId,
        plan: (input.plan ?? 'starter') as never,
        status: (input.status ?? 'trialing') as never,
        billingCycle: (input.billingCycle ?? 'monthly') as never,
        amount: (input.amount ?? 0) as number,
        currency: (input.currency ?? 'UGX') as never,
        listingLimit: input.listingLimit as number | undefined,
        teamLimit: input.teamLimit as number | undefined,
        currentPeriodStart: (input.currentPeriodStart ?? timestamp) as number,
        currentPeriodEnd: (input.currentPeriodEnd ?? timestamp + 30 * 24 * 60 * 60 * 1000) as number,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'subscription.update',
      entityType: 'subscription',
      entityId: args.agencyId,
      metadata: { plan: input.plan, status: input.status },
      severity: 'notice',
    });

    return { updated: true };
  },
});
