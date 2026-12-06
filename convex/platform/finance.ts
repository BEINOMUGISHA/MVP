/**
 * Money: the reconciliation queue, refunds, disputes and commissions.
 *
 * Every function in this file deals with money that is somebody's, so the
 * decisions here are all super-administrator decisions and every one of them
 * is written to the audit trail.
 */
import { v } from 'convex/values';
import { ConvexError } from 'convex/values';

import { now } from '../lib/auth.js';
import { mutation, query } from '../lib/types.js';
import {
  indexAgencies,
  indexUsers,
  matchesSearch,
  paginate,
  recordDecision,
  requirePlatformDecider,
  requirePlatformReader,
  type ListArgs,
} from './lib.js';

/* -------------------------------------------------------------------------- */
/* Payment reconciliation                                                       */
/* -------------------------------------------------------------------------- */

/**
 * The payments that settled and have not been signed off.
 *
 * Every row here has money in it that nobody has yet said matches the
 * provider's books. It is the shortest distance between money and a number
 * somebody trusts, which is why it leads this module.
 */
export const listUnreconciled = query({
  args: {
    token: v.optional(v.string()),
    search: v.optional(v.string()),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requirePlatformReader(ctx, args.token);

    const [transactions, agencies, users] = await Promise.all([
      ctx.db.query('paymentTransactions').collect(),
      indexAgencies(ctx),
      indexUsers(ctx),
    ]);

    const rows = transactions
      .filter((transaction) => transaction.status === 'succeeded' && !transaction.reconciled)
      .map((transaction) => ({
        id: transaction._id as string,
        reference: transaction.reference,
        purpose: transaction.purpose,
        provider: transaction.provider,
        method: transaction.method,
        mode: transaction.mode,
        amount: transaction.amount,
        refundedAmount: transaction.refundedAmount,
        currency: transaction.currency,
        payerName: transaction.payerName,
        payerPhone: transaction.payerPhone,
        agencyId: transaction.agencyId as string | undefined,
        agencyName: transaction.agencyId
          ? agencies.get(transaction.agencyId as string)?.name
          : undefined,
        userId: transaction.userId as string | undefined,
        userName: transaction.userId ? users.get(transaction.userId as string) : undefined,
        settledAt: transaction.settledAt,
        /** How long the money has been sitting unsigned. */
        waitingDays: Math.floor(
          ((transaction.settledAt ?? transaction.createdAt) === 0
            ? now()
            : now() - (transaction.settledAt ?? transaction.createdAt)) / 86_400_000,
        ),
        createdAt: transaction.createdAt,
      }));

    const filtered = rows.filter((row) =>
      matchesSearch(args.search, [
        row.reference,
        row.payerName,
        row.payerPhone,
        row.agencyName,
        row.userName,
      ]),
    );

    return paginate(
      filtered.sort((a, b) => (a.settledAt ?? 0) - (b.settledAt ?? 0)),
      args as ListArgs,
    );
  },
});

/**
 * Every payment the platform has taken, newest first.
 */
export const listPayments = query({
  args: {
    token: v.optional(v.string()),
    status: v.optional(v.string()),
    purpose: v.optional(v.string()),
    provider: v.optional(v.string()),
    search: v.optional(v.string()),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requirePlatformReader(ctx, args.token);

    const [transactions, agencies] = await Promise.all([
      ctx.db.query('paymentTransactions').collect(),
      indexAgencies(ctx),
    ]);

    const rows = transactions.map((transaction) => ({
      id: transaction._id as string,
      reference: transaction.reference,
      purpose: transaction.purpose,
      provider: transaction.provider,
      method: transaction.method,
      mode: transaction.mode,
      status: transaction.status,
      amount: transaction.amount,
      refundedAmount: transaction.refundedAmount,
      currency: transaction.currency,
      payerName: transaction.payerName,
      failureReason: transaction.failureReason,
      reconciled: transaction.reconciled,
      reconciledAt: transaction.reconciledAt,
      agencyId: transaction.agencyId as string | undefined,
      agencyName: transaction.agencyId
        ? agencies.get(transaction.agencyId as string)?.name
        : undefined,
      settledAt: transaction.settledAt,
      createdAt: transaction.createdAt,
    }));

    const filtered = rows.filter((row) => {
      if (args.status && args.status !== 'all' && row.status !== args.status) return false;
      if (args.purpose && args.purpose !== 'all' && row.purpose !== args.purpose) return false;
      if (args.provider && args.provider !== 'all' && row.provider !== args.provider) return false;
      return matchesSearch(args.search, [row.reference, row.payerName, row.agencyName]);
    });

    return paginate(
      filtered.sort((a, b) => b.createdAt - a.createdAt),
      args as ListArgs,
    );
  },
});

