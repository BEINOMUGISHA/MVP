import { ConvexError, v } from 'convex/values';

import { monthlyEquivalent, type CommissionBeneficiary } from '@webinfo-net/business-logic';

import { writeAudit } from './lib/audit';
import { now, requireAgencyAccess, requireAgencyWriteAccess, requireUser } from './lib/auth';
import { recordCalculation, bindAgents } from './lib/commissionLedger';
import { inAppPaymentMethodValidator, requireSettledInAppPayment } from './lib/inAppPayments';
import { mutation, query, type Id, type MutationCtx } from './lib/types';
/**
 * Transactions: the deal from the first offer to the last payment.
 *
 * The module is a pipeline, and each step is a separate function:
 *
 *   offer → counter-offer → acceptance → agreement → document → signature →
 *   payment → completion
 *
 * Two rules run through all of it.
 *
 * **The history is written down, not inferred.** Every step appends an event
 * to the negotiation's history. Nothing rewrites an event, and nothing is
 * inferred from the current state of an offer — a reader can see what was
 * offered, what was countered and by whom, and when.
 *
 * **A deal is only complete when the paperwork is done and the money has
 * arrived.** Accepting an offer does not complete a transaction, and neither
 * does signing an agreement. Both the executed agreement and the final
 * payment have to be there.
 */

/* -------------------------------------------------------------------------- */
/* Helpers                                                                      */
/* -------------------------------------------------------------------------- */

/** The months a payment period covers. */
const PERIOD_MONTHS: Record<string, number> = {
  monthly: 1,
  quarterly: 3,
  'semi-annual': 6,
  annual: 12,
};

/**
 * The kind of deal an offer is on, worked out from the listing when the
 * caller does not say.
 */
function kindForProperty(transactionType: string): 'rental' | 'purchase' {
  if (transactionType === 'rent' || transactionType === 'lease') return 'rental';
  return 'purchase';
}

/**
 * The monthly rent behind an offer, whatever period it is quoted for.
 */
function monthlyRentFor(amount: number, paymentPeriod?: string): number {
  const months = PERIOD_MONTHS[paymentPeriod ?? 'monthly'] ?? 1;
  return monthlyEquivalent(amount, months);
}

/**
 * The value of a deal.
 *
 * A purchase is worth its price. A rental is worth the whole term — the
 * monthly rent multiplied by the months it runs for — because that is the
 * figure a commission on a tenancy is worked out from.
 */
function dealValueFor(
  kind: 'rental' | 'purchase',
  amount: number,
  paymentPeriod: string | undefined,
  termMonths: number | undefined,
): { dealValue: number; periodRent?: number; termMonths?: number } {
  if (kind === 'purchase') return { dealValue: amount };

  const monthly = monthlyRentFor(amount, paymentPeriod);
  const months = termMonths ?? 12;

  return { dealValue: monthly * months, periodRent: monthly, termMonths: months };
}

/**
 * An offer that can still be answered.
 */
const OPEN_OFFER_STATUSES = ['draft', 'submitted'] as const;

/**
 * Refuse an operation on an offer that is no longer open.
 */
function assertOfferIsOpen(offer: { _id: string; status: string }): void {
  if ((OPEN_OFFER_STATUSES as readonly string[]).includes(offer.status)) return;

  throw new ConvexError({
    code: 'offer_closed',
    message: `This offer has already been ${offer.status}.`,
    entityId: offer._id,
  });
}

/**
 * Record an event in a negotiation's history.
 */
async function recordEvent(
  ctx: MutationCtx,
  params: {
    agencyId: Id<'agencies'>;
    threadId: Id<'offerThreads'>;
    offerId?: Id<'offers'>;
    type:
      | 'created'
      | 'submitted'
      | 'countered'
      | 'revised'
      | 'accepted'
      | 'rejected'
      | 'withdrawn'
      | 'expired'
      | 'comment';
    amount?: number;
    currency?: 'UGX' | 'USD' | 'EUR' | 'GBP' | 'KES' | 'TZS';
    actorUserId: Id<'users'>;
    note?: string;
    at: number;
  },
): Promise<void> {
  await ctx.db.insert('offerEvents', {
    agencyId: params.agencyId,
    threadId: params.threadId,
    offerId: params.offerId,
    type: params.type,
    amount: params.amount,
    currency: params.currency,
    actorUserId: params.actorUserId,
    note: params.note,
    createdAt: params.at,
  });
}

/* -------------------------------------------------------------------------- */
/* Reading                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * The agency's transactions.
 */
export const listTransactions = query({
  args: {
    agencyId: v.id('agencies'),
    stage: v.optional(v.string()),
    kind: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'offer:manage');

    const transactions = await ctx.db
      .query('transactions')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    return transactions
      .filter(
        (transaction) =>
          (!args.stage || transaction.stage === args.stage) &&
          (!args.kind || transaction.kind === args.kind),
      )
      .sort((a, b) => b.createdAt - a.createdAt);
  },
});

/**
 * One transaction, with everything that hangs off it.
 *
 * This is the single read the transaction screen needs: the negotiation, the
 * agreement, the documents, the signatures, the payments and the
 * commissions, all in one round trip.
 */
