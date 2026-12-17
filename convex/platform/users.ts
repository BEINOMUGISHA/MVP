/**
 * People: the accounts on the platform and the decisions made about them.
 *
 * Three queues live here, and they are separate on purpose:
 *
 *  - **User management** is about access. Suspending an account stops it
 *    signing in; changing a role changes what it may do.
 *  - **Agent verification** is about whether a person may trade. It is the
 *    identity check, and it is what a regulator asks about.
 *  - **Landlord verification** is about the person who owns the property.
 *
 * An account's identity being verified does not make it a landlord, and a
 * landlord being verified does not make it an agent. The queues are kept
 * apart so that each decision is made on its own evidence.
 */
import { v } from 'convex/values';
import { ConvexError } from 'convex/values';

import { now } from '../lib/auth.js';
import { mutation, query, type MutationCtx } from '../lib/types.js';
import {
  indexAgencies,
  indexUsers,
  matchesSearch,
  paginate,
  recordDecision,
  requirePlatformDecider,
  requirePlatformReader,
  type ListArgs,
} from './lib.js';

/** Keep at least one usable platform root account after a governance change. */
async function assertAnotherActiveSuperAdmin(
  ctx: MutationCtx,
  exceptUserId: string,
): Promise<void> {
  const admins = await ctx.db
    .query('users')
    .withIndex('by_role', (q) => q.eq('role', 'platform-super-admin'))
    .collect();
  const remaining = admins.filter((user) => user._id !== exceptUserId && !user.isSuspended);

  if (remaining.length === 0) {
    throw new ConvexError({
      code: 'invalid-argument',
      message: 'The last active platform super administrator cannot be removed or suspended.',
    });
  }
}

/**
 * Every account on the platform.
 *
 * The list carries the account's agency membership, because an account on
 * its own says very little — what matters is where it can act and as whom.
 */
export const listUsers = query({
  args: {
    token: v.optional(v.string()),
    /** Narrows the list to one role. */
    role: v.optional(v.string()),
    /** Narrows the list to suspended or active accounts. */
    state: v.optional(v.string()),
    /** Narrows the list to one identity-verification state. */
    kycStatus: v.optional(v.string()),
    search: v.optional(v.string()),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const reader = await requirePlatformReader(ctx, args.token);
    const canReadPersonalData = reader.role === 'platform-super-admin';

    const [users, memberships, agencies] = await Promise.all([
      ctx.db.query('users').collect(),
      ctx.db.query('agencyMemberships').collect(),
      indexAgencies(ctx),
    ]);

    const membershipByUser = new Map<
      string,
      { agencyId: string; agencyRole: string; isActive: boolean }[]
    >();
    for (const membership of memberships) {
      const key = membership.userId as string;
      const existing = membershipByUser.get(key) ?? [];
      existing.push({
        agencyId: membership.agencyId as string,
        agencyRole: membership.agencyRole,
        isActive: membership.isActive,
      });
      membershipByUser.set(key, existing);
    }

    const rows = users.map((user) => {
      const userMemberships = membershipByUser.get(user._id as string) ?? [];

      return {
        id: user._id as string,
        ...(canReadPersonalData
          ? { fullName: user.fullName, email: user.email, phone: user.phone }
          : {}),
        role: user.role,
        isVerified: user.isVerified,
        isSuspended: user.isSuspended,
        kycStatus: user.kycStatus,
        ...(canReadPersonalData
          ? {
              emailVerifiedAt: user.emailVerifiedAt,
              phoneVerifiedAt: user.phoneVerifiedAt,
              lastLoginAt: user.lastLoginAt,
              lockedUntil: user.lockedUntil,
              failedLoginCount: user.failedLoginCount,
            }
          : {}),
        defaultAgencyId: user.defaultAgencyId as string | undefined,
        defaultAgencyName: user.defaultAgencyId
          ? agencies.get(user.defaultAgencyId as string)?.name
          : undefined,
        memberships: userMemberships.map((membership) => ({
          ...membership,
          agencyName: agencies.get(membership.agencyId)?.name ?? 'Unknown agency',
        })),
        membershipCount: userMemberships.length,
        createdAt: user.createdAt,
        searchName: user.fullName,
        searchEmail: user.email,
        searchPhone: user.phone,
      };
    });

    const filtered = rows.filter((row) => {
      if (args.role && args.role !== 'all' && row.role !== args.role) return false;
      if (args.state === 'suspended' && !row.isSuspended) return false;
      if (args.state === 'active' && row.isSuspended) return false;
      if (args.kycStatus && args.kycStatus !== 'all' && row.kycStatus !== args.kycStatus)
        return false;
      return matchesSearch(args.search, [
        row.searchName,
        row.searchEmail,
        row.searchPhone,
        row.defaultAgencyName,
      ]);
    });

    return paginate(
      filtered
        .map(({ searchName: _searchName, searchEmail: _searchEmail, searchPhone: _searchPhone, ...row }) => row)
        .sort((a, b) => b.createdAt - a.createdAt),
      args as ListArgs,
    );
  },
});

