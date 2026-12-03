/**
 * Date helpers. All dates are stored as Unix milliseconds (UTC) and rendered
 * in East Africa Time.
 */
import { TIME_ZONE } from '../constants/uganda.js';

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

  const formatter = new Intl.RelativeTimeFormat('en-UG', { numeric: 'auto' });
  for (const [unit, seconds] of units) {
    if (Math.abs(diffSeconds) >= seconds) {
      return formatter.format(Math.round(diffSeconds / seconds), unit);
    }
  }
  return formatter.format(diffSeconds, 'second');
}

/** Start of the month containing `timestamp` (UTC milliseconds). */
export function startOfMonth(timestamp: number): number {
  const date = new Date(timestamp);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
}

/** The `YYYY-MM` period key used to label a rent payment. */
export function monthKey(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}