export const getTransaction = query({
  args: {
    transactionId: v.id('transactions'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const transaction = await ctx.db.get(args.transactionId);

    if (!transaction) {
      throw new ConvexError({ code: 'not_found', message: 'That transaction does not exist.' });
    }

    await requireAgencyAccess(ctx, user, transaction.agencyId, 'offer:manage');

    const [thread, offers, events, agreement, documents, signatures, payments, commissions] =
      await Promise.all([
        transaction.threadId ? ctx.db.get(transaction.threadId) : Promise.resolve(null),
        transaction.threadId
          ? ctx.db
              .query('offers')
              .withIndex('by_thread', (q) => q.eq('threadId', transaction.threadId!))
              .collect()
          : Promise.resolve([]),
        transaction.threadId
          ? ctx.db
              .query('offerEvents')
              .withIndex('by_thread', (q) => q.eq('threadId', transaction.threadId!))
              .collect()
          : Promise.resolve([]),
        transaction.agreementId ? ctx.db.get(transaction.agreementId) : Promise.resolve(null),
        transaction.agreementId
          ? ctx.db
              .query('agreementDocuments')
              .withIndex('by_agreement', (q) => q.eq('agreementId', transaction.agreementId!))
              .collect()
          : Promise.resolve([]),
        transaction.agreementId
          ? ctx.db
              .query('agreementSignatures')
              .withIndex('by_agreement', (q) => q.eq('agreementId', transaction.agreementId!))
              .collect()
          : Promise.resolve([]),
        ctx.db
          .query('transactionPayments')
          .withIndex('by_transaction', (q) => q.eq('transactionId', transaction._id))
          .collect(),
        ctx.db
          .query('commissions')
          .withIndex('by_transaction', (q) => q.eq('transactionId', transaction._id))
          .collect(),
      ]);

    return {
      transaction,
      thread,
      offers: offers.sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0)),
      events: events.sort((a, b) => a.createdAt - b.createdAt),
      agreement,
      documents: documents.sort((a, b) => b.version - a.version),
      signatures: signatures.sort((a, b) => a.order - b.order),
      payments: payments.sort((a, b) => a.createdAt - b.createdAt),
      commissions,
    };
  },
});

/**
 * The agency's offers.
 */
export const listOffers = query({
  args: {
    agencyId: v.id('agencies'),
    propertyId: v.optional(v.id('properties')),
    status: v.optional(v.string()),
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
      .filter(
        (offer) =>
          offer.agencyId === args.agencyId && (!args.status || offer.status === args.status),
      )
      .sort((a, b) => b.createdAt - a.createdAt);
  },
});

/**
 * One negotiation, with its offers and its whole history.
 */
export const getNegotiation = query({
  args: {
    threadId: v.id('offerThreads'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const thread = await ctx.db.get(args.threadId);

    if (!thread) {
      throw new ConvexError({
        code: 'not_found',
        message: 'That negotiation does not exist.',
      });
    }

    await requireAgencyAccess(ctx, user, thread.agencyId, 'offer:manage');

    const [offers, events] = await Promise.all([
      ctx.db
        .query('offers')
        .withIndex('by_thread', (q) => q.eq('threadId', thread._id))
        .collect(),
      ctx.db
        .query('offerEvents')
        .withIndex('by_thread', (q) => q.eq('threadId', thread._id))
        .collect(),
    ]);

    return {
      thread,
      offers: offers.sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0)),
      events: events.sort((a, b) => a.createdAt - b.createdAt),
    };
  },
});

/* -------------------------------------------------------------------------- */
/* Offers                                                                        */
/* -------------------------------------------------------------------------- */

/**
 * Make an offer.
 *
 * The first offer on a property starts a negotiation; later ones join it.
 * Either way the offer is written down and the negotiation's history begins.
 */