/* -------------------------------------------------------------------------- */
/* Refunds                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * The refund requests waiting for a person.
 *
 * A refund reaches this queue when the gateway could not return the money by
 * itself — a bank transfer, or a provider that does not support refunds. The
 * customer is owed the money either way; what is missing is the hand.
 */
export const listRefundRequests = query({
  args: {
    token: v.optional(v.string()),
    status: v.optional(v.string()),
    search: v.optional(v.string()),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requirePlatformReader(ctx, args.token);

    const [refunds, transactions, agencies, users] = await Promise.all([
      ctx.db.query('paymentRefunds').collect(),
      ctx.db.query('paymentTransactions').collect(),
      indexAgencies(ctx),
      indexUsers(ctx),
    ]);

    const transactionById = new Map(transactions.map((t) => [t._id as string, t]));

    const rows = refunds.map((refund) => {
      const transaction = transactionById.get(refund.transactionId as string);
      return {
        id: refund._id as string,
        reference: refund.reference,
        refundReference: refund.refundReference,
        transactionId: refund.transactionId as string,
        provider: refund.provider,
        kind: refund.kind,
        status: refund.status,
        amount: refund.amount,
        currency: refund.currency,
        reason: refund.reason,
        purpose: transaction?.purpose,
        payerName: transaction?.payerName,
        payerPhone: transaction?.payerPhone,
        agencyId: transaction?.agencyId as string | undefined,
        agencyName: transaction?.agencyId
          ? agencies.get(transaction.agencyId as string)?.name
          : undefined,
        requestedBy: refund.requestedByUserId
          ? users.get(refund.requestedByUserId as string)
          : undefined,
        /** How long the request has been waiting. */
        waitingDays: Math.floor((now() - refund.initiatedAt) / 86_400_000),
        initiatedAt: refund.initiatedAt,
        settledAt: refund.settledAt,
        createdAt: refund.createdAt,
      };
    });

    const filtered = rows.filter((row) => {
      if (args.status && args.status !== 'all' && row.status !== args.status) return false;
      return matchesSearch(args.search, [
        row.reference,
        row.refundReference,
        row.payerName,
        row.payerPhone,
        row.reason,
        row.agencyName,
      ]);
    });

    return paginate(
      filtered.sort((a, b) => b.initiatedAt - a.initiatedAt),
      args as ListArgs,
    );
  },
});

/**
 * Decide on a refund request.
 *
 * Completing a refund writes the money back onto the payment and marks the
 * refund as settled. Declining it says the customer will not be paid, and
 * records why.
 *
 * The parent payment's refunded total is brought up to date in both cases,
 * because that total is what the revenue figures and the audit read. A
 * refund that was completed without updating it would leave the platform
 * claiming money it has already given back.
 */
