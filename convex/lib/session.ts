/**
 * Session and account resolution.
 *
 * The platform runs its own session table rather than relying on Convex
 * Auth, so the session token travels with the request and the account is
 * resolved from it. When no token is supplied the Convex identity is used
 * instead, which is how the platform's own administrative tooling acts.
 *
 * Everything a caller can be is derived from the database here. The role, the
 * agency membership and the session state are all read from stored
 * documents — never from anything the client sends — so a caller cannot
 * reach an action by describing themselves as somebody else.
 */
import { ConvexError } from 'convex/values';

import type { Ctx, Doc, Id, MutationCtx, QueryCtx } from './types.js';

export type UserDoc = Doc<'users'>;
export type AgencyDoc = Doc<'agencies'>;
export type SessionDoc = Doc<'sessions'>;

/** Account roles and live memberships that require a second factor. */
async function requiresMfa(ctx: Ctx, user: UserDoc): Promise<boolean> {
  if (user.role.startsWith('platform-')) return true;
  if (['agency-owner', 'agency-admin', 'agency-manager'].includes(user.role)) return true;
  const memberships = await ctx.db
    .query('agencyMemberships')
    .withIndex('by_user', (q) => q.eq('userId', user._id))
    .collect();
  return memberships.some(
    (membership) =>
      membership.isActive &&
      ['agency-owner', 'agency-admin', 'agency-manager'].includes(membership.agencyRole),
  );
}

/**
 * Resolve the signed-in user.
 *
 * Every mutation calls this first, so an unauthenticated caller can never
 * reach business logic.
 */
export async function requireUser(ctx: Ctx, token?: string): Promise<UserDoc> {
  const user = token ? await resolveSessionUser(ctx, token) : await resolveIdentityUser(ctx);

  if (!user) {
    throw new ConvexError({
      code: 'unauthenticated',
      message: 'Sign in to continue.',
    });
  }

  if (user.isSuspended) {
    throw new ConvexError({
      code: 'forbidden',
      message: 'This account has been suspended.',
    });
  }

  return user;
}

/** Resolve the signed-in user, or `null` for an anonymous caller. */
export async function getOptionalUser(ctx: Ctx, token?: string): Promise<UserDoc | null> {
  if (token) {
    const session = await ctx.db
      .query('sessions')
      .withIndex('by_token', (q) => q.eq('token', token))
      .first();

    if (!session || session.expiresAt < Date.now() || session.revokedAt) return null;

    const user = await ctx.db.get(session.userId);
    if (user && (await requiresMfa(ctx, user)) && session.mfaVerified !== true) return null;
    return user;
  }

  return resolveIdentityUser(ctx);
}

/**
 * The account a session token belongs to.
 *
 * An expired session is reported as invalid rather than deleted here — a
 * query cannot write, and the session is cleared by the housekeeping pass.
 */
export async function resolveSessionUser(ctx: Ctx, token: string): Promise<UserDoc | null> {
  const session = await ctx.db
    .query('sessions')
    .withIndex('by_token', (q) => q.eq('token', token))
    .first();

  if (!session) return null;
  if (session.expiresAt < Date.now()) return null;
  if (session.revokedAt) return null;

  const user = await ctx.db.get(session.userId);
  if (user && (await requiresMfa(ctx, user)) && session.mfaVerified !== true) return null;
  return user;
}

/**
 * The account behind the platform's own identity.
 *
 * The `authSubject` on the user document is the link back to the identity
 * provider's subject claim.
 */
export async function resolveIdentityUser(ctx: Ctx): Promise<UserDoc | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;

  const user = await ctx.db
    .query('users')
    .withIndex('by_auth_subject', (q) => q.eq('authSubject', identity.subject))
    .first();
  if (user && (await requiresMfa(ctx, user)) && identity.mfaVerified !== true) return null;
  return user;
}

/** The session a token belongs to, whether or not it is still valid. */
export async function findSession(ctx: Ctx, token: string): Promise<SessionDoc | null> {
  return ctx.db
    .query('sessions')
    .withIndex('by_token', (q) => q.eq('token', token))
    .first();
}

/** Read an agency, or throw a typed not-found error. */
export async function requireAgency(ctx: Ctx, agencyId: Id<'agencies'>): Promise<AgencyDoc> {
  const agency = await ctx.db.get(agencyId);
  if (!agency) {
    throw new ConvexError({
      code: 'not-found',
      message: 'That agency no longer exists.',
    });
  }
  return agency;
}

/**
 * The current time in milliseconds — centralised so it can be stubbed in tests.
 *
 * Rent collection turns on dates: a lease expires, a period falls late, a
 * reminder goes out. Those rules cannot be tested honestly against a clock
 * that moves while the test runs, so the clock is held here and the test
 * suite sets it to a fixed moment.
 */
let clockOverride: number | null = null;

/**
 * Hold the clock at a fixed moment, or let it run again.
 *
 * This exists for the test suite. Production code never calls it: the clock
 * is whatever the machine says it is.
 */
export function setTestClock(timestamp: number | null): void {
  clockOverride = timestamp;
}

/** The current time in milliseconds. */
export function now(): number {
  return clockOverride ?? Date.now();
}

/** Narrow a mutation context to the writable variant. */
export function asMutationCtx(ctx: Ctx): MutationCtx {
  return ctx as MutationCtx;
}

/** Narrow a context to the read-only variant. */
export function asQueryCtx(ctx: Ctx): QueryCtx {
  return ctx as QueryCtx;
}
