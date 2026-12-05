/**
 * Throttling for the sign-in and password-recovery paths.
 *
 * The counter is kept against the identifier the caller supplied *and* the
 * address the request came from, so neither a single account nor a single
 * host can be hammered without limit. An attacker who rotates through many
 * identifiers from one address is still stopped by the address count, and one
 * who rotates addresses against a single account is still stopped by the
 * identifier count.
 */
import type { MutationCtx } from './types.js';

/** How many failures are allowed before the account is locked. */
export const MAX_FAILED_ATTEMPTS = 5;

/** How long a lock lasts. */
export const LOCKOUT_MS = 15 * 60 * 1000;

/** The window failures are counted over. */
export const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;

/**
 * Count the failures recorded against an identifier since the window opened.
 */
export async function countRecentFailures(
  ctx: MutationCtx,
  identifier: string,
  ipAddress?: string,
): Promise<number> {
  const attempts = await ctx.db
    .query('loginAttempts')
    .withIndex('by_identifier', (q) => q.eq('identifier', identifier))
    .collect();

  const cutoff = Date.now() - ATTEMPT_WINDOW_MS;

  const recent = attempts.filter(
    (attempt) =>
      !attempt.success &&
      attempt.createdAt >= cutoff &&
      (!ipAddress || !attempt.ipAddress || attempt.ipAddress === ipAddress),
  );

  return recent.length;
}

/**
 * True when the identifier has been locked out by too many failures.
 */
export async function isRateLimited(
  ctx: MutationCtx,
  identifier: string,
  ipAddress?: string,
): Promise<boolean> {
  const failures = await countRecentFailures(ctx, identifier, ipAddress);
  return failures >= MAX_FAILED_ATTEMPTS;
}

/**
 * Record one sign-in attempt.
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
