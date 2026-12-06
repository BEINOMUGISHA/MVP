import { ConvexError, v } from 'convex/values';

import {
  reconcilePayments,
  settlementKey,
  type Discrepancy,
  type PaymentProviderKey,
  type PaymentStatus,
} from '@webinfo-net/payments';
import { recordSettlementSchema } from '@webinfo-net/validation';

import { writeAudit } from './lib/audit';
import { now, requirePlatformPermission, requireUser } from './lib/auth';
import { listProviderDescriptors } from './lib/payments/registry';
import { buildSandboxCallback } from './lib/payments/sandbox';
import { handleProviderCallback } from './payments';
import { mutation, query, type Ctx, type Doc } from './lib/types';

/**
 * The administrator's reconciliation dashboard.
 *
 * Everything the platform has taken money for, and everything the providers
 * say they took, side by side. The question the dashboard answers is simple:
 * **do the two agree?**
 *
 * Where they do not, the difference is a *discrepancy*, and there are four
 * kinds:
 *
 *  - **missing settlement** — the platform recorded a settled payment that
 *    the provider never reported. This is the dangerous one: it is what a
 *    payment that says it succeeded but never arrived looks like.
 *  - **amount mismatch** — the two disagree about how much was taken.
 *  - **duplicate settlement** — the provider reported the same payment twice.
 *  - **unexpected settlement** — the provider took money for a payment the
 *    platform does not consider settled.
 *
 * The dashboard is also where an administrator signs a payment off, records a
 * settlement that arrived by a route the platform cannot see — a bank
 * transfer, a statement import — and sees which providers are running live
 * and which are still in the sandbox.
 */

/** A payment transaction document. */
type TransactionDoc = Doc<'paymentTransactions'>;

/**
 * The whole picture, in one number set.
 *
 * The arithmetic lives in `@webinfo-net/payments` so that the dashboard, a
 * scheduled job and a test all reach the same conclusion.
 */
export const reconciliationSummary = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requirePlatformPermission(user, 'audit:read');

    const transactions = await ctx.db.query('paymentTransactions').collect();
    const settlements = await ctx.db.query('paymentSettlements').collect();

    const report = reconcilePayments(
      transactions.map((transaction) => ({
        reference: transaction.reference,
        provider: transaction.provider,
        status: transaction.status as PaymentStatus,
        amount: transaction.amount,
        currency: transaction.currency,
        settledAt: transaction.settledAt,
        refundedAmount: transaction.refundedAmount,
        reconciled: transaction.reconciled,
      })),
      settlements.map((settlement) => ({
        reference: settlement.reference,
        amount: settlement.amount,
        providerReference: settlement.providerReference,
        settledAt: settlement.settledAt,
        currency: settlement.currency,
      })),
    );

    return {
      totals: report.totals,
      byProvider: report.byProvider,
      byStatus: report.byStatus,
      discrepancies: report.discrepancies,
      providers: listProviderDescriptors(),
      generatedAt: now(),
    };
  },
});

/**
 * The payments that settled and have not been signed off.
 *
 * This is the working list: every payment here has money in it and nobody
 * has yet said "yes, that matches".
 */
export const listUnreconciledPayments = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requirePlatformPermission(user, 'audit:read');

    const transactions = await ctx.db
      .query('paymentTransactions')
      .withIndex('by_reconciled', (q) => q.eq('reconciled', false))
      .collect();

    return transactions
      .filter((transaction) => transaction.status === 'succeeded')
      .sort((left, right) => (right.settledAt ?? 0) - (left.settledAt ?? 0))
      .map((transaction) => presentForDashboard(transaction));
  },
});

/**
 * Every payment, newest first, with the reason it is not signed off.
 */
export const listAllPayments = query({
  args: {
    token: v.optional(v.string()),
    status: v.optional(v.string()),
    provider: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requirePlatformPermission(user, 'audit:read');

    let transactions = await ctx.db.query('paymentTransactions').collect();

    if (args.status) {
      transactions = transactions.filter((transaction) => transaction.status === args.status);
    }

    if (args.provider) {
      transactions = transactions.filter((transaction) => transaction.provider === args.provider);
    }

    return transactions
      .sort((left, right) => right.createdAt - left.createdAt)
      .map((transaction) => presentForDashboard(transaction));
  },
});

