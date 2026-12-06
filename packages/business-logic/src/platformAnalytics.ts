/**
 * The platform's own numbers.
 *
 * Everything in this file is a pure function over plain rows. The point is
 * that the arithmetic that appears on the administration dashboard can be
 * read, argued about and tested without a database, a browser or a network.
 *
 * Two rules run through all of it:
 *
 *  - **One ledger.** Money is counted from `paymentTransactions`, which is the
 *    gateway's record of what actually happened. A subscription invoice that
 *    has never been paid is not revenue; a payment that succeeded is.
 *
 *  - **Pass-through money is not revenue.** Rent and property-management fees
 *    are money a tenant hands to an agency, and an authorised-transaction
 *    payment is money held between the parties of a deal. The platform moves
 *    it; it does not keep it. Counting it as revenue would make the platform
 *    look richer than it is, so it is reported separately and excluded from
 *    the headline.
 */

import type { MetricSeriesPoint, MetricTrend, PlatformMetrics } from '@webinfo-net/shared';

/* -------------------------------------------------------------------------- */
/* The rows this module reads                                                   */
/* -------------------------------------------------------------------------- */

/** The agency fields the numbers depend on. */
export interface AnalyticsAgency {
  isVerified: boolean;
  isActive: boolean;
  createdAt: number;
}

/** The user fields the numbers depend on. */
export interface AnalyticsUser {
  isSuspended: boolean;
  createdAt: number;
}

/** The listing fields the numbers depend on. */
export interface AnalyticsProperty {
  status: string;
  createdAt: number;
}

/** The payment fields the numbers depend on. */
export interface AnalyticsPayment {
  purpose: string;
  status: string;
  mode: string;
  amount: number;
  refundedAmount: number;
  currency: string;
  reconciled: boolean;
  createdAt: number;
  settledAt?: number;
}

/** The viewing booking fields the numbers depend on. */
export interface AnalyticsViewingBooking {
  status: string;
  createdAt: number;
  completedAt?: number;
}

/** The deal fields the numbers depend on. */
export interface AnalyticsTransaction {
  kind: string;
  stage: string;
  dealValue: number;
  currency: string;
  createdAt: number;
  completedAt?: number;
}

/** One beneficiary's share of a commission calculation. */
export interface AnalyticsCommissionLine {
  beneficiaryType: string;
  amount: number;
}

/** The commission calculation fields the numbers depend on. */
export interface AnalyticsCommissionCalculation {
  status: string;
  lines: AnalyticsCommissionLine[];
  createdAt: number;
}

/** The commission settlement fields the numbers depend on. */
export interface AnalyticsCommissionSettlement {
  beneficiaryType: string;
  status: string;
  totalAmount: number;
  createdAt: number;
  paidAt?: number;
}

/** The refund fields the numbers depend on. */
export interface AnalyticsRefund {
  status: string;
  amount: number;
  createdAt: number;
  resolvedAt?: number;
}

/** Everything the metrics are computed from. */
export interface PlatformAnalyticsInput {
  agencies: AnalyticsAgency[];
  users: AnalyticsUser[];
  properties: AnalyticsProperty[];
  payments: AnalyticsPayment[];
  viewingBookings: AnalyticsViewingBooking[];
  transactions: AnalyticsTransaction[];
  commissionCalculations: AnalyticsCommissionCalculation[];
  commissionSettlements: AnalyticsCommissionSettlement[];
  refunds: AnalyticsRefund[];
  /** The currency the money figures are reported in. */
  currency: string;
  /** When the figures were computed. */
  now: number;
}

/* -------------------------------------------------------------------------- */
/* The rules                                                                   */
/* -------------------------------------------------------------------------- */

/** A payment that actually took money. */
const SETTLED_STATUSES = new Set(['succeeded']);

/**
 * Whether a payment counts as revenue.
 *
 * A payment counts when it succeeded against real money. A sandbox payment
 * never counts, a pending one has not happened yet, and a refunded one has
 * been given back.
 */
export function countsAsRevenue(payment: AnalyticsPayment): boolean {
  if (payment.mode === 'sandbox') return false;
  if (!SETTLED_STATUSES.has(payment.status)) return false;
  return true;
}

/**
 * The money the platform actually keeps from a payment.
 *
 * The gateway amount less whatever has been refunded. A payment that was
 * charged and then fully refunded contributes nothing.
 */
export function netRevenueOf(payment: AnalyticsPayment): number {
  return Math.max(0, payment.amount - (payment.refundedAmount ?? 0));
}

/**
 * The platform's share of a commission calculation.
 *
 * Only the line that names the platform is the platform's. The lines that
 * name the agency, the agents and the referral partners are somebody else's
 * money that the platform is holding on their behalf.
 *
 * A reversed calculation contributes nothing: it has been undone.
 */
export function platformShareOf(calculation: AnalyticsCommissionCalculation): number {
  if (calculation.status !== 'recorded') return 0;
  return calculation.lines
    .filter((line) => line.beneficiaryType === 'platform')
    .reduce((total, line) => total + line.amount, 0);
}

/**
 * Whether a deal has completed.
 *
 * A deal is complete when it reached the completed stage. The value of a
 * deal that was cancelled is not a transaction and is never counted.
 */
export function isCompletedDeal(transaction: AnalyticsTransaction): boolean {
  return transaction.stage === 'completed';
}