/**
 * Suspend an account, or let it back in.
 *
 * Suspending does not delete anything and it does not sign the account out
 * of sessions it has already opened: it stops new sign-ins and it is the
 * first thing a platform administrator reaches for when an account is
 * misused.
 */
export const setUserSuspended = mutation({
  args: {
    token: v.optional(v.string()),
    userId: v.id('users'),
    isSuspended: v.boolean(),
    /** Why the account is being suspended or restored. */
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const actor = await requirePlatformDecider(ctx, args.token);

    const target = await ctx.db.get(args.userId);
    if (!target) {
      throw new ConvexError({ code: 'not-found', message: 'That account no longer exists.' });
    }

    if (target._id === actor._id) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'You cannot suspend your own account.',
      });
    }

    if (target.role === 'platform-super-admin' && args.isSuspended && !target.isSuspended) {
      await assertAnotherActiveSuperAdmin(ctx, target._id as string);
    }

    // A platform role is the authority that is being used to suspend. Taking
    // it away from somebody else needs to be a deliberate, separate act, so
    // that one mistake cannot quietly strip the platform of its administrators.
    if (target.role.startsWith('platform-') && target.role !== 'platform-super-admin') {
      if (actor.role !== 'platform-super-admin') {
        throw new ConvexError({
          code: 'forbidden',
          message: 'Only a platform super administrator may suspend a staff account.',
        });
      }
    }

    await ctx.db.patch(args.userId, {
      isSuspended: args.isSuspended,
      updatedAt: now(),
    });

    await recordDecision(ctx, actor, {
      action: args.isSuspended ? 'user.suspend' : 'user.restore',
      entityType: 'user',
      entityId: args.userId as string,
      targetUserId: args.userId,
      metadata: { email: target.email, reason: args.reason },
      severity: 'warning',
    });

    return { userId: args.userId as string, isSuspended: args.isSuspended };
  },
});

/**
 * Change the role of an account.
 *
 * The role decides what an account may do, so this is one of the most
 * consequential actions in the platform. It is refused for the caller's own
 * account, which prevents an administrator from locking themselves out of
 * the very screen they are using.
 */
export const setUserRole = mutation({
  args: {
    token: v.optional(v.string()),
    userId: v.id('users'),
    role: v.union(
      v.literal('platform-super-admin'),
      v.literal('platform-support-admin'),
      v.literal('platform-admin'),
      v.literal('agency-owner'),
      v.literal('agency-admin'),
      v.literal('agency-manager'),
      v.literal('property-manager'),
      v.literal('agent'),
      v.literal('landlord'),
      v.literal('tenant'),
      v.literal('buyer'),
      v.literal('property-seeker'),
      v.literal('customer'),
    ),
    /** Why the role is changing. */
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const actor = await requirePlatformDecider(ctx, args.token);

    const target = await ctx.db.get(args.userId);
    if (!target) {
      throw new ConvexError({ code: 'not-found', message: 'That account no longer exists.' });
    }

    if (target._id === actor._id) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'You cannot change your own role.',
      });
    }

    if (target.role === args.role) {
      return { userId: args.userId as string, role: args.role };
    }

    if (
      target.role === 'platform-super-admin' &&
      args.role !== 'platform-super-admin' &&
      !target.isSuspended
    ) {
      await assertAnotherActiveSuperAdmin(ctx, target._id as string);
    }

    await ctx.db.patch(args.userId, {
      role: args.role,
      updatedAt: now(),
    });

    await recordDecision(ctx, actor, {
      action: 'user.role.change',
      entityType: 'user',
      entityId: args.userId as string,
      targetUserId: args.userId,
      metadata: { email: target.email, from: target.role, to: args.role, reason: args.reason },
      severity: 'critical',
    });

    return { userId: args.userId as string, role: args.role };
  },
});