export const decideRefund = mutation({
  args: {
    token: v.optional(v.string()),
    refundId: v.id('paymentRefunds'),
    decision: v.union(v.literal('completed'), v.literal('declined')),
    /** Why. Required when a refund is declined. */
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const actor = await requirePlatformDecider(ctx, args.token);

    const refund = await ctx.db.get(args.refundId);
    if (!refund) {
      throw new ConvexError({ code: 'not-found', message: 'That refund no longer exists.' });
    }

    if (refund.status !== 'pending') {
      throw new ConvexError({
        code: 'conflict',
        message: 'That refund has already been decided.',
      });
    }

    if (args.decision === 'declined' && !args.reason) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'Say why the refund is being declined.',
      });
    }

    const transaction = await ctx.db.get(refund.transactionId);
    if (!transaction) {
      throw new ConvexError({
        code: 'not-found',
        message: 'The payment this refund belongs to no longer exists.',
      });
    }

    const timestamp = now();

    if (args.decision === 'completed') {
      const refunded = transaction.refundedAmount + refund.amount;

      await ctx.db.patch(refund._id, {
        status: 'succeeded',
        reason: args.reason ?? refund.reason,
        settledAt: timestamp,
      });

      await ctx.db.patch(transaction._id, {
        refundedAmount: refunded,
        status: refunded >= transaction.amount ? 'refunded' : 'partially-refunded',
        updatedAt: timestamp,
      });
    } else {
      await ctx.db.patch(refund._id, {
        status: 'failed',
        reason: args.reason,
      });
    }

    await recordDecision(ctx, actor, {
      action: `payment.refund.${args.decision}`,
      entityType: 'paymentRefund',
      entityId: args.refundId as string,
      agencyId: transaction.agencyId,
      metadata: {
        reference: refund.reference,
        refundReference: refund.refundReference,
        amount: refund.amount,
        currency: refund.currency,
        reason: args.reason,
      },
      severity: 'critical',
    });

    return {
      refundId: args.refundId as string,
      status: args.decision === 'completed' ? 'succeeded' : 'failed',
    };
  },
});

/* -------------------------------------------------------------------------- */
/* Disputes                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * The disputes the platform is adjudicating.
 *
 * The case list is the platform's own record, and it is sorted so that the
 * case closest to its deadline is at the top.
 */
export const listDisputes = query({
  args: {
    token: v.optional(v.string()),
    status: v.optional(v.string()),
    kind: v.optional(v.string()),
    search: v.optional(v.string()),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requirePlatformReader(ctx, args.token);

    const [disputes, agencies, users] = await Promise.all([
      ctx.db.query('disputes').collect(),
      indexAgencies(ctx),
      indexUsers(ctx),
    ]);

    const rows = disputes.map((dispute) => ({
      id: dispute._id as string,
      agencyId: dispute.agencyId as string,
      agencyName: agencies.get(dispute.agencyId as string)?.name ?? 'Unknown agency',
      kind: dispute.kind,
      status: dispute.status,
      subject: dispute.subject,
      description: dispute.description,
      requestedOutcome: dispute.requestedOutcome,
      resolutionNote: dispute.resolutionNote,
      resolution: dispute.resolution,
      relatedType: dispute.relatedType,
      relatedId: dispute.relatedId,
      amountAtStake: dispute.amountAtStake,
      currency: dispute.currency,
      raisedBy: dispute.raisedByUserId ? users.get(dispute.raisedByUserId as string) : undefined,
      assignedTo: dispute.assignedToUserId
        ? users.get(dispute.assignedToUserId as string)
        : undefined,
      respondentResponseDueAt: dispute.respondentResponseDueAt,
      /** Whether the respondent's time to answer has run out. */
      isOverdue:
        dispute.respondentResponseDueAt !== undefined &&
        dispute.respondentResponseDueAt < now() &&
        dispute.status !== 'resolved' &&
        dispute.status !== 'rejected',
      lastActivityAt: dispute.lastActivityAt,
      resolvedAt: dispute.resolvedAt,
      createdAt: dispute.createdAt,
    }));

    const filtered = rows.filter((row) => {
      if (args.status && args.status !== 'all' && row.status !== args.status) return false;
      if (args.kind && args.kind !== 'all' && row.kind !== args.kind) return false;
      return matchesSearch(args.search, [
        row.subject,
        row.description,
        row.agencyName,
        row.raisedBy,
      ]);
    });

    // Open cases first, and within them the ones closest to their deadline.
    return paginate(
      filtered.sort((a, b) => {
        const aClosed = a.status === 'resolved' || a.status === 'rejected';
        const bClosed = b.status === 'resolved' || b.status === 'rejected';
        if (aClosed !== bClosed) return aClosed ? 1 : -1;
        return (a.respondentResponseDueAt ?? Infinity) - (b.respondentResponseDueAt ?? Infinity);
      }),
      args as ListArgs,
    );
  },
});

