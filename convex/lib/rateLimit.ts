/**
 * Throttling for the sign-in and password-recovery paths.
 *
 * Two counters are kept, and they are kept apart on purpose:
 *
 *  - the **account** counter is keyed by the account the caller named. Five
 *    failures against one account lock that account for fifteen minutes, so a
 *    single password cannot be guessed over and over against a single
 *    account.
 *  - the **address** counter is keyed by the address the request came from.
 *    Fifty failures from one address within an hour lock that address, so a
 *    single password cannot be sprayed across many accounts from one host.
 *
 * Neither counter sees the other's attack on its own, which is why both are
 * needed. The account counter cannot see an attacker who names a different
 * account on every attempt, because each account's own count stays low. The
 * address counter cannot see an attacker who moves to a different address
 * every time, because each address's own count stays low. Taken together
 * they close both.
 *
 * The address counter only counts when the caller says where the request came
 * from. A caller that cannot say is still held to the account counter.
 */
import type { MutationCtx } from './types.js';

/**
 * How many failures are allowed against one account.
 *
 * Five wrong passwords lock the account for fifteen minutes. The count is
 * taken over every address the account was tried from, so moving around
 * does not shake the lock off.
 */
export const MAX_FAILED_ATTEMPTS = 5;

/** How long a lock lasts. */
export const LOCKOUT_MS = 15 * 60 * 1000;

/** The window account failures are counted over. */
export const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;

/**
 * How many failures are allowed from one address.
 *
 * This is ten times the account limit, because an address is shared far more
 * often than an account is: an office, a café, a shop, a mobile network's
 * carrier-grade NAT. A handful of people mistyping their password behind one
 * router must not lock the whole address out, so the address limit is
 * deliberately generous — generous enough to absorb ordinary mistakes, tight
 * enough that spraying one password across dozens of accounts from one host
 * does not get far.
 */
export const MAX_FAILED_ATTEMPTS_PER_IP = 50;

/**
 * The window address failures are counted over.
 *
 * An hour, rather than the fifteen minutes the account window uses. The
 * address counter is meant to slow a sustained attack down, and a longer
 * window makes the *rate* of the attack the thing that is limited: fifty
 * attempts an hour from one address, however they are spread out.
 */
export const IP_ATTEMPT_WINDOW_MS = 60 * 60 * 1000;

/**
 * Count the failures recorded against an identifier since the window opened.
 *
 * The count is taken over every address the identifier was tried from, so an
 * attacker who moves from one address to the next cannot shake off the
 * account's own limit.
 */
export async function countRecentFailures(ctx: MutationCtx, identifier: string): Promise<number> {
  const attempts = await ctx.db
    .query('loginAttempts')
    .withIndex('by_identifier', (q) => q.eq('identifier', identifier))
    .collect();

  const cutoff = Date.now() - ATTEMPT_WINDOW_MS;

  const recent = attempts.filter((attempt) => !attempt.success && attempt.createdAt >= cutoff);

  return recent.length;
}

/**
 * Count the failures recorded against an address since the address window
 * opened.
 *
 * The count is taken over every identifier tried from the address, so it does
 * not care how many accounts the caller names. That is the whole point of the
 * counter: an attacker who rotates through a new account on every attempt
 * still fills it.
 */
export async function countRecentFailuresByIp(
  ctx: MutationCtx,
  ipAddress: string,
): Promise<number> {
  const attempts = await ctx.db
    .query('loginAttempts')
    .withIndex('by_ip', (q) => q.eq('ipAddress', ipAddress))
    .collect();

  const cutoff = Date.now() - IP_ATTEMPT_WINDOW_MS;

  const recent = attempts.filter((attempt) => !attempt.success && attempt.createdAt >= cutoff);

  return recent.length;
}

/**
 * True when the identifier is locked out, or when the address it came from
 * is.
 *
 * The two reasons are not told apart: the refusal says the same thing either
 * way, so the form cannot be used to work out which limit was reached.
 */
export async function isRateLimited(
  ctx: MutationCtx,
  identifier: string,
  ipAddress?: string,
): Promise<boolean> {
  const failures = await countRecentFailures(ctx, identifier);
  if (failures >= MAX_FAILED_ATTEMPTS) return true;

  if (ipAddress) {
    const addressFailures = await countRecentFailuresByIp(ctx, ipAddress);
    if (addressFailures >= MAX_FAILED_ATTEMPTS_PER_IP) return true;
  }

  return false;
}

/**
 * Record one sign-in attempt.
 *
 * The identifier is stored as it was given, so it must already be in its
 * canonical form — the same form the account counter is kept against. The
 * address is stored beside it, so that the address counter can be counted
 * from the same rows.
 */
export async function recordAttempt(
  ctx: MutationCtx,
  input: { identifier: string; ipAddress?: string; success: boolean },
): Promise<void> {
  await ctx.db.insert('loginAttempts', {
    identifier: input.identifier,
    ipAddress: input.ipAddress,
    success: input.success,
    createdAt: Date.now(),
  });
}

/**
 * Clear the failure count for an identifier.
 *
 * Called after a successful sign-in, so a single mistyped password does not
 * count against the account forever.
 *
 * The address counter is deliberately **not** cleared here. It is the one
 * thing that stops an attacker who owns a single account from spraying
 * guesses across the rest of the user base: if a successful sign-in wiped the
 * address's failures, one valid password would be enough to reset the
 * address's limit and start again. So only the rows of the identifier that
 * signed in are removed — and those are rows against an account the caller
 * proved they hold the password for. The failures made against every other
 * account from that address stay where they are, and the address count only
 * falls as the window passes.
 */
export async function clearFailures(ctx: MutationCtx, identifier: string): Promise<void> {
  const attempts = await ctx.db
    .query('loginAttempts')
    .withIndex('by_identifier', (q) => q.eq('identifier', identifier))
    .collect();

  for (const attempt of attempts) {
    if (!attempt.success) {
      await ctx.db.delete(attempt._id);
    }
  }
}