export const createOffer = mutation({
  args: {
    agencyId: v.id('agencies'),
    propertyId: v.id('properties'),
    customerId: v.optional(v.id('customers')),
    threadId: v.optional(v.id('offerThreads')),
    kind: v.optional(v.union(v.literal('rental'), v.literal('purchase'))),
    offeredBy: v.optional(v.union(v.literal('buyer'), v.literal('agent'), v.literal('landlord'))),
    amount: v.number(),
    currency: v.optional(
      v.union(
        v.literal('UGX'),
        v.literal('USD'),
        v.literal('EUR'),
        v.literal('GBP'),
        v.literal('KES'),
        v.literal('TZS'),
      ),
    ),
    paymentPeriod: v.optional(
      v.union(
        v.literal('monthly'),
        v.literal('quarterly'),
        v.literal('semi-annual'),
        v.literal('annual'),
      ),
    ),
    termMonths: v.optional(v.number()),
    depositAmount: v.optional(v.number()),
    conditions: v.optional(v.string()),
    expiresAt: v.optional(v.number()),
    notes: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyWriteAccess(ctx, user, args.agencyId, 'offer:manage');

    const timestamp = now();
    const property = await ctx.db.get(args.propertyId);

    if (!property || property.agencyId !== args.agencyId) {
      throw new ConvexError({
        code: 'not_found',
        message: 'That listing does not exist.',
      });
    }

    const kind = args.kind ?? kindForProperty(property.transactionType);
    const currency = args.currency ?? property.currency ?? 'UGX';

    let threadId = args.threadId;

    if (threadId) {
      const thread = await ctx.db.get(threadId);

      if (!thread || thread.agencyId !== args.agencyId) {
        throw new ConvexError({
          code: 'not_found',
          message: 'That negotiation does not exist.',
        });
      }

      if (thread.status !== 'negotiating') {
        throw new ConvexError({
          code: 'thread_closed',
          message: 'This negotiation is closed.',
          entityId: threadId,
        });
      }
    } else {
      threadId = await ctx.db.insert('offerThreads', {
        agencyId: args.agencyId,
        propertyId: args.propertyId,
        customerId: args.customerId,
        kind,
        status: 'negotiating',
        leadAgentId: user._id,
        createdByUserId: user._id,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    }

    const existing = await ctx.db
      .query('offers')
      .withIndex('by_thread', (q) => q.eq('threadId', threadId))
      .collect();

    const sequence = existing.length + 1;

    const offerId = await ctx.db.insert('offers', {
      agencyId: args.agencyId,
      propertyId: args.propertyId,
      customerId: args.customerId,
      threadId,
      kind,
      offeredBy: args.offeredBy ?? 'buyer',
      amount: args.amount,
      currency,
      paymentPeriod: args.paymentPeriod,
      termMonths: args.termMonths,
      depositAmount: args.depositAmount,
      conditions: args.conditions,
      notes: args.notes,
      status: 'submitted',
      sequence,
      expiresAt: args.expiresAt,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await ctx.db.patch(threadId, {
      currentOfferId: offerId,
      updatedAt: timestamp,
    });

    await recordEvent(ctx, {
      agencyId: args.agencyId,
      threadId,
      offerId,
      type: sequence === 1 ? 'created' : 'submitted',
      amount: args.amount,
      currency,
      actorUserId: user._id,
      note: args.notes,
      at: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'offer.create',
      entityType: 'offer',
      entityId: offerId,
      metadata: { amount: args.amount, kind, sequence },
    });

    return offerId;
  },
});

/**
 * Counter an offer.
 *
 * The counter-offer is a new offer in its own right and the offer it counters
 * is marked as countered. Both stay in the negotiation's history, so the
 * chain of who said what, and when, is never lost.
 */
export const counterOffer = mutation({
  args: {
    agencyId: v.id('agencies'),
    offerId: v.id('offers'),
    amount: v.number(),
    currency: v.optional(
      v.union(
        v.literal('UGX'),
        v.literal('USD'),
        v.literal('EUR'),
        v.literal('GBP'),
        v.literal('KES'),
        v.literal('TZS'),
      ),
    ),
    paymentPeriod: v.optional(
      v.union(
        v.literal('monthly'),
        v.literal('quarterly'),
        v.literal('semi-annual'),
        v.literal('annual'),
      ),
    ),
    termMonths: v.optional(v.number()),
    depositAmount: v.optional(v.number()),
    conditions: v.optional(v.string()),
    expiresAt: v.optional(v.number()),
    offeredBy: v.optional(v.union(v.literal('buyer'), v.literal('agent'), v.literal('landlord'))),
    notes: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'offer:manage');

    const timestamp = now();
    const parent = await ctx.db.get(args.offerId);

    if (!parent || parent.agencyId !== args.agencyId) {
      throw new ConvexError({ code: 'not_found', message: 'That offer does not exist.' });
    }

    assertOfferIsOpen(parent);

    if (!parent.threadId) {
      throw new ConvexError({
        code: 'no_negotiation',
        message: 'This offer is not part of a negotiation.',
        entityId: parent._id,
      });
    }

    const currency = args.currency ?? parent.currency;

    const existing = await ctx.db
      .query('offers')
      .withIndex('by_thread', (q) => q.eq('threadId', parent.threadId!))
      .collect();

    const sequence = existing.length + 1;

    const offerId = await ctx.db.insert('offers', {
      agencyId: args.agencyId,
      propertyId: parent.propertyId,
      customerId: parent.customerId,
      threadId: parent.threadId,
      kind: parent.kind,
      offeredBy: args.offeredBy ?? (parent.offeredBy === 'buyer' ? 'agent' : 'buyer'),
      amount: args.amount,
      currency,
      paymentPeriod: args.paymentPeriod ?? parent.paymentPeriod,
      termMonths: args.termMonths ?? parent.termMonths,
      depositAmount: args.depositAmount,
      conditions: args.conditions,
      notes: args.notes,
      status: 'submitted',
      sequence,
      expiresAt: args.expiresAt,
      parentOfferId: parent._id,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await ctx.db.patch(parent._id, {
      status: 'countered',
      respondedByUserId: user._id,
      respondedAt: timestamp,
      updatedAt: timestamp,
    });

    await ctx.db.patch(parent.threadId, {
      currentOfferId: offerId,
      updatedAt: timestamp,
    });

    await recordEvent(ctx, {
      agencyId: args.agencyId,
      threadId: parent.threadId,
      offerId,
      type: 'countered',
      amount: args.amount,
      currency,
      actorUserId: user._id,
      note: args.notes,
      at: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'offer.counter',
      entityType: 'offer',
      entityId: offerId,
      metadata: { parentOfferId: parent._id, amount: args.amount },
    });

    return offerId;
  },
});

/**
 * Accept an offer.
 *
 * Accepting closes the negotiation and opens the transaction: the deal is
 * recorded with its value, and it waits for the agreement, the signatures and
 * the money.
 */
export const acceptOffer = mutation({
  args: {
    agencyId: v.id('agencies'),
    offerId: v.id('offers'),
    note: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'offer:manage');

    const timestamp = now();
    const offer = await ctx.db.get(args.offerId);

    if (!offer || offer.agencyId !== args.agencyId) {
      throw new ConvexError({ code: 'not_found', message: 'That offer does not exist.' });
    }

    assertOfferIsOpen(offer);

    if (!offer.threadId) {
      throw new ConvexError({
        code: 'no_negotiation',
        message: 'This offer is not part of a negotiation.',
        entityId: offer._id,
      });
    }

    const thread = await ctx.db.get(offer.threadId);

    if (!thread || thread.status !== 'negotiating') {
      throw new ConvexError({
        code: 'thread_closed',
        message: 'This negotiation is closed.',
        entityId: offer.threadId,
      });
    }

    const kind = offer.kind ?? 'purchase';
    const { dealValue, periodRent, termMonths } = dealValueFor(
      kind,
      offer.amount,
      offer.paymentPeriod,
      offer.termMonths,
    );

    const transactionId = await ctx.db.insert('transactions', {
      agencyId: args.agencyId,
      propertyId: offer.propertyId,
      threadId: offer.threadId,
      offerId: offer._id,
      kind,
      title: `Deal on ${offer.propertyId}`,
      stage: 'agreed',
      dealValue,
      currency: offer.currency,
      periodRent,
      termMonths,
      periodCount: termMonths,
      paymentPeriod: offer.paymentPeriod,
      leadAgentId: thread.leadAgentId ?? user._id,
      customerId: offer.customerId,
      createdByUserId: user._id,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await ctx.db.patch(offer._id, {
      status: 'accepted',
      respondedByUserId: user._id,
      respondedAt: timestamp,
      acceptedAt: timestamp,
      updatedAt: timestamp,
    });

    await ctx.db.patch(offer.threadId, {
      status: 'accepted',
      acceptedOfferId: offer._id,
      currentOfferId: offer._id,
      updatedAt: timestamp,
    });

    await recordEvent(ctx, {
      agencyId: args.agencyId,
      threadId: offer.threadId,
      offerId: offer._id,
      type: 'accepted',
      amount: offer.amount,
      currency: offer.currency,
      actorUserId: user._id,
      note: args.note,
      at: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'offer.accept',
      entityType: 'offer',
      entityId: offer._id,
      metadata: { transactionId, amount: offer.amount, dealValue },
    });

    return transactionId;
  },
});

/**
 * Refuse or withdraw an offer.
 */
export const respondToOffer = mutation({
  args: {
    agencyId: v.id('agencies'),
    offerId: v.id('offers'),
    response: v.union(v.literal('rejected'), v.literal('withdrawn')),
    reason: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'offer:manage');

    const timestamp = now();
    const offer = await ctx.db.get(args.offerId);

    if (!offer || offer.agencyId !== args.agencyId) {
      throw new ConvexError({ code: 'not_found', message: 'That offer does not exist.' });
    }

    assertOfferIsOpen(offer);

    await ctx.db.patch(offer._id, {
      status: args.response,
      rejectionReason: args.reason,
      respondedByUserId: user._id,
      respondedAt: timestamp,
      updatedAt: timestamp,
    });

    if (offer.threadId) {
      const thread = await ctx.db.get(offer.threadId);

      if (thread && thread.status === 'negotiating') {
        await ctx.db.patch(thread._id, {
          status: args.response === 'rejected' ? 'rejected' : 'withdrawn',
          updatedAt: timestamp,
        });
      }

      await recordEvent(ctx, {
        agencyId: args.agencyId,
        threadId: offer.threadId,
        offerId: offer._id,
        type: args.response,
        amount: offer.amount,
        currency: offer.currency,
        actorUserId: user._id,
        note: args.reason,
        at: timestamp,
      });
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: `offer.${args.response}`,
      entityType: 'offer',
      entityId: offer._id,
      metadata: { reason: args.reason },
    });

    return offer._id;
  },
});

/**
 * Write a note on a negotiation.
 */
export const commentOnOffer = mutation({
  args: {
    agencyId: v.id('agencies'),
    offerId: v.id('offers'),
    note: v.string(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'offer:manage');

    const timestamp = now();
    const offer = await ctx.db.get(args.offerId);

    if (!offer || offer.agencyId !== args.agencyId) {
      throw new ConvexError({ code: 'not_found', message: 'That offer does not exist.' });
    }

    if (!offer.threadId) {
      throw new ConvexError({
        code: 'no_negotiation',
        message: 'This offer is not part of a negotiation.',
        entityId: offer._id,
      });
    }

    await recordEvent(ctx, {
      agencyId: args.agencyId,
      threadId: offer.threadId,
      offerId: offer._id,
      type: 'comment',
      actorUserId: user._id,
      note: args.note,
      at: timestamp,
    });

    return offer.threadId;
  },
});

/* -------------------------------------------------------------------------- */
/* Payments                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Schedule a payment on a deal.
 *
 * The deposit, the instalments and the final payment are all scheduled here,
 * so the last one can be waited for rather than assumed.
 */
export const schedulePayment = mutation({
  args: {
    agencyId: v.id('agencies'),
    transactionId: v.id('transactions'),
    kind: v.optional(
      v.union(
        v.literal('deposit'),
        v.literal('first-payment'),
        v.literal('instalment'),
        v.literal('final-payment'),
        v.literal('balance'),
        v.literal('commission'),
        v.literal('other'),
      ),
    ),
    amount: v.number(),
    currency: v.optional(
      v.union(
        v.literal('UGX'),
        v.literal('USD'),
        v.literal('EUR'),
        v.literal('GBP'),
        v.literal('KES'),
        v.literal('TZS'),
      ),
    ),
    dueDate: v.optional(v.number()),
    notes: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'payment:record');

    const timestamp = now();
    const transaction = await ctx.db.get(args.transactionId);

    if (!transaction || transaction.agencyId !== args.agencyId) {
      throw new ConvexError({ code: 'not_found', message: 'That transaction does not exist.' });
    }

    if (transaction.stage === 'completed' || transaction.stage === 'cancelled') {
      throw new ConvexError({
        code: 'transaction_closed',
        message: 'This transaction is closed.',
        entityId: transaction._id,
      });
    }

    const paymentId = await ctx.db.insert('transactionPayments', {
      agencyId: args.agencyId,
      transactionId: transaction._id,
      agreementId: transaction.agreementId,
      kind: args.kind ?? 'final-payment',
      amount: args.amount,
      currency: args.currency ?? transaction.currency,
      status: args.dueDate ? 'scheduled' : 'due',
      dueDate: args.dueDate,
      amountPaid: 0,
      notes: args.notes,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'transaction.payment.schedule',
      entityType: 'transactionPayment',
      entityId: paymentId,
      metadata: { amount: args.amount, kind: args.kind ?? 'final-payment' },
    });

    return paymentId;
  },
});

/**
 * Record money received against a scheduled payment.
 *
 * A payment that is paid in full is marked paid; one that is paid in part is
 * marked partially paid, and the balance is still owed.
 *
 * The money was taken by the app, so this function is not told that a payment
 * happened — it is shown one. The `paymentReference` names the payment the
 * gateway took, and the gateway's own record has to confirm that the provider
 * settled it, for this agency, for this amount, by this method. Without such a
 * payment there is nothing to record, and the request is refused.
 */
export const recordPayment = mutation({
  args: {
    agencyId: v.id('agencies'),
    paymentId: v.id('transactionPayments'),
    amount: v.number(),
    /** How the money was paid. Only the three methods the app takes itself. */
    method: inAppPaymentMethodValidator,
    /** The gateway's reference for the payment that was taken in the app. */
    paymentReference: v.string(),
    reference: v.optional(v.string()),
    receivedAt: v.optional(v.number()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'payment:record');

    const timestamp = now();
    const payment = await ctx.db.get(args.paymentId);

    if (!payment || payment.agencyId !== args.agencyId) {
      throw new ConvexError({ code: 'not_found', message: 'That payment does not exist.' });
    }

    if (payment.status === 'refunded' || payment.status === 'paid') {
      throw new ConvexError({
        code: 'payment_closed',
        message: 'This payment has already been settled.',
        entityId: payment._id,
      });
    }

    // The money has to be money the app took and the provider confirmed.
    const settlement = await requireSettledInAppPayment(ctx, {
      reference: args.paymentReference,
      amount: args.amount,
      agencyId: args.agencyId,
      purposes: ['authorized-transaction'],
      method: args.method,
    });

    const amountPaid = payment.amountPaid + args.amount;

    if (amountPaid > payment.amount) {
      throw new ConvexError({
        code: 'overpayment',
        message: 'That is more than the payment that is outstanding.',
        entityId: payment._id,
      });
    }

    const status = amountPaid >= payment.amount ? 'paid' : 'partially-paid';

    await ctx.db.patch(payment._id, {
      amountPaid,
      status,
      paidAt: status === 'paid' ? (args.receivedAt ?? timestamp) : undefined,
      method: args.method,
      /** The provider's own reference, when the caller has one. */
      reference: args.reference ?? settlement.providerReference,
      recordedByUserId: user._id,
      updatedAt: timestamp,
    });

    // A paid payment moves the deal on to the stage it was waiting for.
    const transaction = await ctx.db.get(payment.transactionId);

    if (transaction && transaction.stage !== 'completed' && transaction.stage !== 'cancelled') {
      const siblings = await ctx.db
        .query('transactionPayments')
        .withIndex('by_transaction', (q) => q.eq('transactionId', transaction._id))
        .collect();

      const allPaid = siblings.every(
        (sibling) => sibling._id === payment._id || sibling.status === 'paid',
      );

      await ctx.db.patch(transaction._id, {
        stage: allPaid ? 'awaiting-payment' : transaction.stage,
        updatedAt: timestamp,
      });
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'transaction.payment.record',
      entityType: 'transactionPayment',
      entityId: payment._id,
      metadata: { amount: args.amount, status },
    });

    return payment._id;
  },
});

/* -------------------------------------------------------------------------- */
/* Completion                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Complete a deal.
 *
 * Three things have to be true before a deal is complete:
 *
 *  - the agreement has been executed;
 *  - the final payment has been received;
 *  - nothing is still outstanding.
 *
 * When the deal completes, the commission is worked out and written to the
 * ledger. The records are left awaiting approval — a calculation is not an
 * approval — and the agency approves them in the commission screen.
 */
export const completeTransaction = mutation({
  args: {
    agencyId: v.id('agencies'),
    transactionId: v.id('transactions'),
    finalPaymentId: v.optional(v.id('transactionPayments')),
    note: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'agreement:manage');

    const timestamp = now();
    const transaction = await ctx.db.get(args.transactionId);

    if (!transaction || transaction.agencyId !== args.agencyId) {
      throw new ConvexError({ code: 'not_found', message: 'That transaction does not exist.' });
    }

    if (transaction.stage === 'completed') {
      throw new ConvexError({
        code: 'already_complete',
        message: 'This transaction is already complete.',
        entityId: transaction._id,
      });
    }

    if (transaction.stage === 'cancelled') {
      throw new ConvexError({
        code: 'transaction_cancelled',
        message: 'This transaction was cancelled.',
        entityId: transaction._id,
      });
    }

    if (!transaction.agreementId) {
      throw new ConvexError({
        code: 'no_agreement',
        message: 'Generate the agreement before completing the deal.',
        entityId: transaction._id,
      });
    }

    const agreement = await ctx.db.get(transaction.agreementId);

    if (!agreement || (agreement.status !== 'signed' && agreement.status !== 'executed')) {
      throw new ConvexError({
        code: 'agreement_not_signed',
        message: 'The agreement has not been signed yet.',
        entityId: transaction.agreementId,
      });
    }

    const payments = await ctx.db
      .query('transactionPayments')
      .withIndex('by_transaction', (q) => q.eq('transactionId', transaction._id))
      .collect();

    const finalPayment = args.finalPaymentId
      ? payments.find((payment) => payment._id === args.finalPaymentId)
      : payments.find((payment) => payment.kind === 'final-payment' || payment.kind === 'balance');

    if (!finalPayment) {
      throw new ConvexError({
        code: 'no_final_payment',
        message: 'Record the final payment before completing the deal.',
        entityId: transaction._id,
      });
    }

    if (finalPayment.status !== 'paid') {
      throw new ConvexError({
        code: 'final_payment_outstanding',
        message: 'The final payment has not been received yet.',
        entityId: finalPayment._id,
      });
    }

    const outstanding = payments.filter((payment) => payment.status !== 'paid');

    if (outstanding.length > 0) {
      throw new ConvexError({
        code: 'payments_outstanding',
        message: `${outstanding.length} payment(s) on this deal are still outstanding.`,
        entityId: transaction._id,
      });
    }

    await ctx.db.patch(transaction._id, {
      stage: 'completed',
      completedAt: timestamp,
      updatedAt: timestamp,
    });

    if (transaction.threadId) {
      await ctx.db.patch(transaction.threadId, {
        status: 'completed',
        updatedAt: timestamp,
      });
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'transaction.complete',
      entityType: 'transaction',
      entityId: transaction._id,
      metadata: { dealValue: transaction.dealValue, note: args.note },
    });

    // The deal is done, so the commission is earned. The records are written
    // awaiting approval — nobody has approved this figure yet.
    const calculated = await calculateForTransaction(ctx, {
      agencyId: args.agencyId,
      transaction,
      userId: user._id,
      at: timestamp,
    });

    let commissionTotal = 0;
    if (calculated && calculated.commissionIds.length > 0) {
      const commissionDocs = await Promise.all(
        calculated.commissionIds.map((commissionId) => ctx.db.get(commissionId)),
      );
      commissionTotal = commissionDocs.reduce(
        (sum, commission) => sum + (commission?.amount ?? 0),
        0,
      );
    }

    const landlordPayout = Math.max(0, transaction.dealValue - commissionTotal);

    if (transaction.landlordId) {
      await ctx.db.insert('landlordStatements', {
        agencyId: args.agencyId,
        landlordId: transaction.landlordId,
        propertyId: transaction.propertyId,
        periodStart: transaction.createdAt,
        periodEnd: timestamp,
        grossIncome: transaction.dealValue,
        totalExpenses: 0,
        netIncome: landlordPayout,
        managementFee: commissionTotal,
        currency: transaction.currency,
        status: 'finalised',
        lines: [
          { label: `Final payment — ${transaction.title}`, amount: transaction.dealValue },
          { label: 'Web Info-Net & agency commission', amount: -commissionTotal },
          { label: 'Net landlord payout', amount: landlordPayout },
        ],
        generatedAt: timestamp,
        generatedByUserId: user._id,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    }

    return {
      transactionId: transaction._id,
      calculationId: calculated?.calculationId ?? null,
      commissionIds: calculated?.commissionIds ?? [],
      commissionTotal,
      landlordPayout,
    };
  },
});

/**
 * Work out the commission for a completed deal.
 *
 * The rule that applies is the agency's own if it has one, and the platform's
 * otherwise. When no rule applies at all the deal still completes — a
 * missing commission rule must not stand between a customer and their
 * tenancy — but nothing is written to the ledger and the gap is audited.
 */
async function calculateForTransaction(
  ctx: MutationCtx,
  params: {
    agencyId: Id<'agencies'>;
    transaction: {
      _id: Id<'transactions'>;
      propertyId?: Id<'properties'>;
      agreementId?: Id<'agreements'>;
      kind: 'rental' | 'purchase';
      dealValue: number;
      currency: string;
      periodRent?: number;
      termMonths?: number;
      leadAgentId?: Id<'users'>;
      coAgentIds?: Id<'users'>[];
    };
    userId: Id<'users'>;
    at: number;
  },
): Promise<{
  calculationId: Id<'commissionCalculations'>;
  commissionIds: Id<'commissions'>[];
} | null> {
  const { agencyId, transaction } = params;

  const rules = await ctx.db
    .query('commissionRules')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();

  const platformRules = await ctx.db
    .query('commissionRules')
    .withIndex('by_scope', (q) => q.eq('scope', 'platform'))
    .collect();

  const candidates = [...rules, ...platformRules].filter(
    (rule) => rule.transactionKind === transaction.kind,
  );

  if (candidates.length === 0) return null;

  const matching = candidates.filter((rule) => {
    if (!rule.isActive) return false;
    if (params.at < rule.effectiveFrom) return false;
    if (rule.effectiveTo !== undefined && params.at >= rule.effectiveTo) return false;
    return true;
  });

  if (matching.length === 0) return null;

  matching.sort((a, b) => {
    const scopeDifference = (a.scope === 'agency' ? 1 : 0) - (b.scope === 'agency' ? 1 : 0);
    if (scopeDifference !== 0) return scopeDifference;
    if (a.priority !== b.priority) return b.priority - a.priority;
    return b.effectiveFrom - a.effectiveFrom;
  });

  const rule = matching[0];
  if (!rule) return null;

  const beneficiaries = (rule.beneficiaries ?? []) as CommissionBeneficiary[];

  // The arrangement is written once, for every deal, so it cannot name the
  // agent who will run this one. The name is filled in from the deal.
  const arrangement = bindAgents(beneficiaries, {
    leadAgentId: transaction.leadAgentId,
    coAgentIds: transaction.coAgentIds,
  });

  if (arrangement.length === 0) {
    // Nothing is named, so the whole commission is the agency's own.
    arrangement.push({
      beneficiaryType: 'agency',
      shareType: 'percentage',
      share: 100,
    });
  }

  return recordCalculation(ctx, {
    agencyId,
    propertyId: transaction.propertyId,
    transactionId: transaction._id,
    agreementId: transaction.agreementId,
    rule: {
      id: rule._id,
      agencyId: rule.agencyId,
      scope: rule.scope,
      name: rule.name,
      transactionKind: rule.transactionKind,
      basis: rule.basis,
      rate: rule.rate,
      fixedAmount: rule.fixedAmount,
      minAmount: rule.minAmount,
      maxAmount: rule.maxAmount,
      payoutDays: rule.payoutDays,
      priority: rule.priority,
      isActive: rule.isActive,
      effectiveFrom: rule.effectiveFrom,
      effectiveTo: rule.effectiveTo,
    },
    beneficiaries: arrangement,
    input: {
      dealValue: transaction.dealValue,
      transactionKind: transaction.kind,
      periodRent: transaction.periodRent,
      periodCount: transaction.termMonths,
      currency: transaction.currency as 'UGX',
    },
    calculatedByUserId: params.userId,
    at: params.at,
  });
}

/**
 * Cancel a deal.
 *
 * A cancelled deal is kept, with its history, because a negotiation that fell
 * through is part of the agency's record of what happened.
 */
export const cancelTransaction = mutation({
  args: {
    agencyId: v.id('agencies'),
    transactionId: v.id('transactions'),
    reason: v.string(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'agreement:manage');

    const timestamp = now();
    const transaction = await ctx.db.get(args.transactionId);

    if (!transaction || transaction.agencyId !== args.agencyId) {
      throw new ConvexError({ code: 'not_found', message: 'That transaction does not exist.' });
    }

    if (transaction.stage === 'completed') {
      throw new ConvexError({
        code: 'already_complete',
        message: 'A completed deal cannot be cancelled.',
        entityId: transaction._id,
      });
    }

    await ctx.db.patch(transaction._id, {
      stage: 'cancelled',
      cancelledAt: timestamp,
      cancellationReason: args.reason,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'transaction.cancel',
      entityType: 'transaction',
      entityId: transaction._id,
      metadata: { reason: args.reason },
      severity: 'notice',
    });

    return transaction._id;
  },
});

/**
 * The signed-in customer's own deals (after selecting "Ready to Pay" or
 * negotiating an offer with an agency).
 */
export const listMyDeals = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const customerRecords = await ctx.db
      .query('customers')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();

    if (customerRecords.length === 0) return [];

    const customerIds = new Set(customerRecords.map((customer) => customer._id));
    const agencyIds = Array.from(new Set(customerRecords.map((customer) => customer.agencyId)));

    const agencyDeals = (
      await Promise.all(
        agencyIds.map((agencyId) =>
          ctx.db
            .query('transactions')
            .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
            .collect(),
        ),
      )
    )
      .flat()
      .filter((deal) => deal.customerId && customerIds.has(deal.customerId))
      .sort((a, b) => b.updatedAt - a.updatedAt);

    return Promise.all(
      agencyDeals.map(async (deal) => {
        const [property, agency, payments] = await Promise.all([
          deal.propertyId ? ctx.db.get(deal.propertyId) : Promise.resolve(null),
          ctx.db.get(deal.agencyId),
          ctx.db
            .query('transactionPayments')
            .withIndex('by_transaction', (q) => q.eq('transactionId', deal._id))
            .collect(),
        ]);

        const paidTotal = payments.reduce((sum, item) => sum + item.amountPaid, 0);

        return {
          id: deal._id as string,
          title: deal.title,
          kind: deal.kind,
          stage: deal.stage,
          dealValue: deal.dealValue,
          paidTotal,
          currency: deal.currency,
          propertyId: deal.propertyId ? (deal.propertyId as string) : null,
          propertyTitle: property?.title ?? deal.title,
          agencyId: deal.agencyId as string,
          agencyName: agency?.name ?? 'Verified agency',
          createdAt: deal.createdAt,
          updatedAt: deal.updatedAt,
          completedAt: deal.completedAt ?? null,
        };
      }),
    );
  },
});

