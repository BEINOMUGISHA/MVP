/**
 * Dashboard aggregation rules.
 *
 * The agency dashboard and the agent dashboard answer the same kinds of
 * question — how much came in, how many are booked today, what share of
 * enquiries turned into viewings — so the arithmetic lives here instead of
 * being written out again in every backend query.
 *
 * Every rule in this file is pure. It takes numbers and timestamps and returns
 * numbers and timestamps, and nothing here touches the database. That is what
 * lets the backend and the browser agree on what the numbers mean.
 */

/**
 * Uganda is UTC+3 all year round.
 *
 * There is no daylight saving to model, so a fixed offset is exact rather than
 * an approximation. That matters, because "today's viewings" has to mean today
 * in Kampala and not today in whichever timezone the server happens to run in.
 */
export const UGANDA_UTC_OFFSET_MINUTES = 180;

/** The length of a day in milliseconds. */
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * A half-open span of time.
 *
 * `start` is inside the window and `end` is outside it, so a window for a
 * whole day covers exactly the 86,400,000 milliseconds of that day and the
 * next day's first millisecond belongs to the next window.
 */
export interface Window {
  /** The first millisecond inside the window. */
  start: number;
  /** The first millisecond after the window. */
  end: number;
}

/** The direction a metric moved between two periods. */
export type TrendDirection = 'up' | 'down' | 'flat';

/** How a metric moved between the current period and the one before it. */
export interface Trend {
  /** Which way it moved. */
  direction: TrendDirection;
  /** The change as a percentage, signed. Zero when there is no base to compare. */
  percentage: number;
}

/** A conversion, expressed both as a fraction and as a share of a whole. */
export interface Conversion {
  /** The share that converted, from 0 to 100. */
  percentage: number;
  /** How many converted. */
  numerator: number;
  /** How many there were to convert. */
  denominator: number;
}

/** How a commission on a deal is divided between the agency and the agent. */
export interface CommissionSplit {
  /** The agency's share of the deal. */
  agencyAmount: number;
  /** The agent's share of the deal. */
  agentAmount: number;
  /** The agency percentage used, from 0 to 100. */
  agencyRate: number;
  /** The agent percentage used, from 0 to 100. */
  agentRate: number;
}

/* -------------------------------------------------------------------------- */
/* Periods                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * The start of the day containing `timestamp`, in Uganda time.
 *
 * The trick is to shift the instant forward by the offset, read the calendar
 * fields off the shifted clock as if they were UTC fields, and then shift
 * back. Uganda has no daylight saving, so this is exact.
 */
function ugandaStartOfDay(timestamp: number): number {
  const shifted = new Date(timestamp + UGANDA_UTC_OFFSET_MINUTES * 60_000);

  const midnight = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate());

  return midnight - UGANDA_UTC_OFFSET_MINUTES * 60_000;
}

/** The window covering the whole Uganda day containing `timestamp`. */
export function ugandaDayWindow(timestamp: number = Date.now()): Window {
  const start = ugandaStartOfDay(timestamp);

  return { start, end: start + DAY_MS };
}

/** The window covering the whole Uganda month containing `timestamp`. */
export function ugandaMonthWindow(timestamp: number = Date.now()): Window {
  const shifted = new Date(timestamp + UGANDA_UTC_OFFSET_MINUTES * 60_000);

  const start =
    Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), 1) -
    UGANDA_UTC_OFFSET_MINUTES * 60_000;

  const end =
    Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, 1) -
    UGANDA_UTC_OFFSET_MINUTES * 60_000;

  return { start, end };
}

/**
 * The window covering the last `days` Uganda days, ending with the day that
 * contains `timestamp`.
 */
export function ugandaTrailingDaysWindow(days: number, timestamp: number = Date.now()): Window {
  const today = ugandaDayWindow(timestamp);
  const span = Math.max(1, Math.floor(days));

  return { start: today.start - (span - 1) * DAY_MS, end: today.end };
}

/** The window covering the whole Uganda year containing `timestamp`. */
export function ugandaYearWindow(timestamp: number = Date.now()): Window {
  const shifted = new Date(timestamp + UGANDA_UTC_OFFSET_MINUTES * 60_000);

  const start = Date.UTC(shifted.getUTCFullYear(), 0, 1) - UGANDA_UTC_OFFSET_MINUTES * 60_000;

  const end = Date.UTC(shifted.getUTCFullYear() + 1, 0, 1) - UGANDA_UTC_OFFSET_MINUTES * 60_000;

  return { start, end };
}

/** Whether a timestamp falls inside a window. */
export function isWithin(timestamp: number, window: Window): boolean {
  return timestamp >= window.start && timestamp < window.end;
}

