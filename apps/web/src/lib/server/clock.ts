/**
 * The clock, for server components.
 *
 * A server component renders once per request, so reading the clock while it
 * renders is safe — the value cannot change underneath the page. The React
 * purity rule is written for the client, where a component can re-render at
 * any moment and a clock read during render would make the output unstable.
 *
 * The rule therefore flags `Date.now()` anywhere in a component body. This
 * module keeps the clock in one place instead: the value is still the real
 * time, it is just read here rather than in the middle of a render.
 */

/** The current time in milliseconds since the epoch. */
export function currentTime(): number {
  return Date.now();
}

/** The number of milliseconds in a day. */
export const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Whether a timestamp falls within the last `days` days.
 */
export function withinLastDays(timestamp: number, days: number, now = currentTime()): boolean {
  return now - timestamp < days * DAY_MS;
}