/**
 * Open a dispute.
 *
 * The platform can open a case itself, not only in answer to one raised by a
 * customer. A chargeback and a charge the platform has already refunded are
 * the same problem seen from different ends.
 */
export const openDispute = mutation({
  args: {
    token: v.optional(v.string()),
    agencyId: v.id('agencies'),
    kind: v.union(
      v.literal('payment'),
      v.literal('refund'),
      v.literal('listing'),
      v.literal('viewing'),
      v.literal('tenancy'),
      v.literal('commission'),
      v.literal('account'),
      v.literal('other'),
    ),
    subject: v.string(),
    description: v.string(),
    requestedOutcome: v.string(),
    relatedType: v.optional(v.string()),
    relatedId: v.optional(v.string()),
    amountAtStake: v.optional(v.number()),
    currency: v.optional(v.string()),
    /** How long the respondent has to answer, in days. */
    responseWindowDays: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const actor = await requirePlatformDecider(ctx, args.token);

    const timestamp = now();
    const responseWindowDays = args.responseWindowDays ?? 14;

    const disputeId = await ctx.db.insert('disputes', {
      agencyId: args.agencyId,
      kind: args.kind,
      status: 'open',
      subject: args.subject,
      description: args.description,
      requestedOutcome: args.requestedOutcome,
      relatedType: args.relatedType,
      relatedId: args.relatedId,
      amountAtStake: args.amountAtStake,
      currency: args.currency,
      raisedByUserId: actor._id,
      assignedToUserId: actor._id,
      respondentResponseDueAt: timestamp + responseWindowDays * 86_400_000,
      lastActivityAt: timestamp,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await recordDecision(ctx, actor, {
      action: 'dispute.open',
      entityType: 'dispute',
      entityId: disputeId as string,
      agencyId: args.agencyId,
      metadata: { kind: args.kind, subject: args.subject, amountAtStake: args.amountAtStake },
      severity: 'notice',
    });

    return { disputeId: disputeId as string };
  },
});

/**
 * Move a dispute along.
 *
 * The status of a case is the platform's own record of where it has got to.
 * Moving it to `resolved` or `rejected` also records how it ended, because a
 * case that is closed without a reason teaches nobody anything.
 */
export const updateDispute = mutation({
  args: {
    token: v.optional(v.string()),
    disputeId: v.id('disputes'),
    status: v.union(
      v.literal('open'),
      v.literal('under-review'),
      v.literal('awaiting-respondent'),
      v.literal('resolved'),
      v.literal('rejected'),
    ),
    /** The platform's note on the case. */
    note: v.optional(v.string()),
    /** How the case ended. Required when it is closed. */
    resolution: v.optional(
      v.union(
        v.literal('refund-issued'),
        v.literal('refund-declined'),
        v.literal('listing-actioned'),
        v.literal('listing-upheld'),
        v.literal('payment-corrected'),
        v.literal('no-action'),
        v.literal('escalated'),
      ),
    ),
  },
  handler: async (ctx, args) => {
    const actor = await requirePlatformDecider(ctx, args.token);

    const dispute = await ctx.db.get(args.disputeId);
    if (!dispute) {
      throw new ConvexError({ code: 'not-found', message: 'That dispute no longer exists.' });
    }

    const closing = args.status === 'resolved' || args.status === 'rejected';

    if (closing && !args.resolution) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'Say how the dispute was settled.',
      });
    }

    const timestamp = now();

    await ctx.db.patch(args.disputeId, {
      status: args.status,
      resolutionNote: args.note ?? dispute.resolutionNote,
      resolution: closing ? args.resolution : dispute.resolution,
      resolvedAt: closing ? timestamp : dispute.resolvedAt,
      lastActivityAt: timestamp,
      updatedAt: timestamp,
    });

    await recordDecision(ctx, actor, {
      action: `dispute.${args.status}`,
      entityType: 'dispute',
      entityId: args.disputeId as string,
      agencyId: dispute.agencyId,
      metadata: {
        subject: dispute.subject,
        from: dispute.status,
        to: args.status,
        resolution: args.resolution,
        note: args.note,
      },
      severity: closing ? 'notice' : 'info',
    });

    return { disputeId: args.disputeId as string, status: args.status };
  },
});