/**
 * The event log for one payment.
 *
 * This is where an operator answers "what did the provider actually say?".
 */
export const listPaymentEvents = query({
  args: {
    reference: v.string(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requirePlatformPermission(user, 'audit:read');

    const events = await ctx.db
      .query('paymentEvents')
      .withIndex('by_reference', (q) => q.eq('reference', args.reference))
      .collect();

    return events
      .sort((left, right) => right.receivedAt - left.receivedAt)
      .map((event) => ({
        id: event._id as string,
        type: event.type,
        outcome: event.outcome,
        status: event.status,
        reason: event.reason,
        providerEventId: event.providerEventId,
        receivedAt: event.receivedAt,
      }));
  },
});

/**
 * The refunds that were recorded but are still waiting for a person.
 */
export const listPendingRefunds = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requirePlatformPermission(user, 'audit:read');

    const refunds = await ctx.db.query('paymentRefunds').collect();

    return refunds
      .filter((refund) => refund.status === 'pending')
      .sort((left, right) => right.initiatedAt - left.initiatedAt)
      .map((refund) => ({
        id: refund._id as string,
        reference: refund.reference,
        refundReference: refund.refundReference,
        provider: refund.provider,
        amount: refund.amount,
        currency: refund.currency,
        kind: refund.kind,
        reason: refund.reason,
        initiatedAt: refund.initiatedAt,
      }));
  },
});

/* -------------------------------------------------------------------------- */
/* Actions                                                                       */
/* -------------------------------------------------------------------------- */

/**
 * Sign a payment off.
 *
 * Signing off says "I have seen this payment in the provider's books and it
 * matches". It does not change the money; it records that somebody checked.
 */
