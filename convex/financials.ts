import { ConvexError, v } from 'convex/values';

import { computeNetIncome, landlordShareOfPayment } from '@webinfo-net/business-logic';

import { writeAudit } from './lib/audit';
import { isAssignedToProperty, now, requireAgencyAccess, requireUser } from './lib/auth';
import { mutation, query, type Id } from './lib/types';

/**
 * The agency's financial reporting.
 *
 * The rule that shapes this module is the separation of **invoices** from
 * **payment transactions**. An invoice says what was billed; a payment says
 * what was received. An income statement that conflated the two would be
 * wrong in the direction that matters — it would report money the agency has
 * not been paid. So the two are always reported side by side, and the
 * difference between them is the outstanding rent.
 *
 * These are the most sensitive figures on the platform, so they are behind
 * the strictest permissions the agency roles carry, and every statement that
 * is issued is written to the audit trail.
 */

/* -------------------------------------------------------------------------- */
/* The agency's income                                                          */
/* -------------------------------------------------------------------------- */

/**
 * The agency's income over a period.
 *
 * What was billed and what was received are reported separately, with the
 * difference between them as the outstanding rent.
 */
export const getIncomeStatement = query({
  args: {
    agencyId: v.id('agencies'),
    periodStart: v.number(),
    periodEnd: v.number(),
    propertyId: v.optional(v.id('properties')),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const access = await requireAgencyAccess(ctx, user, args.agencyId, 'report:read');

    if (args.periodEnd <= args.periodStart) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'The period must end after it starts.',
      });
    }

    const invoices = await ctx.db
      .query('rentInvoices')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const payments = await ctx.db
      .query('payments')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const scopedInvoices = invoices.filter(
      (invoice) =>
        invoice.agencyId === args.agencyId &&
        invoice.status !== 'void' &&
        invoice.periodStart >= args.periodStart &&
        invoice.periodStart < args.periodEnd,
    );

    // An invoice belongs to a property through its lease, so the property
    // filter is applied through the lease rather than on the invoice.
    let allowedLeaseIds: Set<string> | null = null;
    if (args.propertyId) {
      const propertyId = args.propertyId;
      allowedLeaseIds = new Set<string>();
      const leases = await ctx.db
        .query('leases')
        .withIndex('by_property', (q) => q.eq('propertyId', propertyId))
        .collect();
      for (const lease of leases) allowedLeaseIds.add(lease._id as string);
    }

    const scoped = scopedInvoices.filter(
      (invoice) => !allowedLeaseIds || allowedLeaseIds.has(invoice.leaseId as string),
    );

    const scopedPayments = payments.filter(
      (payment) =>
        payment.agencyId === args.agencyId &&
        payment.status === 'completed' &&
        payment.kind !== 'deposit' &&
        payment.createdAt >= args.periodStart &&
        payment.createdAt < args.periodEnd &&
        (!allowedLeaseIds || allowedLeaseIds.has(payment.leaseId as string)),
    );

    // The invoices are grouped by the period they bill; the payments by the
    // period they belong to.
    const byPeriod = new Map<string, { billed: number; collected: number; count: number }>();

    for (const invoice of scoped) {
      const key = invoice.periodKey ?? 'unbilled';
      const row = byPeriod.get(key) ?? { billed: 0, collected: 0, count: 0 };
      row.billed += invoice.amount;
      row.count += 1;
      byPeriod.set(key, row);
    }

    for (const payment of scopedPayments) {
      const key = payment.periodKey ?? 'unallocated';
      const row = byPeriod.get(key) ?? { billed: 0, collected: 0, count: 0 };
      row.collected += payment.amount;
      byPeriod.set(key, row);
    }

    const lines = [...byPeriod.entries()]
      .map(([periodKey, row]) => ({
        periodKey,
        billed: row.billed,
        collected: row.collected,
        invoiceCount: row.count,
        outstanding: row.billed - row.collected,
      }))
      .sort((a, b) => a.periodKey.localeCompare(b.periodKey));

    const totals = computeNetIncome({
      grossIncome: scopedPayments.reduce((total, payment) => total + payment.amount, 0),
      expenses: 0,
    });

    if (access.membership?.scope === 'assigned' && args.propertyId) {
      const propertyId = args.propertyId;
      const assigned = await isAssignedToProperty(ctx, user._id, propertyId);
      if (!assigned) {
        throw new ConvexError({
          code: 'forbidden',
          message: 'You are not authorised to report on that property.',
        });
      }
    }

    return {
      periodStart: args.periodStart,
      periodEnd: args.periodEnd,
      lines,
      totalBilled: scoped.reduce((total, invoice) => total + invoice.amount, 0),
      totalCollected: totals.grossIncome,
      totalOutstanding:
        scoped.reduce((total, invoice) => total + invoice.amount, 0) - totals.grossIncome,
      invoiceCount: scoped.length,
      paymentCount: scopedPayments.length,
    };
  },
});