/* -------------------------------------------------------------------------- */
/* Commissions                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * The commissions calculated on the platform.
 *
 * The monitor's screen: what has been earned, what is waiting for approval
 * and what has not been settled.
 */
export const listCommissions = query({
  args: {
    token: v.optional(v.string()),
    status: v.optional(v.string()),
    agencyId: v.optional(v.string()),
    search: v.optional(v.string()),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requirePlatformReader(ctx, args.token);

    const [commissions, agencies, users] = await Promise.all([
      ctx.db.query('commissions').collect(),
      indexAgencies(ctx),
      indexUsers(ctx),
    ]);

    const rows = commissions.map((commission) => ({
      id: commission._id as string,
      agencyId: commission.agencyId as string,
      agencyName: agencies.get(commission.agencyId as string)?.name ?? 'Unknown agency',
      type: commission.type,
      beneficiaryType: commission.beneficiaryType,
      beneficiaryLabel: commission.beneficiaryLabel,
      agentName: commission.agentId ? users.get(commission.agentId as string) : undefined,
      amount: commission.amount,
      rate: commission.rate,
      basis: commission.basis,
      status: commission.status,
      transactionId: commission.transactionId as string | undefined,
      propertyId: commission.propertyId as string | undefined,
      settlementId: commission.settlementId as string | undefined,
      dueDate: commission.dueDate,
      settledAt: commission.settledAt,
      createdAt: commission.createdAt,
    }));

    const filtered = rows.filter((row) => {
      if (args.status && args.status !== 'all' && row.status !== args.status) return false;
      if (args.agencyId && row.agencyId !== args.agencyId) return false;
      return matchesSearch(args.search, [row.agencyName, row.agentName, row.beneficiaryLabel]);
    });

    return paginate(
      filtered.sort((a, b) => b.createdAt - a.createdAt),
      args as ListArgs,
    );
  },
});

/**
 * The commission settlements — the statements that move the money.
 *
 * A settlement that is `authorized` but has no payment against it is the
 * thing the monitor is looking for: money that was promised and not paid.
 */
export const listCommissionSettlements = query({
  args: {
    token: v.optional(v.string()),
    status: v.optional(v.string()),
    search: v.optional(v.string()),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requirePlatformReader(ctx, args.token);

    const [settlements, payments, agencies, users] = await Promise.all([
      ctx.db.query('commissionSettlements').collect(),
      ctx.db.query('commissionPayments').collect(),
      indexAgencies(ctx),
      indexUsers(ctx),
    ]);

    const paidAgainst = new Map<string, number>();
    for (const payment of payments) {
      const key = payment.settlementId as string;
      paidAgainst.set(key, (paidAgainst.get(key) ?? 0) + payment.amount);
    }

    const rows = settlements.map((settlement) => ({
      id: settlement._id as string,
      agencyId: settlement.agencyId as string,
      agencyName: agencies.get(settlement.agencyId as string)?.name ?? 'Unknown agency',
      beneficiaryType: settlement.beneficiaryType,
      beneficiaryName: settlement.agentId
        ? users.get(settlement.agentId as string)
        : settlement.label,
      periodStart: settlement.periodStart,
      periodEnd: settlement.periodEnd,
      status: settlement.status,
      totalAmount: settlement.totalAmount,
      currency: settlement.currency,
      reference: settlement.reference,
      notes: settlement.notes,
      lineItemCount: settlement.lineItems.length,
      /** How much has actually been paid against the settlement. */
      paidAmount: paidAgainst.get(settlement._id as string) ?? 0,
      /** Whether the settlement says it is paid but no money moved. */
      isUnpaid:
        settlement.status === 'paid' && (paidAgainst.get(settlement._id as string) ?? 0) === 0,
      authorizedAt: settlement.authorizedAt,
      paidAt: settlement.paidAt,
      createdAt: settlement.createdAt,
    }));

    const filtered = rows.filter((row) => {
      if (args.status && args.status !== 'all' && row.status !== args.status) return false;
      return matchesSearch(args.search, [row.agencyName, row.reference, row.beneficiaryName]);
    });

    return paginate(
      filtered.sort((a, b) => b.createdAt - a.createdAt),
      args as ListArgs,
    );
  },
});

