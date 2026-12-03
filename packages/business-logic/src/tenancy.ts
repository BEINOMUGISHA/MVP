/**
 * Tenancy rules: billing periods, arrears and renewals.
 */
import { PAYMENT_PERIOD_MONTHS } from '@webinfo-net/shared';
import type { Payment, PaymentPeriod } from '@webinfo-net/shared';

import { escalatedRent, monthlyEquivalent, roundUgx } from './pricing.js';

export interface BillingPeriod {
  /** Inclusive start of the period, in milliseconds. */
  start: number;
  /** Exclusive end of the period, in milliseconds. */
  end: number;
  /** Amount due for the period, in shillings. */
  amount: number;
  /** Stable `YYYY-MM` label for the period. */
  key: string;
}

const MONTH_MS = 1000 * 60 * 60 * 24;

/** The `YYYY-MM` label for a timestamp. */
export function periodKey(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

/**
 * Generate every billing period of a lease.
 *
 * Periods are aligned to the start date so a lease starting on the 15th bills
 * on the 15th of each period, not on the 1st.
 */
export function generateBillingPeriods(
  startDate: number,
  endDate: number,
  rentAmount: number,
  period: PaymentPeriod,
): BillingPeriod[] {
  const months = PAYMENT_PERIOD_MONTHS[period];
  const periods: BillingPeriod[] = [];
  if (months <= 0 || endDate <= startDate) return periods;

  let cursor = startDate;
  while (cursor < endDate) {
    const end = addMonths(cursor, months);
    const boundedEnd = Math.min(end, endDate);
    periods.push({
      start: cursor,
      end: boundedEnd,
      amount: rentAmount,
      key: periodKey(cursor),
    });
    cursor = end;
  }

  return periods;
}

/** Add whole months to a timestamp, clamping to the end of the target month. */
export function addMonths(timestamp: number, months: number): number {
  const date = new Date(timestamp);
  const day = date.getUTCDate();
  const target = new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth() + months,
      1,
      date.getUTCHours(),
      date.getUTCMinutes(),
      date.getUTCSeconds(),
    ),
  );
  const daysInTargetMonth = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(day, daysInTargetMonth));
  return target.getTime();
}

/** True when the lease has already ended. */
export function isExpired(endDate: number, now = Date.now()): boolean {
  return endDate <= now;
}

/** True when the lease ends within `days` of `now`. */
export function isExpiringSoon(endDate: number, days = 60, now = Date.now()): boolean {
  const remaining = endDate - now;
  return remaining > 0 && remaining <= days * MONTH_MS;
}

/**
 * Total rent still outstanding on a lease.
 *
 * Only completed payments reduce the balance; pending and failed payments do
 * not count as settled.
 */
export function calculateArrears(
  periods: readonly BillingPeriod[],
  payments: readonly Payment[],
): number {
  const settled = new Set<string>();
  for (const payment of payments) {
    if (payment.status !== 'completed') continue;
    settled.add(periodKey(payment.periodStart));
  }

  return roundUgx(
    periods
      .filter((period) => !settled.has(period.key))
      .reduce((total, period) => total + period.amount, 0),
  );
}

/** The periods that have not yet been paid. */
export function unpaidPeriods(
  periods: readonly BillingPeriod[],
  payments: readonly Payment[],
): BillingPeriod[] {
  const settled = new Set<string>();
  for (const payment of payments) {
    if (payment.status !== 'completed') continue;
    settled.add(periodKey(payment.periodStart));
  }
  return periods.filter((period) => !settled.has(period.key));
}

/**
 * The rent for the next lease term, applying the escalation percentage.
 */
export function renewalRent(currentRent: number, escalationPercent: number): number {
  return escalatedRent(currentRent, escalationPercent);
}

/**
 * The monthly equivalent of a lease, used for comparisons and reports.
 */
export function leaseMonthlyEquivalent(rentAmount: number, period: PaymentPeriod): number {
  return monthlyEquivalent(rentAmount, PAYMENT_PERIOD_MONTHS[period]);
}

/**
 * Occupancy rate of a portfolio, given the number of occupied units and the
 * total number of units. Values are clamped to 0–1.
 */
export function occupancyRate(occupiedUnits: number, totalUnits: number): number {
  if (totalUnits <= 0) return 0;
  return Math.min(1, Math.max(0, occupiedUnits / totalUnits));
}