/**
 * The agency's expenses over a period, broken down by category.
 *
 * Only approved expenses are counted: money that is still pending approval
 * has not been agreed and may yet be reduced or refused.
 */
export const getExpenseReport = query({
  args: {
    agencyId: v.id('agencies'),
    periodStart: v.number(),
    periodEnd: v.number(),
    propertyId: v.optional(v.id('properties')),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const access = await requireAgencyAccess(ctx, user, args.agencyId, 'report:read');

    if (args.periodEnd <= args.periodStart) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'The period must end after it starts.',
      });
    }

    const expenses = await ctx.db
      .query('expenses')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const scoped = expenses.filter(
      (expense) =>
        expense.agencyId === args.agencyId &&
        expense.status === 'approved' &&
        expense.incurredOn >= args.periodStart &&
        expense.incurredOn < args.periodEnd &&
        (!args.propertyId || expense.propertyId === args.propertyId),
    );

    if (access.membership?.scope === 'assigned') {
      const allowed: Id<'properties'>[] = [];
      for (const expense of scoped) {
        if (!expense.propertyId) continue;
        if (await isAssignedToProperty(ctx, user._id, expense.propertyId)) {
          allowed.push(expense.propertyId);
        }
      }

      const visible = scoped.filter(
        (expense) => !expense.propertyId || allowed.includes(expense.propertyId),
      );

      return summariseExpenses(visible, args.periodStart, args.periodEnd);
    }

    return summariseExpenses(scoped, args.periodStart, args.periodEnd);
  },
});

/** Group a set of expenses by category. */
function summariseExpenses(
  expenses: readonly {
    _id: string;
    category: string;
    description: string;
    amount: number;
    incurredOn: number;
    vendor?: string;
    propertyId?: string;
  }[],
  periodStart: number,
  periodEnd: number,
) {
  const byCategory = new Map<string, { total: number; count: number }>();

  for (const expense of expenses) {
    const row = byCategory.get(expense.category) ?? { total: 0, count: 0 };
    row.total += expense.amount;
    row.count += 1;
    byCategory.set(expense.category, row);
  }

  const lines = [...byCategory.entries()]
    .map(([category, row]) => ({ category, total: row.total, count: row.count }))
    .sort((a, b) => b.total - a.total);

  return {
    periodStart,
    periodEnd,
    lines,
    totalExpenses: expenses.reduce((total, expense) => total + expense.amount, 0),
    expenseCount: expenses.length,
    expenses: [...expenses].sort((a, b) => b.incurredOn - a.incurredOn),
  };
}

/* -------------------------------------------------------------------------- */
/* Landlord statements                                                          */
/* -------------------------------------------------------------------------- */

/**
 * The statements the agency has issued to landlords.
 */