export const markReconciled = mutation({
  args: {
    reference: v.string(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    // Signing a payment off is a statement about the platform's books, not a
    // reading of them. It takes the reconciliation authority rather than the
    // authority to read the audit trail.
    await requirePlatformPermission(user, 'platform:reconcile');

    const transaction = await findByReference(ctx, args.reference);

    if (!transaction) {
      throw new ConvexError({ code: 'not-found', message: 'That payment does not exist.' });
    }

    const timestamp = now();

    await ctx.db.patch(transaction._id, {
      reconciled: true,
      reconciledAt: timestamp,
      reconciledByUserId: user._id,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: transaction.agencyId,
      action: 'payment.reconcile',
      entityType: 'paymentTransaction',
      entityId: transaction._id,
      metadata: { reference: transaction.reference, amount: transaction.amount },
    });

    return { reference: transaction.reference, reconciled: true, reconciledAt: timestamp };
  },
});

/**
 * Record a settlement by hand.
 *
 * This is how a bank transfer is confirmed, and how a statement line that
 * the platform has not seen before is entered into the reconciliation. The
 * line is matched against a payment by its reference; when there is no
 * matching payment it is still recorded, and the dashboard shows it as money
 * the platform has received but cannot place.
 */
export const recordSettlement = mutation({
  args: {
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    // Entering a settlement by hand adds money to the platform's record, so
    // it takes the same authority as signing one off.
    await requirePlatformPermission(user, 'platform:reconcile');

    const input = recordSettlementSchema.parse(args.input);
    const timestamp = now();

    const transaction = await findByReference(ctx, input.reference);

    const provider = transaction?.provider ?? 'bank';
    const key = settlementKey(provider, input.reference);

    const existing = await ctx.db
      .query('paymentSettlements')
      .withIndex('by_settlement_key', (q) => q.eq('settlementKey', key))
      .first();

    if (existing) {
      throw new ConvexError({
        code: 'conflict',
        message: 'That settlement has already been recorded.',
      });
    }

    const settlementId = await ctx.db.insert('paymentSettlements', {
      transactionId: transaction?._id,
      reference: input.reference,
      provider,
      settlementKey: key,
      providerReference: input.providerReference,
      amount: input.amount,
      currency: input.currency ?? transaction?.currency ?? 'UGX',
      settledAt: input.settledAt ?? timestamp,
      source: transaction ? 'manual' : 'statement',
      recordedByUserId: user._id,
      createdAt: timestamp,
    });

    await ctx.db.insert('paymentEvents', {
      transactionId: transaction?._id,
      reference: input.reference,
      provider,
      type: 'settlement',
      outcome: 'accepted',
      status: transaction?.status ?? 'succeeded',
      reason: transaction
        ? undefined
        : 'The provider reported a payment the platform has no record of.',
      receivedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: transaction?.agencyId,
      action: 'payment.record-settlement',
      entityType: 'paymentSettlement',
      entityId: settlementId,
      metadata: { reference: input.reference, amount: input.amount, matched: Boolean(transaction) },
    });

    return {
      settlementId: settlementId as string,
      reference: input.reference,
      matched: Boolean(transaction),
    };
  },
});

/**
 * Simulate a provider callback.
 *
 * This exists so that the whole callback path — the signature, the parsing,
 * the amount check, the state machine, the credit issuance — can be exercised
 * on a deployment that has no live credentials.
 *
 * It is deliberately narrow. It only runs when the provider is in sandbox
 * mode, and it only ever produces a callback that is signed with the same
 * secret a real provider would use, delivered through exactly the same code
 * path. A live provider can never be reached through it, and a sandbox
 * callback cannot be produced without the sandbox secret.
 */
export const simulateProviderCallback = mutation({
  args: {
    reference: v.string(),
    status: v.union(
      v.literal('succeeded'),
      v.literal('failed'),
      v.literal('processing'),
      v.literal('cancelled'),
    ),
    amount: v.optional(v.number()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requirePlatformPermission(user, 'platform:configure');

    const transaction = await findByReference(ctx, args.reference);

    if (!transaction) {
      throw new ConvexError({ code: 'not-found', message: 'That payment does not exist.' });
    }

    const providers = listProviderDescriptors();
    const provider = providers.find((candidate) => candidate.key === transaction.provider);

    if (!provider) {
      throw new ConvexError({ code: 'not-found', message: 'That payment provider is not known.' });
    }

    if (provider.mode === 'live') {
      throw new ConvexError({
        code: 'unavailable',
        message: `${provider.label} is running live, so its callbacks come from the provider and not from us.`,
      });
    }

    if (provider.mode === 'disabled') {
      throw new ConvexError({
        code: 'unavailable',
        message: `${provider.label} is disabled on this deployment.`,
      });
    }

    const callback = await buildSandboxCallback({
      provider: transaction.provider as PaymentProviderKey,
      reference: transaction.reference,
      status: args.status,
      amount: args.amount ?? transaction.amount,
      currency: transaction.currency,
    });

    // The callback is delivered through exactly the same handler a real
    // provider's callback goes through — signature check included.
    return handleProviderCallback._handler(ctx as never, {
      provider: transaction.provider,
      rawBody: callback.rawBody,
      headers: callback.headers,
    });
  },
});

/* -------------------------------------------------------------------------- */
/* Helpers                                                                       */
/* -------------------------------------------------------------------------- */

/**
 * How a payment is shown on the dashboard.
 */
function presentForDashboard(transaction: TransactionDoc) {
  return {
    id: transaction._id as string,
    reference: transaction.reference,
    purpose: transaction.purpose,
    provider: transaction.provider,
    method: transaction.method,
    mode: transaction.mode,
    status: transaction.status,
    amount: transaction.amount,
    currency: transaction.currency,
    payerName: transaction.payerName,
    payerPhone: transaction.payerPhone,
    failureReason: transaction.failureReason,
    refundedAmount: transaction.refundedAmount,
    reconciled: transaction.reconciled,
    reconciledAt: transaction.reconciledAt,
    settledAt: transaction.settledAt,
    createdAt: transaction.createdAt,
  };
}

/**
 * Find a payment by its reference.
 */
async function findByReference(ctx: Ctx, reference: string): Promise<TransactionDoc | null> {
  return ctx.db
    .query('paymentTransactions')
    .withIndex('by_reference', (q) => q.eq('reference', reference))
    .unique();
}

/**
 * The type of a discrepancy, re-exported so the dashboard and the tests speak
 * about the same thing.
 */
export type { Discrepancy };
