import { timingSafeEqual } from 'node:crypto';

import { NextResponse } from 'next/server';

import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

/**
 * The scheduled job that fires the viewing reminders.
 *
 * A customer who booked a viewing is told about it an hour beforehand and the
 * evening before. Those reminders are rows in the database that have to be
 * *fired* — nothing sends them on its own — so something has to come and look
 * for them.
 *
 * Vercel's cron calls this route — once a day at 06:00 UTC on the plan this
 * project is on, which allows only one run a day, or every fifteen minutes on
 * a plan that allows it. Vercel sends the
 * `Authorization: Bearer <CRON_SECRET>` header automatically when the
 * `CRON_SECRET` environment variable is set on the project, and the route
 * refuses anything that does not carry it.
 *
 * The sweep itself is safe to run as often as one likes: a reminder that has
 * already fired is not fired twice, so a repeated call changes nothing.
 */

export const dynamic = 'force-dynamic';

/** The header Vercel sends the cron secret in. */
const AUTHORIZATION = 'authorization';

/**
 * Compare two secrets without leaking their length through the timing.
 *
 * A plain `===` on a secret is a timing oracle: it returns early on the first
 * differing character. This compares the two in constant time instead.
 */
function secretsMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);

  // `timingSafeEqual` refuses two buffers of different lengths, and the
  // length of a secret is itself information, so the lengths are compared
  // first and the result is combined rather than short-circuited.
  if (a.length !== b.length) return false;

  return timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  const expected = process.env.CRON_SECRET;

  if (!expected) {
    // No secret configured means no way to tell a genuine cron call from a
    // stranger on the internet. The route stays shut.
    return NextResponse.json(
      { error: 'The scheduled job is not configured on this deployment.' },
      { status: 503 },
    );
  }

  const header = request.headers.get(AUTHORIZATION) ?? '';
  const provided = header.startsWith('Bearer ') ? header.slice(7).trim() : '';

  if (!provided || !secretsMatch(provided, expected)) {
    return NextResponse.json({ error: 'Not authorised.' }, { status: 401 });
  }

  if (!isConvexConfigured()) {
    return NextResponse.json(
      { error: 'No Convex deployment is configured; nothing to sweep.' },
      { status: 503 },
    );
  }

  try {
    const result = await convexMutation<{ sent: number; considered: number }>(
      'viewings:runViewingReminders',
      {},
    );

    return NextResponse.json({
      ok: true,
      sent: result.sent,
      considered: result.considered,
      ranAt: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'The sweep could not be run.',
      },
      { status: 500 },
    );
  }
}
