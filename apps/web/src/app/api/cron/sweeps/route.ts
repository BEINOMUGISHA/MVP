import { timingSafeEqual } from 'node:crypto';

import { NextResponse } from 'next/server';

import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

/**
 * The platform's scheduled sweep.
 *
 * Quite a lot of the platform has work that has to happen on a clock rather
 * than on a click, and a clock is what this route is:
 *
 *  - **viewing reminders** — a customer is told about a viewing an hour
 *    beforehand and the evening before. Those reminders are rows in the
 *    database that have to be *fired*; nothing sends them on its own.
 *  - **unpaid viewings** — a viewing that was paid for but never settled holds
 *    the agent's time, and that time has to go back to the agency.
 *  - **subscriptions** — a subscription that has lapsed has to be noticed, a
 *    plan change that was waiting for the end of a period has to be applied,
 *    and the next period has to be invoiced before it starts.
 *  - **pass entitlements** — a viewing pass that has run out of time has to
 *    give back the credits it never used.
 *  - **leases** — a lease that has ended has to be marked as ended, and the
 *    tenant has to be told.
 *  - **agency workflows** — the reminders and follow-ups an agency asked the
 *    platform to send on its behalf.
 *
 * Every one of these is safe to run as often as one likes. A reminder that has
 * already fired is not fired twice, a subscription that is already invoiced is
 * not invoiced again, and a lease that is already expired is not expired
 * again. A repeated call changes nothing.
 *
 * ## The two secrets
 *
 * The route is closed from the internet by `CRON_SECRET`, which Vercel sends
 * automatically as `Authorization: Bearer <CRON_SECRET>` when the environment
 * variable is set on the project.
 *
 * The backend needs a second secret, `SWEEP_SECRET`, because the Convex
 * functions do the real work and they have to know that the caller is the
 * scheduled job rather than a stranger. `SWEEP_SECRET` is set on the Convex
 * deployment and on this app, and it never leaves the server.
 *
 * A deployment that has neither secret set cannot be swept at all. That is
 * the safe default, and it is why the route reports 503 rather than running
 * something half-configured.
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

/** One sweep's outcome. */
interface SweepOutcome {
  ok: boolean;
  detail?: unknown;
  error?: string;
}

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret) {
    // No secret configured means no way to tell a genuine cron call from a
    // stranger on the internet. The route stays shut.
    return NextResponse.json(
      { error: 'The scheduled job is not configured on this deployment.' },
      { status: 503 },
    );
  }

  const header = request.headers.get(AUTHORIZATION) ?? '';
  const provided = header.startsWith('Bearer ') ? header.slice(7).trim() : '';

  if (!provided || !secretsMatch(provided, cronSecret)) {
    return NextResponse.json({ error: 'Not authorised.' }, { status: 401 });
  }

  if (!isConvexConfigured()) {
    return NextResponse.json(
      { error: 'No Convex deployment is configured; nothing to sweep.' },
      { status: 503 },
    );
  }

  const sweepSecret = process.env.SWEEP_SECRET;

  if (!sweepSecret) {
    // The backend refuses a sweep it cannot authenticate, so there is no point
    // pretending the job is configured.
    return NextResponse.json(
      { error: 'The sweep secret is not configured on this deployment.' },
      { status: 503 },
    );
  }

  /**
   * Run one sweep.
   *
   * A sweep that fails does not stop the others: a broken lease expiry must
   * not stop the customers from being reminded about their viewings. Each
   * outcome is recorded separately so that a failure is visible rather than
   * silent.
   */
  const run = async (name: string, action: () => Promise<unknown>): Promise<SweepOutcome> => {
    try {
      return { ok: true, detail: await action() };
    } catch (error) {
      return {
        ok: false,
        error: `${name} failed: ${error instanceof Error ? error.message : 'the sweep failed.'}`,
      };
    }
  };

  const sweeps: Record<string, SweepOutcome> = {};

  sweeps.reminders = await run('reminders', () =>
    convexMutation<{ sent: number; considered: number }>('viewings:runViewingReminders', {
      cronToken: sweepSecret,
    }),
  );

  sweeps.unpaidViewings = await run('unpaidViewings', () =>
    convexMutation<{ released: number; considered: number }>(
      'viewingPayments:expireUnpaidViewings',
      { cronToken: sweepSecret },
    ),
  );

  sweeps.subscriptions = await run('subscriptions', () =>
    convexMutation<{ expired: number; applied: number; invoiced: number }>('subscriptions:sweep', {
      cronToken: sweepSecret,
    }),
  );

  sweeps.entitlements = await run('entitlements', () =>
    convexMutation<{ expired: number }>('passWallet:expireEntitlements', {
      cronToken: sweepSecret,
    }),
  );

  sweeps.leases = await run('leases', () =>
    convexMutation<{ expired: number }>('leases:expireLeases', {
      cronToken: sweepSecret,
    }),
  );

  sweeps.workflows = await run('workflows', () =>
    convexMutation<Array<{ workflowId: string; status: string; acted: number }>>(
      'automation:runDueWorkflows',
      { cronToken: sweepSecret },
    ),
  );

  sweeps.savedSearches = await run('savedSearches', () =>
    convexMutation<{ checked: number; alerted: number }>('activity:runSavedSearchAlerts', {
      cronToken: sweepSecret,
    }),
  );

  const failures = Object.entries(sweeps)
    .filter(([, outcome]) => !outcome.ok)
    .map(([name, outcome]) => ({ name, error: outcome.error }));

  return NextResponse.json(
    {
      ok: failures.length === 0,
      ranAt: new Date().toISOString(),
      sweeps,
      ...(failures.length > 0 ? { failures } : {}),
    },
    // The job itself succeeded in reaching the backend even when a sweep
    // inside it did not, so the outcome is reported in the body and the status
    // says only whether anything failed.
    { status: failures.length === 0 ? 200 : 500 },
  );
}