export const listLandlordStatements = query({
  args: {
    agencyId: v.id('agencies'),
    landlordId: v.optional(v.id('landlords')),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'report:read');

    const statements = args.landlordId
      ? await ctx.db
          .query('landlordStatements')
          .withIndex('by_landlord', (q) => q.eq('landlordId', args.landlordId!))
          .collect()
      : await ctx.db
          .query('landlordStatements')
          .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
          .collect();

    return statements
      .filter((statement) => statement.agencyId === args.agencyId)
      .sort((a, b) => b.periodStart - a.periodStart);
  },
});

/**
 * One landlord statement.
 *
 * A landlord may read their own statement; anybody else needs to be staff of
 * the agency that issued it.
 */
export const getLandlordStatement = query({
  args: {
    statementId: v.id('landlordStatements'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const statement = await ctx.db.get(args.statementId);
    if (!statement) {
      throw new ConvexError({ code: 'not-found', message: 'That statement does not exist.' });
    }

    const user = await requireUser(ctx, args.token);

    const landlord = await ctx.db.get(statement.landlordId);
    const isTheLandlord = landlord?.userId === user._id;

    if (!isTheLandlord) {
      await requireAgencyAccess(ctx, user, statement.agencyId, 'report:read');
    }

    return statement;
  },
});

/**
 * Generate a statement for a landlord.
 *
 * The statement covers a period and, optionally, one property. It says what
 * was collected, what it cost the landlord to run the property, what the
 * agency's fee was, and what is left over.
 *
 * The totals are stored rather than recomputed, because a statement is a
 * document the landlord is given: the figures it carries must stay as they
 * were when it was issued, even if the underlying records are corrected
 * afterwards.
 */
export const generateLandlordStatement = mutation({
  args: {
    agencyId: v.id('agencies'),
    landlordId: v.id('landlords'),
    propertyId: v.optional(v.id('properties')),
    periodStart: v.number(),
    periodEnd: v.number(),
    managementFeePercent: v.optional(v.number()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'report:read');

    if (args.periodEnd <= args.periodStart) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'The statement period must end after it starts.',
      });
    }

    const landlord = await ctx.db.get(args.landlordId);
    if (!landlord) {
      throw new ConvexError({ code: 'not-found', message: 'That landlord does not exist.' });
    }

    if (landlord.agencyId !== args.agencyId) {
      throw new ConvexError({
        code: 'forbidden',
        message: 'That landlord does not belong to this agency.',
      });
    }

    const ownerships = await ctx.db
      .query('propertyOwnerships')
      .withIndex('by_landlord', (q) => q.eq('landlordId', args.landlordId))
      .collect();

    const scoped = ownerships.filter(
      (ownership) =>
        ownership.agencyId === args.agencyId &&
        (!args.propertyId || ownership.propertyId === args.propertyId),
    );

    if (scoped.length === 0) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'That landlord does not own any property to be billed for.',
      });
    }

    const feePercent = args.managementFeePercent ?? 0;
    const lines: {
      propertyId: string;
      title: string;
      grossIncome: number;
      expenses: number;
      managementFee: number;
      netIncome: number;
    }[] = [];

    let grossIncome = 0;
    let totalExpenses = 0;
    let managementFee = 0;

    for (const ownership of scoped) {
      const property = await ctx.db.get(ownership.propertyId);
      if (!property) continue;

      const leases = await ctx.db
        .query('leases')
        .withIndex('by_property', (q) => q.eq('propertyId', ownership.propertyId))
        .collect();

      let propertyIncome = 0;

      for (const lease of leases) {
        const payments = await ctx.db
          .query('payments')
          .withIndex('by_lease', (q) => q.eq('leaseId', lease._id))
          .collect();

        for (const payment of payments) {
          if (payment.status !== 'completed') continue;
          if (payment.kind === 'deposit') continue;
          if (payment.createdAt < args.periodStart || payment.createdAt >= args.periodEnd) continue;
          propertyIncome += payment.amount;
        }
      }

      // The expenses charged to the property in the period.
      const expenses = await ctx.db
        .query('expenses')
        .withIndex('by_property', (q) => q.eq('propertyId', ownership.propertyId))
        .collect();

      const propertyExpenses = expenses
        .filter(
          (expense) =>
            expense.status === 'approved' &&
            expense.incurredOn >= args.periodStart &&
            expense.incurredOn < args.periodEnd,
        )
        .reduce((total, expense) => total + expense.amount, 0);

      // The agency takes its fee off the rent first, and the owner's share is
      // what is left of that. The fee is already inside the owner's share, so
      // it is recorded for the statement but not subtracted a second time.
      const share = landlordShareOfPayment({
        grossAmount: propertyIncome,
        managementFeePercent: feePercent,
        ownerSharePercent: ownership.sharePercent,
      });

      const net = computeNetIncome({
        grossIncome: share.ownerAmount,
        expenses: propertyExpenses,
      });

      grossIncome += share.ownerAmount;
      totalExpenses += propertyExpenses;
      managementFee += share.managementFee;

      lines.push({
        propertyId: ownership.propertyId as string,
        title: property.title,
        grossIncome: share.ownerAmount,
        expenses: propertyExpenses,
        managementFee: share.managementFee,
        netIncome: net.netIncome,
      });
    }

    // The fee has already come off the rent that the landlord's share is
    // worked out from, so the net is the share less the costs of running the
    // property.
    const totals = computeNetIncome({
      grossIncome,
      expenses: totalExpenses,
    });

    const timestamp = now();

    const statementId = await ctx.db.insert('landlordStatements', {
      agencyId: args.agencyId,
      landlordId: args.landlordId,
      propertyId: args.propertyId,
      periodStart: args.periodStart,
      periodEnd: args.periodEnd,
      grossIncome: totals.grossIncome,
      totalExpenses: totals.totalExpenses,
      netIncome: totals.netIncome,
      managementFee,
      currency: 'UGX',
      status: 'draft',
      lines,
      generatedAt: timestamp,
      generatedByUserId: user._id,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'landlord-statement.generate',
      entityType: 'landlordStatement',
      entityId: statementId,
      metadata: {
        landlordId: args.landlordId,
        grossIncome: totals.grossIncome,
        totalExpenses: totals.totalExpenses,
        managementFee,
        netIncome: totals.netIncome,
      },
      severity: 'notice',
    });

    return { statementId, ...totals, managementFee };
  },
});