/** How many of the given timestamps fall inside a window. */
export function countWithin(timestamps: readonly number[], window: Window): number {
  return timestamps.reduce(
    (total, timestamp) => (isWithin(timestamp, window) ? total + 1 : total),
    0,
  );
}

/* -------------------------------------------------------------------------- */
/* Rates and trends                                                             */
/* -------------------------------------------------------------------------- */

/**
 * A share of a whole, as a percentage from 0 to 100.
 *
 * An empty whole gives zero rather than a division by zero, because a
 * dashboard that reads "100% of nothing" is worse than one that reads "0%".
 */
export function percentageOf(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;

  const share = (numerator / denominator) * 100;

  return Math.round(share * 10) / 10;
}

/**
 * A conversion rate.
 *
 * `numerator` is how many converted and `denominator` is how many there were
 * in total, so the result is the share that converted.
 */
export function conversionRate(numerator: number, denominator: number): Conversion {
  return {
    percentage: percentageOf(numerator, denominator),
    numerator,
    denominator,
  };
}

/**
 * How a metric moved between two periods.
 *
 * When the earlier period was zero the change cannot be expressed as a
 * percentage, so the direction is reported and the percentage is left at zero
 * rather than being shown as an infinite jump.
 */
export function percentageChange(current: number, previous: number): Trend {
  if (previous === 0) {
    if (current === 0) return { direction: 'flat', percentage: 0 };
    return { direction: 'up', percentage: 0 };
  }

  const change = ((current - previous) / previous) * 100;
  const rounded = Math.round(change * 10) / 10;

  if (rounded > 0) return { direction: 'up', percentage: rounded };
  if (rounded < 0) return { direction: 'down', percentage: rounded };

  return { direction: 'flat', percentage: 0 };
}

/* -------------------------------------------------------------------------- */
/* Commission                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Divide a commission on a deal between the agency and the agent.
 *
 * The agency rate is the headline rate the agency advertises and the agent
 * rate is the share of it that goes to the agent. Anything the two rates do
 * not cover stays with the agency, which is how a house cut works.
 *
 * Amounts are rounded to the nearest shilling, because Ugandan shillings have
 * no minor unit and a commission of 62,499.5 shillings is not money.
 */
export function splitCommission(
  dealAmount: number,
  agencyRate: number,
  agentRate: number,
): CommissionSplit {
  const agency = Math.round((dealAmount * agencyRate) / 100);
  const agent = Math.round((dealAmount * agentRate) / 100);

  return {
    agencyAmount: agency,
    agentAmount: agent,
    agencyRate,
    agentRate,
  };
}

/**
 * The commission earned on a deal at a given rate.
 */
export function commissionOn(dealAmount: number, rate: number): number {
  return Math.round((dealAmount * rate) / 100);
}

/* -------------------------------------------------------------------------- */
/* Occupancy                                                                    */
/* -------------------------------------------------------------------------- */

/** How an agency's portfolio is divided between available and occupied. */
export interface Occupancy {
  /** Listings whose availability says they can be occupied now. */
  available: number;
  /** Listings that are occupied or already let. */
  occupied: number;
  /** Every listing counted. */
  total: number;
  /** The share that is occupied, from 0 to 100. */
  occupancyRate: number;
  /** The share that is available, from 0 to 100. */
  availabilityRate: number;
}

/**
 * Work out the occupancy of a portfolio.
 *
 * The three numbers always add up: available plus occupied is the total, and
 * the total is whatever was counted.
 */
export function occupancyOf(available: number, occupied: number): Occupancy {
  const total = available + occupied;

  return {
    available,
    occupied,
    total,
    occupancyRate: percentageOf(occupied, total),
    availabilityRate: percentageOf(available, total),
  };
}

/* -------------------------------------------------------------------------- */
/* Collection helpers                                                           */
/* -------------------------------------------------------------------------- */

/** The sum of the numbers a projection produced. */
export function sumBy<T>(items: readonly T[], project: (item: T) => number): number {
  return items.reduce((total, item) => total + project(item), 0);
}

/**
 * Group items by a key, preserving the order each key was first seen in.
 *
 * Used to bucket rows by status or by month without sorting them again
 * afterwards.
 */
export function groupBy<T, K extends string>(
  items: readonly T[],
  project: (item: T) => K,
): Record<K, T[]> {
  const groups = {} as Record<K, T[]>;

  for (const item of items) {
    const key = project(item);
    const bucket = groups[key];

    if (bucket) bucket.push(item);
    else groups[key] = [item];
  }

  return groups;
}
