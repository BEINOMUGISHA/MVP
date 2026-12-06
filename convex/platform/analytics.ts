/**
 * The platform's own numbers.
 *
 * The arithmetic lives in the business-logic package, where it can be read
 * and tested without a database. This module does the reading: it gathers the
 * rows the rules need and hands them over.
 *
 * The counts are gathered across every agency on purpose. This is the one
 * place in the codebase where reading across the tenant boundary is the
 * whole point, and it is gated on the platform role alone.
 */
import { v } from 'convex/values';

import { computePlatformMetrics, dailySeries } from '@webinfo-net/business-logic';
import type { MetricSeriesPoint, PlatformMetrics } from '@webinfo-net/shared';

import { now } from '../lib/auth.js';
import { query } from '../lib/types.js';
import { requirePlatformReader } from './lib.js';

/** How many days a series covers by default. */
const DEFAULT_SERIES_DAYS = 30;

/**
 * The headline figures.
 *
 * Every number the platform administrator looks at first, computed from the
 * same tables the agencies read, so that the two can never disagree.
 */
export const metrics = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requirePlatformReader(ctx, args.token);

    const [agencies, users, properties, payments, viewingBookings, transactions] =
      await Promise.all([
        ctx.db.query('agencies').collect(),
        ctx.db.query('users').collect(),
        ctx.db.query('properties').collect(),
        ctx.db.query('paymentTransactions').collect(),
        ctx.db.query('viewingBookings').collect(),
        ctx.db.query('transactions').collect(),
      ]);

    const [commissionCalculations, commissionSettlements, refunds] = await Promise.all([
      ctx.db.query('commissionCalculations').collect(),
      ctx.db.query('commissionSettlements').collect(),
      ctx.db.query('paymentRefunds').collect(),
    ]);

    const result: PlatformMetrics = computePlatformMetrics({
      agencies: agencies.map((agency) => ({
        isVerified: agency.isVerified,
        isActive: agency.isActive,
        createdAt: agency.createdAt,
      })),
      users: users.map((user) => ({
        isSuspended: user.isSuspended,
        createdAt: user.createdAt,
      })),
      properties: properties.map((property) => ({
        status: property.status,
        createdAt: property.createdAt,
      })),
      payments: payments.map((payment) => ({
        purpose: payment.purpose,
        status: payment.status,
        mode: payment.mode,
        amount: payment.amount,
        refundedAmount: payment.refundedAmount,
        currency: payment.currency,
        reconciled: payment.reconciled,
        createdAt: payment.createdAt,
        settledAt: payment.settledAt,
      })),
      viewingBookings: viewingBookings.map((booking) => ({
        status: booking.status,
        createdAt: booking.createdAt,
        completedAt: booking.completedAt,
      })),
      transactions: transactions.map((transaction) => ({
        kind: transaction.kind,
        stage: transaction.stage,
        dealValue: transaction.dealValue,
        currency: transaction.currency,
        createdAt: transaction.createdAt,
        completedAt: transaction.completedAt,
      })),
      commissionCalculations: commissionCalculations.map((calculation) => ({
        status: calculation.status,
        lines: calculation.lines.map((line) => ({
          beneficiaryType: line.beneficiaryType,
          amount: line.amount,
        })),
        createdAt: calculation.createdAt,
      })),
      commissionSettlements: commissionSettlements.map((settlement) => ({
        beneficiaryType: settlement.beneficiaryType,
        status: settlement.status,
        totalAmount: settlement.totalAmount,
        createdAt: settlement.createdAt,
        paidAt: settlement.paidAt,
      })),
      refunds: refunds.map((refund) => ({
        status: refund.status,
        amount: refund.amount,
        createdAt: refund.createdAt,
        resolvedAt: refund.settledAt,
      })),
      currency: 'UGX',
      now: now(),
    });

    return result;
  },
});

/**
 * A daily series of the figures that move day to day.
 *
 * The series is what the dashboard draws underneath the headline numbers. A
 * day with no activity is drawn as a flat stretch rather than being left
 * out, so that a gap in the data looks like a gap and not like a line that
 * happened to be straight.
 */