/**
 * The commission approvals waiting for a decision.
 */
export const listCommissionApprovals = query({
  args: {
    token: v.optional(v.string()),
    decision: v.optional(v.string()),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requirePlatformReader(ctx, args.token);

    const [approvals, agencies, users] = await Promise.all([
      ctx.db.query('commissionApprovals').collect(),
      indexAgencies(ctx),
      indexUsers(ctx),
    ]);

    const rows = approvals.map((approval) => ({
      id: approval._id as string,
      agencyId: approval.agencyId as string,
      agencyName: agencies.get(approval.agencyId as string)?.name ?? 'Unknown agency',
      commissionId: approval.commissionId as string,
      decision: approval.decision,
      requestedBy: users.get(approval.requestedByUserId as string),
      decidedBy: approval.decidedByUserId
        ? users.get(approval.decidedByUserId as string)
        : undefined,
      decisionNotes: approval.decisionNotes,
      requestedAt: approval.requestedAt,
      decidedAt: approval.decidedAt,
      /** How long the request has been waiting for a decision. */
      waitingDays: Math.floor((now() - approval.requestedAt) / 86_400_000),
    }));

    const filtered = rows.filter((row) => {
      if (args.decision && args.decision !== 'all' && row.decision !== args.decision) return false;
      return true;
    });

    return paginate(
      filtered.sort((a, b) => a.requestedAt - b.requestedAt),
      args as ListArgs,
    );
  },
});

/**
 * The money the platform has, in one set of figures.
 *
 * This is the summary the finance screen opens with: what has come in, what
 * has gone out, and what is still owed.
 */
export const financeSummary = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requirePlatformReader(ctx, args.token);

    const [transactions, refunds, settlements, commissions] = await Promise.all([
      ctx.db.query('paymentTransactions').collect(),
      ctx.db.query('paymentRefunds').collect(),
      ctx.db.query('commissionSettlements').collect(),
      ctx.db.query('commissions').collect(),
    ]);

    const settled = transactions.filter(
      (transaction) => transaction.status === 'succeeded' && transaction.mode === 'live',
    );

    const collected = settled.reduce(
      (total, transaction) => total + transaction.amount - transaction.refundedAmount,
      0,
    );

    const refunded = refunds
      .filter((refund) => refund.status === 'succeeded')
      .reduce((total, refund) => total + refund.amount, 0);

    const unsettled = commissions
      .filter(
        (commission) =>
          commission.status === 'approved' ||
          commission.status === 'payable' ||
          commission.status === 'pending-approval',
      )
      .reduce((total, commission) => total + commission.amount, 0);

    const settledCommissions = settlements
      .filter((settlement) => settlement.status === 'paid')
      .reduce((total, settlement) => total + settlement.totalAmount, 0);

    return {
      collected,
      refunded,
      net: collected - refunded,
      unsettled,
      settledCommissions,
      pendingRefunds: refunds.filter((refund) => refund.status === 'pending').length,
      unreconciled: settled.filter((transaction) => !transaction.reconciled).length,
      currency: 'UGX',
      generatedAt: now(),
    };
  },
});