/**
 * The agents waiting to have their identity checked.
 *
 * The agent's own agency has already confirmed who they are; what the
 * platform adds is the check that the identity document belongs to the
 * person, and that the person is who they say they are.
 */
export const listAgentVerifications = query({
  args: {
    token: v.optional(v.string()),
    status: v.optional(v.string()),
    search: v.optional(v.string()),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const reader = await requirePlatformReader(ctx, args.token);
    const canReadPersonalData = reader.role === 'platform-super-admin';

    const [users, profiles, agencies] = await Promise.all([
      ctx.db.query('users').collect(),
      ctx.db.query('agentProfiles').collect(),
      indexAgencies(ctx),
    ]);

    const profileByUser = new Map(profiles.map((profile) => [profile.userId as string, profile]));

    const rows = users
      .filter((user) => profileByUser.has(user._id as string))
      .map((user) => {
        const profile = profileByUser.get(user._id as string)!;
        return {
          id: user._id as string,
          ...(canReadPersonalData
            ? { fullName: user.fullName, email: user.email, phone: user.phone }
            : {}),
          kycStatus: user.kycStatus,
          isVerified: user.isVerified,
          isSuspended: user.isSuspended,
          agencyId: profile.agencyId as string,
          agencyName: agencies.get(profile.agencyId as string)?.name ?? 'Unknown agency',
          title: profile.title,
          specialisations: profile.specialisations,
          profileId: profile._id as string,
          ...(canReadPersonalData ? { lastLoginAt: user.lastLoginAt } : {}),
          searchName: user.fullName,
          searchEmail: user.email,
          createdAt: user.createdAt,
        };
      });

    const filtered = rows.filter((row) => {
      if (args.status && args.status !== 'all' && row.kycStatus !== args.status) return false;
      return matchesSearch(args.search, [row.searchName, row.searchEmail, row.agencyName]);
    });

    return paginate(
      filtered
        .map(({ searchName: _searchName, searchEmail: _searchEmail, ...row }) => row)
        .sort((a, b) => b.createdAt - a.createdAt),
      args as ListArgs,
    );
  },
});

/**
 * Decide whether an agent's identity is verified.
 *
 * This is the platform's own identity check on a person who will handle
 * other people's money and property. The decision is recorded against the
 * account and written to the audit trail.
 */
export const decideAgentVerification = mutation({
  args: {
    token: v.optional(v.string()),
    userId: v.id('users'),
    decision: v.union(v.literal('verified'), v.literal('rejected')),
    /** Why. Recorded against the account. */
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const actor = await requirePlatformDecider(ctx, args.token);

    const user = await ctx.db.get(args.userId);
    if (!user) {
      throw new ConvexError({ code: 'not-found', message: 'That account no longer exists.' });
    }

    const profile = await ctx.db
      .query('agentProfiles')
      .withIndex('by_user', (q) => q.eq('userId', args.userId))
      .first();

    if (!profile) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That account is not an agent on any agency.',
      });
    }

    const timestamp = now();

    await ctx.db.patch(args.userId, {
      kycStatus: args.decision,
      isVerified: args.decision === 'verified',
      updatedAt: timestamp,
    });

    await recordDecision(ctx, actor, {
      action: `agent.verification.${args.decision}`,
      entityType: 'user',
      entityId: args.userId as string,
      agencyId: profile.agencyId,
      targetUserId: args.userId,
      metadata: { email: user.email, fullName: user.fullName, notes: args.notes },
      severity: 'notice',
    });

    return { userId: args.userId as string, kycStatus: args.decision };
  },
});

/**
 * The landlords waiting to be checked.
 *
 * A landlord is a person or a company that owns the property. Verifying one
 * confirms the identity documents and the bank details that the money will
 * be paid to.
 */
