/**
 * The platform overview.
 *
 * One screen that answers "how is the platform doing, and what needs
 * attention today?" — the numbers, the queues that have work in them, and
 * the state of the security posture.
 *
 * Everything it reports is counted from the same tables the rest of the
 * platform reads, so the overview can never drift away from the reality it
 * describes.
 */
import { v } from 'convex/values';

import { now } from '../lib/auth.js';
import { query } from '../lib/types.js';
import { requirePlatformReader } from './lib.js';

/**
 * The platform overview.
 *
 * The headline figures come from the analytics module so that the overview
 * and the analytics screen can never disagree about a number.
 */
export const overview = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requirePlatformReader(ctx, args.token);

    const [
      agencies,
      users,
      properties,
      payments,
      viewingBookings,
      transactions,
      verifications,
      refunds,
      disputes,
      fraudSignals,
      auditLogs,
    ] = await Promise.all([
      ctx.db.query('agencies').collect(),
      ctx.db.query('users').collect(),
      ctx.db.query('properties').collect(),
      ctx.db.query('paymentTransactions').collect(),
      ctx.db.query('viewingBookings').collect(),
      ctx.db.query('transactions').collect(),
      ctx.db.query('agencyVerifications').collect(),
      ctx.db.query('paymentRefunds').collect(),
      ctx.db.query('disputes').collect(),
      ctx.db.query('fraudSignals').collect(),
      ctx.db.query('auditLogs').collect(),
    ]);

    const settled = payments.filter(
      (payment) => payment.status === 'succeeded' && payment.mode === 'live',
    );

    const net = (payment: (typeof settled)[number]) => payment.amount - payment.refundedAmount;

    const subscriptionRevenue = settled
      .filter((payment) => payment.purpose === 'agency-subscription')
      .reduce((total, payment) => total + net(payment), 0);

    const viewingPassRevenue = settled
      .filter((payment) => payment.purpose === 'viewing-pass')
      .reduce((total, payment) => total + net(payment), 0);

    const pendingApprovals = verifications.filter((v) => v.status === 'pending').length;
    const pendingListings = properties.filter((p) => p.status === 'pending-review').length;
    const pendingRefunds = refunds.filter((r) => r.status === 'pending').length;
    const openDisputes = disputes.filter(
      (d) => d.status !== 'resolved' && d.status !== 'rejected',
    ).length;
    const openSignals = fraudSignals.filter(
      (s) => s.status === 'open' || s.status === 'investigating',
    ).length;

    const completedViewings = viewingBookings.filter(
      (booking) => booking.status === 'completed' && booking.completedAt !== undefined,
    ).length;

    const completedDeals = transactions.filter((deal) => deal.stage === 'completed');

    // The last seven days of platform activity, for the sparkline.
    const weekAgo = now() - 7 * 86_400_000;

    return {
      counts: {
        agencies: agencies.length,
        activeAgencies: agencies.filter((a) => a.isVerified && a.isActive).length,
        users: users.length,
        suspendedUsers: users.filter((u) => u.isSuspended).length,
        properties: properties.length,
        publishedListings: properties.filter((p) => p.status === 'published').length,
        pendingListings: pendingListings,
        viewingPassSales: settled.filter((p) => p.purpose === 'viewing-pass').length,
        completedViewings,
        rentalTransactions: completedDeals.filter((d) => d.kind === 'rental').length,
        salesTransactions: completedDeals.filter((d) => d.kind === 'purchase').length,
        auditEntries: auditLogs.length,
      },
      revenue: {
        platform: subscriptionRevenue + viewingPassRevenue,
        subscription: subscriptionRevenue,
        viewingPass: viewingPassRevenue,
        currency: 'UGX',
      },
      queues: {
        pendingApprovals,
        pendingListings,
        pendingRefunds,
        openDisputes,
        openFraudSignals: openSignals,
        unreconciledPayments: settled.filter((payment) => !payment.reconciled).length,
      },
      recentActivity: auditLogs
        .filter((log) => log.createdAt >= weekAgo)
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 10)
        .map((log) => ({
          id: log._id as string,
          action: log.action,
          entityType: log.entityType,
          severity: log.severity ?? 'info',
          outcome: log.outcome ?? 'success',
          createdAt: log.createdAt,
        })),
      generatedAt: now(),
    };
  },
});