/**
 * Issue a statement.
 *
 * A finalised statement is the document the landlord is given. It cannot be
 * changed afterwards, because a figure that has already been shown to a
 * landlord must not move underneath them.
 */
export const finaliseLandlordStatement = mutation({
  args: {
    statementId: v.id('landlordStatements'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const statement = await ctx.db.get(args.statementId);
    if (!statement) {
      throw new ConvexError({ code: 'not-found', message: 'That statement does not exist.' });
    }

    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, statement.agencyId, 'report:read');

    if (statement.status === 'finalised') {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'That statement has already been issued.',
      });
    }

    const timestamp = now();

    await ctx.db.patch(statement._id, { status: 'finalised', updatedAt: timestamp });

    const landlord = await ctx.db.get(statement.landlordId);
    if (landlord?.userId) {
      await ctx.db.insert('notifications', {
        userId: landlord.userId,
        agencyId: statement.agencyId,
        type: 'payment',
        title: 'Your statement is ready',
        body: `Your statement for ${new Date(statement.periodStart).toLocaleDateString('en-GB')} to ${new Date(statement.periodEnd).toLocaleDateString('en-GB')} is ready. Net income: UGX ${statement.netIncome.toLocaleString('en-UG')}.`,
        href: '/dashboard/financials',
        isRead: false,
        createdAt: timestamp,
      });
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: statement.agencyId,
      action: 'landlord-statement.finalise',
      entityType: 'landlordStatement',
      entityId: statement._id,
      metadata: { netIncome: statement.netIncome },
      severity: 'notice',
    });

    return { finalised: true };
  },
});