export const listLandlordVerifications = query({
  args: {
    token: v.optional(v.string()),
    status: v.optional(v.string()),
    search: v.optional(v.string()),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const reader = await requirePlatformReader(ctx, args.token);
    const canReadPersonalData = reader.role === 'platform-super-admin';

    const [landlords, agencies, users] = await Promise.all([
      ctx.db.query('landlords').collect(),
      indexAgencies(ctx),
      indexUsers(ctx),
    ]);

    const rows = landlords.map((landlord) => ({
      id: landlord._id as string,
      ...(canReadPersonalData
        ? {
            fullName: landlord.fullName,
            companyName: landlord.companyName,
            email: landlord.email,
            phone: landlord.phone,
            nationalIdNumber: landlord.nationalIdNumber,
            tinNumber: landlord.tinNumber,
            linkedUserId: landlord.userId as string | undefined,
            linkedUserName: landlord.userId ? users.get(landlord.userId as string) : undefined,
          }
        : {}),
      district: landlord.district,
      isVerified: landlord.isVerified,
      agencyId: landlord.agencyId as string,
      agencyName: agencies.get(landlord.agencyId as string)?.name ?? 'Unknown agency',
      createdAt: landlord.createdAt,
      searchName: landlord.fullName,
      searchCompany: landlord.companyName,
      searchEmail: landlord.email,
      searchPhone: landlord.phone,
    }));

    const filtered = rows.filter((row) => {
      if (args.status === 'verified' && !row.isVerified) return false;
      if (args.status === 'unverified' && row.isVerified) return false;
      return matchesSearch(args.search, [
        row.searchName,
        row.searchCompany,
        row.searchEmail,
        row.searchPhone,
        row.agencyName,
      ]);
    });

    return paginate(
      filtered
        .map(({ searchName: _searchName, searchCompany: _searchCompany, searchEmail: _searchEmail, searchPhone: _searchPhone, ...row }) => row)
        .sort((a, b) => b.createdAt - a.createdAt),
      args as ListArgs,
    );
  },
});

/**
 * Decide whether a landlord is verified.
 *
 * The landlord's own agency holds the identity documents; the platform's
 * decision is recorded here so that the two agree on whether the person who
 * owns the property is known.
 */
export const decideLandlordVerification = mutation({
  args: {
    token: v.optional(v.string()),
    landlordId: v.id('landlords'),
    isVerified: v.boolean(),
    /** Why. Recorded against the landlord. */
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const actor = await requirePlatformDecider(ctx, args.token);

    const landlord = await ctx.db.get(args.landlordId);
    if (!landlord) {
      throw new ConvexError({ code: 'not-found', message: 'That landlord no longer exists.' });
    }

    await ctx.db.patch(args.landlordId, {
      isVerified: args.isVerified,
      notes: args.notes ?? landlord.notes,
      updatedAt: now(),
    });

    await recordDecision(ctx, actor, {
      action: args.isVerified ? 'landlord.verify' : 'landlord.unverify',
      entityType: 'landlord',
      entityId: args.landlordId as string,
      agencyId: landlord.agencyId,
      metadata: {
        fullName: landlord.fullName,
        companyName: landlord.companyName,
        notes: args.notes,
      },
      severity: 'notice',
    });

    return { landlordId: args.landlordId as string, isVerified: args.isVerified };
  },
});

/**
 * How many accounts are in each state.
 *
 * Used by the overview screen to answer "is anything wrong?" in one line.
 */
export const userCounts = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requirePlatformReader(ctx, args.token);

    const users = await ctx.db.query('users').collect();

    let suspended = 0;
    let locked = 0;
    let unverified = 0;
    let pending = 0;
    let platformStaff = 0;

    const timestamp = now();

    for (const user of users) {
      if (user.isSuspended) suspended += 1;
      if (user.lockedUntil && user.lockedUntil > timestamp) locked += 1;
      if (!user.isVerified) unverified += 1;
      if (user.kycStatus === 'pending') pending += 1;
      if (user.role.startsWith('platform-')) platformStaff += 1;
    }

    return {
      total: users.length,
      suspended,
      locked,
      unverified,
      pending,
      platformStaff,
    };
  },
});