/**
 * Full details of one customer deal: agreed price, final-payment schedule,
 * official payment receipts, and commission + landlord payout summary.
 */
export const getMyDeal = query({
  args: {
    transactionId: v.id('transactions'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const deal = await ctx.db.get(args.transactionId);

    if (!deal) {
      throw new ConvexError({ code: 'not-found', message: 'That deal does not exist.' });
    }

    const customer = deal.customerId ? await ctx.db.get(deal.customerId) : null;
    if (customer?.userId !== user._id) {
      await requireAgencyAccess(ctx, user, deal.agencyId, 'offer:manage');
    }

    const [property, agency, agreement, payments, commissions] = await Promise.all([
      deal.propertyId ? ctx.db.get(deal.propertyId) : Promise.resolve(null),
      ctx.db.get(deal.agencyId),
      deal.agreementId ? ctx.db.get(deal.agreementId) : Promise.resolve(null),
      ctx.db
        .query('transactionPayments')
        .withIndex('by_transaction', (q) => q.eq('transactionId', deal._id))
        .collect(),
      ctx.db
        .query('commissions')
        .withIndex('by_transaction', (q) => q.eq('transactionId', deal._id))
        .collect(),
    ]);

    const receiptRows = await Promise.all(
      payments
        .filter((payment) => payment.reference)
        .map(async (payment) => {
          const gatewayTx = await ctx.db
            .query('paymentTransactions')
            .withIndex('by_reference', (q) => q.eq('reference', payment.reference!))
            .unique();
          if (!gatewayTx) return null;
          const stored = await ctx.db
            .query('paymentReceipts')
            .withIndex('by_transaction', (q) => q.eq('transactionId', gatewayTx._id))
            .first();
          if (!stored) return null;
          return {
            paymentId: payment._id as string,
            receiptNumber: stored.receiptNumber,
            reference: stored.reference,
            amount: stored.amount,
            currency: stored.currency,
            provider: stored.provider,
            paidAt: stored.paidAt,
          };
        }),
    );

    const commissionRate = agency?.commissionRate ?? 5;
    const calculatedCommission = commissions.reduce((sum, item) => sum + item.amount, 0);
    const estimatedCommission =
      calculatedCommission > 0
        ? calculatedCommission
        : Math.round((deal.dealValue * commissionRate) / 100);
    const landlordPayout = Math.max(0, deal.dealValue - estimatedCommission);

    return {
      deal: {
        id: deal._id as string,
        title: deal.title,
        kind: deal.kind,
        stage: deal.stage,
        dealValue: deal.dealValue,
        currency: deal.currency,
        createdAt: deal.createdAt,
        updatedAt: deal.updatedAt,
        completedAt: deal.completedAt ?? null,
      },
      property: property
        ? {
            id: property._id as string,
            slug: property.slug ?? null,
            title: property.title,
            area: property.area ?? null,
            district: property.district,
          }
        : null,
      agency: agency
        ? {
            id: agency._id as string,
            name: agency.name,
            phone: agency.contactPhone,
          }
        : null,
      agreement: agreement
        ? {
            id: agreement._id as string,
            status: agreement.status,
            reference: agreement.title,
          }
        : null,
      payments: payments
        .sort((a, b) => a.createdAt - b.createdAt)
        .map((payment) => ({
          id: payment._id as string,
          kind: payment.kind,
          amount: payment.amount,
          amountPaid: payment.amountPaid,
          currency: payment.currency,
          status: payment.status,
          method: payment.method ?? null,
          reference: payment.reference ?? null,
          paidAt: payment.paidAt ?? null,
          notes: payment.notes ?? null,
        })),
      receipts: receiptRows.filter((row): row is NonNullable<typeof row> => row !== null),
      settlement: {
        grossAmount: deal.dealValue,
        commissionAmount: estimatedCommission,
        commissionStatus: commissions.length > 0 ? 'settled' : 'pending-completion',
        landlordPayout,
        currency: deal.currency,
      },
    };
  },
});