export const series = query({
  args: {
    token: v.optional(v.string()),
    /** How many days back the series runs. */
    days: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requirePlatformReader(ctx, args.token);

    const days = Math.min(Math.max(args.days ?? DEFAULT_SERIES_DAYS, 1), 365);
    const to = now();
    const from = to - days * 86_400_000;

    const [payments, viewingBookings, transactions, agencies] = await Promise.all([
      ctx.db.query('paymentTransactions').collect(),
      ctx.db.query('viewingBookings').collect(),
      ctx.db.query('transactions').collect(),
      ctx.db.query('agencies').collect(),
    ]);

    const revenueSeries: MetricSeriesPoint[] = dailySeries(
      payments
        .filter((payment) => payment.status === 'succeeded' && payment.mode === 'live')
        .map((payment) => ({
          createdAt: payment.settledAt ?? payment.createdAt,
          value: payment.amount - payment.refundedAmount,
        })),
      from,
      to,
    );

    const viewingSeries: MetricSeriesPoint[] = dailySeries(
      viewingBookings
        .filter((booking) => booking.status === 'completed')
        .map((booking) => ({
          createdAt: booking.completedAt ?? booking.createdAt,
          value: 1,
        })),
      from,
      to,
    );

    const agencySeries: MetricSeriesPoint[] = dailySeries(
      agencies.map((agency) => ({ createdAt: agency.createdAt, value: 1 })),
      from,
      to,
    );

    const dealSeries: MetricSeriesPoint[] = dailySeries(
      transactions
        .filter((transaction) => transaction.stage === 'completed')
        .map((transaction) => ({
          createdAt: transaction.completedAt ?? transaction.createdAt,
          value: 1,
        })),
      from,
      to,
    );

    return {
      from,
      to,
      days,
      revenue: revenueSeries,
      viewings: viewingSeries,
      agencies: agencySeries,
      deals: dealSeries,
    };
  },
});

/**
 * How the numbers compare with the period before.
 *
 * The comparison is what turns a number into an answer. "There are 42
 * agencies" is a fact; "there are 42 agencies, eight more than last month"
 * is something a person can act on.
 */
export const trends = query({
  args: {
    token: v.optional(v.string()),
    /** How long the comparison window is, in days. */
    days: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requirePlatformReader(ctx, args.token);

    const window = Math.min(Math.max(args.days ?? 30, 1), 365) * 86_400_000;
    const currentFrom = now() - window;
    const previousFrom = now() - window * 2;

    const [agencies, users, properties, payments, viewingBookings, transactions] =
      await Promise.all([
        ctx.db.query('agencies').collect(),
        ctx.db.query('users').collect(),
        ctx.db.query('properties').collect(),
        ctx.db.query('paymentTransactions').collect(),
        ctx.db.query('viewingBookings').collect(),
        ctx.db.query('transactions').collect(),
      ]);

    const settled = payments.filter(
      (payment) => payment.status === 'succeeded' && payment.mode === 'live',
    );
    const net = (payment: (typeof settled)[number]) => payment.amount - payment.refundedAmount;

    const countIn = (createdAt: number, from: number, to: number) =>
      createdAt >= from && createdAt < to;

    const revenueIn = (from: number, to: number) =>
      settled
        .filter((payment) => countIn(payment.settledAt ?? payment.createdAt, from, to))
        .reduce((total, payment) => total + net(payment), 0);

    const completedViewingsIn = (from: number, to: number) =>
      viewingBookings.filter(
        (booking) =>
          booking.status === 'completed' &&
          countIn(booking.completedAt ?? booking.createdAt, from, to),
      ).length;

    const completedDealsIn = (from: number, to: number) =>
      transactions.filter(
        (transaction) =>
          transaction.stage === 'completed' &&
          countIn(transaction.completedAt ?? transaction.createdAt, from, to),
      ).length;

    return {
      window,
      agencies: {
        current: agencies.filter((agency) => countIn(agency.createdAt, currentFrom, now())).length,
        previous: agencies.filter((agency) => countIn(agency.createdAt, previousFrom, currentFrom))
          .length,
      },
      users: {
        current: users.filter((user) => countIn(user.createdAt, currentFrom, now())).length,
        previous: users.filter((user) => countIn(user.createdAt, previousFrom, currentFrom)).length,
      },
      properties: {
        current: properties.filter((property) => countIn(property.createdAt, currentFrom, now()))
          .length,
        previous: properties.filter((property) =>
          countIn(property.createdAt, previousFrom, currentFrom),
        ).length,
      },
      publishedListings: {
        current: properties.filter(
          (property) =>
            property.status === 'published' && countIn(property.createdAt, currentFrom, now()),
        ).length,
        previous: properties.filter(
          (property) =>
            property.status === 'published' &&
            countIn(property.createdAt, previousFrom, currentFrom),
        ).length,
      },
      revenue: {
        current: revenueIn(currentFrom, now()),
        previous: revenueIn(previousFrom, currentFrom),
      },
      viewings: {
        current: completedViewingsIn(currentFrom, now()),
        previous: completedViewingsIn(previousFrom, currentFrom),
      },
      deals: {
        current: completedDealsIn(currentFrom, now()),
        previous: completedDealsIn(previousFrom, currentFrom),
      },
    };
  },
});
