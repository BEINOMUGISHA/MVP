import { ConvexError } from 'convex/values';

import {
  can,
  canManageProperty,
  type AccessContext,
  type Permission,
} from '@webinfo-net/business-logic';

import type { Ctx, Doc, Id, MutationCtx, QueryCtx } from './types';

export type UserDoc = Doc<'users'>;
export type AgencyDoc = Doc<'agencies'>;
export type AgentProfileDoc = Doc<'agentProfiles'>;

/**
 * Resolve the signed-in user.
 *
 * The platform runs its own session table rather than relying on Convex
 * Auth, so the session token travels with the request and the account is
 * resolved from it. When no token is supplied the Convex identity is used
 * instead, which is how the platform's own administrative tooling acts.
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

    if (!session || session.expiresAt < Date.now()) return null;

    return ctx.db.get(session.userId);
  }

  return resolveIdentityUser(ctx);
}

/**
 * The account a session token belongs to.
 *
 * An expired session is reported as invalid rather than deleted here — a
 * query cannot write, and the session is cleared by the housekeeping pass.
 */
async function resolveSessionUser(ctx: Ctx, token: string): Promise<UserDoc | null> {
  const session = await ctx.db
    .query('sessions')
    .withIndex('by_token', (q) => q.eq('token', token))
    .first();

  if (!session) return null;
  if (session.expiresAt < Date.now()) return null;

  return ctx.db.get(session.userId);
}

/**
 * The account behind the platform's own identity.
 *
 * The `authSubject` on the user document is the link back to the identity
 * provider's subject claim.
 */
async function resolveIdentityUser(ctx: Ctx): Promise<UserDoc | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;

  return ctx.db
    .query('users')
    .withIndex('by_auth_subject', (q) => q.eq('authSubject', identity.subject))
    .first();
}

/**
 * Build the access context used by the shared permission rules.
 *
 * @param agencyId - The agency whose data is about to be touched.
 */
export async function buildAccessContext(
  ctx: Ctx,
  user: UserDoc,
  agencyId?: string,
): Promise<AccessContext> {
  if (user.role === 'platform-admin') {
    return { role: user.role, agencyProfile: null };
  }

  const profiles = await ctx.db
    .query('agentProfiles')
    .withIndex('by_user', (q) => q.eq('userId', user._id))
    .collect();

  const agencyProfile = agencyId
    ? (profiles.find((profile) => profile.agencyId === agencyId) ?? null)
    : (profiles[0] ?? null);

  return { role: user.role, agencyProfile };
}

/**
 * Require that the signed-in user may act inside `agencyId`.
 * Throws a typed `ConvexError` when the check fails.
 */
export async function requireAgencyAccess(
  ctx: Ctx,
  user: UserDoc,
  agencyId: Id<'agencies'>,
  permission: Permission,
): Promise<AccessContext> {
  const access = await buildAccessContext(ctx, user, agencyId as string);

  if (!can(access, permission, agencyId as string)) {
    throw new ConvexError({
      code: 'forbidden',
      message: 'You do not have permission to perform this action.',
    });
  }

  return access;
}

/**
 * Require that the signed-in user may manage one specific listing.
 *
 * This is stricter than `requireAgencyAccess`: an ordinary agent may only
 * manage the listings they created, while an agency owner, an agency admin or
 * an agent flagged as `canManageListings` may manage the whole agency
 * portfolio.
 */
export async function requirePropertyAccess(
  ctx: Ctx,
  user: UserDoc,
  property: { agencyId: Id<'agencies'>; agentId: Id<'users'> },
  permission: Permission,
): Promise<AccessContext> {
  const access = await buildAccessContext(ctx, user, property.agencyId as string);

  if (
    !canManageProperty(
      access,
      property as { agencyId: string; agentId: string },
      user._id,
      permission,
    )
  ) {
    throw new ConvexError({
      code: 'forbidden',
      message: 'You are not authorised to manage this listing.',
    });
  }

  return access;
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

/** The current time in milliseconds — centralised so it can be stubbed in tests. */
export function now(): number {
  return Date.now();
}

/** Narrow a mutation context to the writable variant. */
export function asMutationCtx(ctx: Ctx): MutationCtx {
  return ctx as MutationCtx;
}

/** Narrow a context to the read-only variant. */
export function asQueryCtx(ctx: Ctx): QueryCtx {
  return ctx as QueryCtx;
}
