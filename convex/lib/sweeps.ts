/**
 * The scheduled sweeps.
 *
 * Several parts of the platform have work that has to happen on a clock rather
 * than on a click: a subscription that has lapsed has to be noticed, a lease
 * that has ended has to be marked as ended, a viewing pass that has run out of
 * time has to lose the credits it never used, and an agency's workflows have to
 * be run.
 *
 * The scheduled job has no signed-in session, so it cannot pass the ordinary
 * permission checks. Instead it holds a secret that is stored as the
 * `SWEEP_SECRET` environment variable on the deployment. A deployment that has
 * no `SWEEP_SECRET` cannot be swept at all, which is the safe default.
 *
 * The secret decides *who is asking*. It never decides *what happens*: the
 * sweep that the job runs is the same code, and the same rules, as the one an
 * administrator triggers by hand.
 */
import { ConvexError } from 'convex/values';

import { safeEqual } from './crypto';
import type { Ctx, Id } from './types';

/**
 * The platform roles, most privileged first.
 *
 * The scheduled job acts as the platform itself, so it needs an account to be
 * recorded against. The first platform administrator on file stands in for the
 * platform in the audit trail.
 */
const PLATFORM_ROLES = [
  'platform-super-admin',
  'platform-admin',
  'platform-support-admin',
] as const;

/**
 * Read the sweep secret from the deployment's environment.
 *
 * A deployment that has no `SWEEP_SECRET` cannot be swept — that is the
 * default, and it is the safe one.
 *
 * The Convex runtime exposes deployment environment variables through a
 * `process.env` shim. The backend deliberately compiles without the Node type
 * definitions, so the shim is read off `globalThis` rather than declared as a
 * global.
 */
export function readSweepSecret(): string | null {
  const runtime = (
    globalThis as unknown as {
      process?: { env?: Record<string, string | undefined> };
    }
  ).process;

  const secret = runtime?.env?.SWEEP_SECRET;
  return secret && secret.length > 0 ? secret : null;
}

/**
 * Whether the caller is the scheduled job rather than a signed-in person.
 *
 * A missing secret on the deployment means the answer is always no, so a
 * deployment that was never configured cannot be swept by accident.
 */
export function isScheduledRun(cronToken: string | undefined): boolean {
  if (!cronToken) return false;

  const expected = readSweepSecret();
  if (!expected) return false;

  return safeEqual(cronToken, expected);
}

/**
 * The account a scheduled run is recorded against.
 *
 * The audit trail and the credit ledger both ask who caused a movement, and a
 * scheduled run has no person behind it. The platform's own administrator
 * stands in, so the record says what happened without inventing a user.
 */
export async function platformActorId(ctx: Ctx): Promise<Id<'users'>> {
  for (const role of PLATFORM_ROLES) {
    const user = await ctx.db
      .query('users')
      .withIndex('by_role', (q) => q.eq('role', role))
      .first();

    if (user) return user._id;
  }

  throw new ConvexError({
    code: 'failed-precondition',
    message:
      'No platform administrator account exists, so the scheduled job has nobody to act as. Create one before enabling the schedule.',
  });
}