/**
 * Whether a viewing happened.
 *
 * The booking must be completed *and* must have a completion time, so that a
 * booking that was marked complete by mistake, without a recorded time, does
 * not inflate the count.
 */
export function isCompletedViewing(booking: AnalyticsViewingBooking): boolean {
  return booking.status === 'completed' && typeof booking.completedAt === 'number';
}

/**
 * The headline figures.
 *
 * The counts are "as the platform stands right now"; the money is "everything
 * that has ever happened", because revenue is cumulative.
 */
export function computePlatformMetrics(input: PlatformAnalyticsInput): PlatformMetrics {
  const {
    agencies,
    users,
    properties,
    payments,
    viewingBookings,
    transactions,
    commissionCalculations,
    commissionSettlements,
    refunds,
    currency,
    now,
  } = input;

  const settled = payments.filter(countsAsRevenue);

  const subscriptionRevenue = sumBy(
    settled.filter((payment) => payment.purpose === 'agency-subscription'),
    netRevenueOf,
  );
  const viewingPassRevenue = sumBy(
    settled.filter((payment) => payment.purpose === 'viewing-pass'),
    netRevenueOf,
  );
  const commissionRevenue = commissionCalculations.reduce(
    (total, calculation) => total + platformShareOf(calculation),
    0,
  );

  const completedTransactions = transactions.filter(isCompletedDeal);
  const rentalTransactions = completedTransactions.filter((t) => t.kind === 'rental');
  const salesTransactions = completedTransactions.filter((t) => t.kind === 'purchase');

  return {
    totalAgencies: agencies.length,
    activeAgencies: agencies.filter((agency) => agency.isVerified && agency.isActive).length,
    totalUsers: users.length,
    activeUsers: users.filter((user) => !user.isSuspended).length,
    totalProperties: properties.length,
    publishedListings: properties.filter((property) => property.status === 'published').length,
    pendingReviewListings: properties.filter((property) => property.status === 'pending-review')
      .length,
    viewingPassSales: settled.filter((payment) => payment.purpose === 'viewing-pass').length,
    completedViewings: viewingBookings.filter(isCompletedViewing).length,
    bookedViewings: viewingBookings.filter(
      (booking) => booking.status !== 'cancelled' && booking.status !== 'no-show',
    ).length,
    rentalTransactions: rentalTransactions.length,
    salesTransactions: salesTransactions.length,
    rentalTransactionValue: sumBy(rentalTransactions, (transaction) => transaction.dealValue),
    salesTransactionValue: sumBy(salesTransactions, (transaction) => transaction.dealValue),
    platformRevenue: subscriptionRevenue + viewingPassRevenue + commissionRevenue,
    subscriptionRevenue,
    viewingPassRevenue,
    commissionRevenue,
    commissionSettlements: sumBy(
      commissionSettlements.filter(
        (settlement) => settlement.status === 'paid' || settlement.status === 'authorized',
      ),
      (settlement) => settlement.totalAmount,
    ),
    commissionOutstanding: sumBy(
      commissionCalculations.filter((calculation) => calculation.status === 'recorded'),
      (calculation) =>
        calculation.lines
          .filter((line) => line.beneficiaryType !== 'platform')
          .reduce((total, line) => total + line.amount, 0),
    ),
    refundsIssued: sumBy(
      refunds.filter((refund) => refund.status === 'completed' || refund.status === 'processed'),
      (refund) => refund.amount,
    ),
    refundsPending: sumBy(
      refunds.filter((refund) => refund.status === 'pending' || refund.status === 'requested'),
      (refund) => refund.amount,
    ),
    currency,
    generatedAt: now,
  };
}

/**
 * The change between two periods, and whether the change is good.
 *
 * `higherIsBetter` says which way the reader wants the number to move, which
 * is not always up: a rise in refunds is a rise, but it is not good news.
 */
export function computeTrend(
  current: number,
  previous: number,
  higherIsBetter: boolean = true,
): MetricTrend {
  const change = previous === 0 ? (current === 0 ? 0 : 1) : (current - previous) / previous;

  let direction: MetricTrend['direction'];
  if (change > 0.0001) direction = 'up';
  else if (change < -0.0001) direction = 'down';
  else direction = 'flat';

  return {
    current,
    previous,
    change,
    direction:
      direction === 'flat'
        ? 'flat'
        : higherIsBetter
          ? direction
          : direction === 'up'
            ? 'down'
            : 'up',
  };
}

/**
 * A daily series of a figure.
 *
 * The series is returned with one point per day in the window, including the
 * days with no activity, so that a chart draws a flat stretch rather than
 * skipping the gap.
 */
export function dailySeries(
  rows: { createdAt: number; value: number }[],
  from: number,
  to: number,
): MetricSeriesPoint[] {
  const dayMs = 86_400_000;
  const firstDay = Math.floor(from / dayMs);
  const lastDay = Math.floor(to / dayMs);

  const buckets = new Map<number, number>();
  for (let day = firstDay; day <= lastDay; day += 1) buckets.set(day, 0);

  for (const row of rows) {
    const day = Math.floor(row.createdAt / dayMs);
    if (day < firstDay || day > lastDay) continue;
    buckets.set(day, (buckets.get(day) ?? 0) + row.value);
  }

  return [...buckets.entries()].map(([period, value]) => ({ period, value }));
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

function sumBy<T>(rows: T[], value: (row: T) => number): number {
  return rows.reduce((total, row) => total + value(row), 0);
}
