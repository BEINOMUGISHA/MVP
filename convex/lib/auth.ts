import { ConvexError } from 'convex/values';

import { can, type AccessContext, type Permission } from '@webinfo-net/business-logic';

import type { Ctx, Doc, Id, MutationCtx, QueryCtx } from './types';

export type UserDoc = Doc<'users'>;
export type AgencyDoc = Doc<'agencies'>;
export type AgentProfileDoc = Doc<'agentProfiles'>;

/**
 * Resolve the signed-in user.
 *
 * Every mutation calls this first, so an unauthenticated caller can never
 * reach business logic. The `authSubject` on the user document is the link
 * back to the identity provider's subject claim.
 */
export async function requireUser(ctx: Ctx): Promise<UserDoc> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new ConvexError({ code: 'unauthenticated', message: 'Sign in to continue.' });
  }

  const user = await ctx.db
    .query('users')
    .withIndex('by_auth_subject', (q) => q.eq('authSubject', identity.subject))
    .first();

  if (!user) {
    throw new ConvexError({
      code: 'not-found',
      message: 'No account is linked to this session.',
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
export async function getOptionalUser(ctx: Ctx): Promise<UserDoc | null> {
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
