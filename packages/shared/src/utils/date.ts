/**
 * Date helpers. All dates are stored as Unix milliseconds (UTC) and rendered
 * in East Africa Time.
 *
 * Every *day* and *month* boundary is a Kampala one, because that is the day
 * the people using the platform mean when they say "today" and "this month".
 *
 * The boundaries are computed from an explicit offset, never from the
 * machine's own time zone. A server that calls `setHours(0, 0, 0, 0)` computes
 * a different answer on a laptop in Kampala than it does on the Convex
 * runtime, and a rule whose answer depends on the machine it runs on is not a
 * rule at all — it is a rule that passes its tests on one computer and fails
 * them on another.
 */
import { TIME_ZONE, TIME_ZONE_OFFSET_MINUTES } from '../constants/uganda.js';

/** The distance between UTC and Kampala, in milliseconds. Kampala has no daylight saving. */
const KAMPALA_OFFSET_MS = TIME_ZONE_OFFSET_MINUTES * 60 * 60 * 1000;

/**
 * The moment, moved so that its UTC parts read as its Kampala wall clock.
 *
 * Reading the shifted moment's UTC fields therefore gives the Kampala year,
 * month, day and hour.
 */
function asKampala(timestamp: number): Date {
  return new Date(timestamp + KAMPALA_OFFSET_MS);
}

/** Format a timestamp as a readable date, e.g. "12 Jan 2026". */
export function formatDate(timestamp: number | null | undefined): string {
  if (!timestamp) return '—';
  return new Intl.DateTimeFormat('en-UG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: TIME_ZONE,
  }).format(new Date(timestamp));
}

/** Format a timestamp as date and time, e.g. "12 Jan 2026, 14:30". */
export function formatDateTime(timestamp: number | null | undefined): string {
  if (!timestamp) return '—';
  return new Intl.DateTimeFormat('en-UG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: TIME_ZONE,
  }).format(new Date(timestamp));
}

/** Human-friendly relative time, e.g. "3 days ago". */
export function formatRelativeTime(timestamp: number | null | undefined, now = Date.now()): string {
  if (!timestamp) return '—';
  const diffSeconds = Math.round((timestamp - now) / 1000);
  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ['year', 60 * 60 * 24 * 365],
    ['month', 60 * 60 * 24 * 30],
    ['week', 60 * 60 * 24 * 7],
    ['day', 60 * 60 * 24],
    ['hour', 60 * 60],
    ['minute', 60],
  ];

  // Hermes on some Android versions does not include this Intl constructor.
  // Listing cards render during app startup, so keep relative dates available
  // there instead of throwing and crashing the whole screen.
  if (typeof Intl.RelativeTimeFormat !== 'function') {
    for (const [unit, seconds] of units) {
      if (Math.abs(diffSeconds) >= seconds) {
        const amount = Math.round(diffSeconds / seconds);
        const count = Math.abs(amount);
        const label = `${unit}${count === 1 ? '' : 's'}`;
        return amount < 0 ? `${count} ${label} ago` : `in ${count} ${label}`;
      }
    }

    return diffSeconds > 0 ? 'in less than a minute' : 'less than a minute ago';
  }

  const formatter = new Intl.RelativeTimeFormat('en-UG', { numeric: 'auto' });
  for (const [unit, seconds] of units) {
    if (Math.abs(diffSeconds) >= seconds) {
      return formatter.format(Math.round(diffSeconds / seconds), unit);
    }
  }
  return formatter.format(diffSeconds, 'second');
}

/**
 * The start of the Kampala day containing `timestamp`.
 *
 * Midnight in Kampala, expressed in UTC milliseconds.
 */
export function startOfDay(timestamp: number): number {
  const local = asKampala(timestamp);
  return (
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - KAMPALA_OFFSET_MS
  );
}

/**
 * The start of the Kampala month containing `timestamp`.
 *
 * Midnight on the first of the month, Kampala time, expressed in UTC
 * milliseconds. This is the boundary a rent period, a usage allowance or a
 * report labelled "this month" is measured from.
 */
export function startOfMonth(timestamp: number): number {
  const local = asKampala(timestamp);
  return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - KAMPALA_OFFSET_MS;
}

/**
 * The `YYYY-MM` period key for the Kampala month containing `timestamp`.
 *
 * The key is what a rent payment is labelled with, so it has to be the month
 * the payer and the agency are both talking about.
 */
export function monthKey(timestamp: number): string {
  const local = asKampala(timestamp);
  return `${local.getUTCFullYear()}-${String(local.getUTCMonth() + 1).padStart(2, '0')}`;
}
