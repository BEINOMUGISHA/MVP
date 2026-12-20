import { ConvexError, v } from 'convex/values';

import {
  ASSIGNABLE_AGENCY_ROLES,
  effectivePermissions,
  PERMISSIONS,
  type Permission,
} from '@webinfo-net/business-logic';
import { isCustomerRole, type AgencyRole } from '@webinfo-net/shared';

import {
  listMemberships,
  now,
  requireAgencyAccess,
  requireAgencyWriteAccess,
  requireUser,
} from './lib/auth';
import { writeAudit } from './lib/audit';
import { createOpaqueToken, hashSecret, normalizeEmail } from './lib/crypto';
import { assertWithinLimit, requireWriteAccess } from './lib/subscriptions';
import { mutation, query, type Id, type MutationCtx } from './lib/types';

/**
 * Agency membership — the team.
 *
 * A membership says that a person belongs to an agency, what they may do
 * inside it and how far their reach extends. It is the only thing that grants
 * tenant-scoped authority, so every function here is careful about two
 * things:
 *
 *  1. only somebody who already holds `team:manage` may change a membership,
 *     and they may only change memberships inside their own agency;
 *  2. nobody may give away a role they do not hold themselves — an owner can
 *     create an owner, an admin can create an admin or below, and nobody can
 *     create a role above their own.
 *
 * The second rule is what stops a manager quietly promoting somebody to owner
 * and then taking the agency over.
 */

/** How long an invitation stays open. */
const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * The agency roles a caller may hand out.
 *
 * A caller may only pass on a role at or below their own.
 */
function grantableRoles(callerRole: AgencyRole): readonly AgencyRole[] {
  switch (callerRole) {
    case 'agency-owner':
      return ASSIGNABLE_AGENCY_ROLES;
    case 'agency-admin':
      return ASSIGNABLE_AGENCY_ROLES.filter((role) => role !== 'agency-owner');
    case 'agency-manager':
      return ['agent', 'property-manager', 'agency-manager'];
    default:
      return ['agent'];
  }
}

/**
 * True when the string names a permission the platform knows.
 *
 * The list of permissions is the one in the shared rules, so a permission
 * cannot be renamed in one place and left behind in another.
 */
function isPermission(value: string): value is Permission {
  return (PERMISSIONS as readonly string[]).includes(value);
}

/**
 * Read a list of permissions a caller asked for.
 *
 * The argument arrives as `v.any()`, so the list is whatever the client
 * sent: it may not be a list at all, and its entries may not be
 * permissions. Both are refused here rather than written to the database,
 * because a permission that does not exist is not a permission, and one
 * that does exist but was spelled wrongly would silently do nothing.
 *
 * `undefined` means the caller did not mention the field, which is not
 * the same as asking for an empty list.
 */
function parsePermissionList(value: unknown, field: string): Permission[] | undefined {
  if (value === undefined) return undefined;

  if (!Array.isArray(value)) {
    throw new ConvexError({
      code: 'invalid-argument',
      message: field + ' must be a list of permissions.',
    });
  }

  const permissions: Permission[] = [];

  for (const entry of value) {
    if (typeof entry !== 'string' || !isPermission(entry)) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: '"' + String(entry) + '" is not a permission.',
      });
    }

    // A permission granted twice is still one permission.
    if (!permissions.includes(entry)) permissions.push(entry);
  }

  return permissions;
}

/**
 * The members of an agency.
 *
 * Only somebody inside the agency may read this list: it shows who works
 * there, what role they hold and whether they are still active.
 */
export const listMembers = query({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'team:manage');

    const memberships = await ctx.db
      .query('agencyMemberships')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const members = await Promise.all(
      memberships.map(async (membership) => {
        const member = await ctx.db.get(membership.userId);

        return {
          membershipId: membership._id as string,
          userId: membership.userId as string,
          fullName: member?.fullName ?? 'Unknown',
          email: member?.email,
          phone: member?.phone,
          agencyRole: membership.agencyRole,
          scope: membership.scope,
          canManageListings: membership.canManageListings,
          canManageTeam: membership.canManageTeam,
          isActive: membership.isActive,
          joinedAt: membership.joinedAt,
        };
      }),
    );

    return members.sort((a, b) => a.fullName.localeCompare(b.fullName));
  },
});

/**
 * The memberships the signed-in account holds.
 */
export const myMemberships = query({
  args: { token: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const memberships = await listMemberships(ctx, user._id);

    return Promise.all(
      memberships.map(async (membership) => {
        const agency = await ctx.db.get(membership.agencyId);

        return {
          membershipId: membership._id as string,
          agencyId: membership.agencyId as string,
          agencyName: agency?.name ?? 'Unknown agency',
          agencyRole: membership.agencyRole,
          scope: membership.scope,
          canManageListings: membership.canManageListings,
          canManageTeam: membership.canManageTeam,
        };
      }),
    );
  },
});

/**
 * Bring somebody into the agency.
 *
 * When the person already has an account the membership is created straight
 * away. When they do not, an invitation is left for them, carrying the role
 * the agency has already agreed to give them.
 */
export const inviteMember = mutation({
  args: {
    agencyId: v.id('agencies'),
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const access = await requireAgencyWriteAccess(ctx, user, args.agencyId, 'team:manage');

    // Hiring is something the plan pays for: the agency may only grow its
    // team as far as its allowance says, and not at all once the
    // subscription has lapsed.
    await assertWithinLimit(ctx, args.agencyId, 'maxTeamMembers', 'team members');

    const input = args.input as {
      email?: string;
      phone?: string;
      fullName?: string;
      agencyRole?: AgencyRole;
      scope?: 'agency' | 'assigned';
      canManageListings?: boolean;
      canManageTeam?: boolean;
    };

    const role = input.agencyRole ?? 'agent';

    const callerRole = access.membership?.agencyRole;
    if (!callerRole) {
      throw new ConvexError({
        code: 'forbidden',
        message: 'You do not have permission to perform this action.',
      });
    }

    if (!grantableRoles(callerRole).includes(role)) {
      throw new ConvexError({
        code: 'forbidden',
        message: 'You cannot grant a role higher than the one you hold.',
      });
    }

    const email = input.email ? normalizeEmail(input.email) : undefined;
    const phone = input.phone;

    if (!email && !phone) {
      throw new ConvexError({
        code: 'invalid',
        message: 'An email address or a phone number is required.',
      });
    }

    const scope = input.scope ?? 'agency';
    const canManageListings = input.canManageListings ?? false;
    const canManageTeam = input.canManageTeam ?? false;

    const timestamp = now();

    // Find the account if it already exists.
    const existing = email
      ? await ctx.db
          .query('users')
          .withIndex('by_email', (q) => q.eq('email', email))
          .first()
      : await ctx.db
          .query('users')
          .withIndex('by_phone', (q) => q.eq('phone', phone!))
          .first();

    if (existing) {
      const already = await ctx.db
        .query('agencyMemberships')
        .withIndex('by_user_agency', (q) =>
          q.eq('userId', existing._id).eq('agencyId', args.agencyId),
        )
        .first();

      if (already) {
        throw new ConvexError({
          code: 'conflict',
          message: 'That person is already a member of this agency.',
        });
      }

      const membershipId = await ctx.db.insert('agencyMemberships', {
        userId: existing._id,
        agencyId: args.agencyId,
        agencyRole: role,
        scope,
        canManageListings,
        canManageTeam,
        isActive: true,
        invitedByUserId: user._id,
        invitedAt: timestamp,
        joinedAt: timestamp,
        createdAt: timestamp,
        updatedAt: timestamp,
      });

      await mirrorIntoAgentProfile(ctx, {
        userId: existing._id,
        agencyId: args.agencyId,
        role,
        canManageListings,
        canManageTeam,
        timestamp,
      });

      await writeAudit(ctx, {
        actorUserId: user._id,
        agencyId: args.agencyId,
        action: 'membership.create',
        entityType: 'agencyMembership',
        entityId: membershipId,
        targetUserId: existing._id,
        metadata: { agencyRole: role, scope },
      });

      return { membershipId, invited: false };
    }

    // No account yet — leave an invitation.
    const token = createOpaqueToken();

    const invitationId = await ctx.db.insert('agencyInvitations', {
      agencyId: args.agencyId,
      email: email ?? '',
      phone,
      fullName: input.fullName,
      agencyRole: role,
      scope,
      canManageListings,
      canManageTeam,
      tokenHash: await hashSecret(token),
      invitedByUserId: user._id,
      expiresAt: timestamp + INVITATION_TTL_MS,
      createdAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'membership.invite',
      entityType: 'agencyInvitation',
      entityId: invitationId,
      metadata: { agencyRole: role, scope },
    });

    return {
      invitationId,
      invited: true,
      // The token is only returned where the deployment allows it, so that a
      // local environment and the test suite can complete the flow without a
      // mail gateway.
      ...(process.env.AUTH_EXPOSE_OTP === 'true' ? { token } : {}),
    };
  },
});

/**
 * Accept an invitation.
 *
 * The invitation decides the role. Accepting it can never grant more than
 * the agency already offered.
 */
export const acceptInvitation = mutation({
  args: {
    invitationToken: v.string(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const invitations = await ctx.db.query('agencyInvitations').collect();
    const candidateHash = await hashSecret(args.invitationToken);
    const invitation = invitations.find(
      (entry) => entry.tokenHash === candidateHash && !entry.acceptedAt && entry.expiresAt > now(),
    );

    if (!invitation) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That invitation is not valid or has expired.',
      });
    }

    // The invitation is addressed to an email address or a number; it may
    // only be accepted by the account that holds it.
    const email = normalizeEmail(user.email);
    if (invitation.email && invitation.email !== email) {
      throw new ConvexError({
        code: 'forbidden',
        message: 'You are not authorised to accept this invitation.',
      });
    }

    const timestamp = now();

    await ctx.db.patch(invitation._id, { acceptedAt: timestamp });

    const existing = await ctx.db
      .query('agencyMemberships')
      .withIndex('by_user_agency', (q) =>
        q.eq('userId', user._id).eq('agencyId', invitation.agencyId),
      )
      .first();

    if (existing) {
      throw new ConvexError({
        code: 'conflict',
        message: 'You are already a member of this agency.',
      });
    }

    const membershipId = await ctx.db.insert('agencyMemberships', {
      userId: user._id,
      agencyId: invitation.agencyId,
      agencyRole: invitation.agencyRole,
      scope: invitation.scope,
      canManageListings: invitation.canManageListings,
      canManageTeam: invitation.canManageTeam,
      isActive: true,
      invitedByUserId: invitation.invitedByUserId,
      invitedAt: invitation.createdAt,
      joinedAt: timestamp,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await mirrorIntoAgentProfile(ctx, {
      userId: user._id,
      agencyId: invitation.agencyId,
      role: invitation.agencyRole,
      canManageListings: invitation.canManageListings,
      canManageTeam: invitation.canManageTeam,
      timestamp,
    });

    if (isCustomerRole(user.role)) {
      await ctx.db.patch(user._id, { role: invitation.agencyRole, updatedAt: timestamp });
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: invitation.agencyId,
      action: 'membership.accept',
      entityType: 'agencyMembership',
      entityId: membershipId,
      metadata: { agencyRole: invitation.agencyRole },
    });

    return { membershipId, agencyId: invitation.agencyId };
  },
});

/**
 * Change somebody's role, reach or permissions.
 *
 * The caller may only change a membership inside their own agency, and may
 * only grant a role at or below their own.
 */
export const updateMember = mutation({
  args: {
    membershipId: v.id('agencyMemberships'),
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const membership = await ctx.db.get(args.membershipId);
    if (!membership) {
      throw new ConvexError({ code: 'not-found', message: 'That member does not exist.' });
    }

    const user = await requireUser(ctx, args.token);
    const access = await requireAgencyAccess(ctx, user, membership.agencyId, 'team:manage');

    const callerRole = access.membership?.agencyRole;
    if (!callerRole) {
      throw new ConvexError({
        code: 'forbidden',
        message: 'You do not have permission to perform this action.',
      });
    }

    const input = args.input as {
      agencyRole?: AgencyRole;
      scope?: 'agency' | 'assigned';
      canManageListings?: boolean;
      canManageTeam?: boolean;
      extraPermissions?: Permission[];
      deniedPermissions?: Permission[];
      isActive?: boolean;
    };

    // Removing access remains available after expiry; adding or changing a
    // member's commercial role requires a current organisation entitlement.
    if (Object.keys(input).some((key) => key !== 'isActive') || input.isActive === true) {
      await requireWriteAccess(ctx, membership.agencyId);
    }

    if (input.agencyRole && !grantableRoles(callerRole).includes(input.agencyRole)) {
      throw new ConvexError({
        code: 'forbidden',
        message: 'You cannot grant a role higher than the one you hold.',
      });
    }

    // The permission lists arrive as `v.any()`, so the strings in them are
    // whatever the client sent. A string that is not a real permission is
    // not a permission, and writing one into the membership would leave a
    // value in the database that no rule knows how to apply.
    const extraPermissions = parsePermissionList(input.extraPermissions, 'extraPermissions');
    const deniedPermissions = parsePermissionList(input.deniedPermissions, 'deniedPermissions');

    // A permission may only be handed to somebody else if the caller holds
    // it themselves. Without this ceiling an agency admin — who may manage
    // the team — could grant themselves `subscription:manage` or
    // `ai:configure`, permissions that only the agency owner holds. The
    // role ceiling above stops the same trick through `agencyRole`; this
    // stops it through the side door.
    if (extraPermissions && extraPermissions.length > 0) {
      const callerPermissions = effectivePermissions(access);

      for (const permission of extraPermissions) {
        if (!callerPermissions.has(permission)) {
          throw new ConvexError({
            code: 'forbidden',
            message: 'You cannot grant a permission you do not hold yourself: ' + permission,
          });
        }
      }
    }

    // The last owner of an agency cannot be demoted or removed — otherwise
    // the agency could be left with nobody able to administer it.
    if ((input.agencyRole && input.agencyRole !== 'agency-owner') || input.isActive === false) {
      const owners = await ctx.db
        .query('agencyMemberships')
        .withIndex('by_agency_role', (q) =>
          q.eq('agencyId', membership.agencyId).eq('agencyRole', 'agency-owner'),
        )
        .collect();

      const activeOwners = owners.filter((owner) => owner.isActive);

      if (
        membership.agencyRole === 'agency-owner' &&
        activeOwners.length === 1 &&
        (input.isActive === false || input.agencyRole !== 'agency-owner')
      ) {
        throw new ConvexError({
          code: 'forbidden',
          message: 'An agency must always have at least one owner.',
        });
      }
    }

    const patch: Record<string, unknown> = { updatedAt: now() };

    if (input.agencyRole !== undefined) patch.agencyRole = input.agencyRole;
    if (input.scope !== undefined) patch.scope = input.scope;
    if (input.canManageListings !== undefined) patch.canManageListings = input.canManageListings;
    if (input.canManageTeam !== undefined) patch.canManageTeam = input.canManageTeam;
    if (extraPermissions !== undefined) patch.extraPermissions = extraPermissions;
    if (deniedPermissions !== undefined) patch.deniedPermissions = deniedPermissions;
    if (input.isActive !== undefined) patch.isActive = input.isActive;

    await ctx.db.patch(membership._id, patch);

    if (input.agencyRole !== undefined) {
      await mirrorIntoAgentProfile(ctx, {
        userId: membership.userId,
        agencyId: membership.agencyId,
        role: input.agencyRole,
        canManageListings: input.canManageListings ?? membership.canManageListings,
        canManageTeam: input.canManageTeam ?? membership.canManageTeam,
        timestamp: now(),
      });
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: membership.agencyId,
      action: 'membership.update',
      entityType: 'agencyMembership',
      entityId: membership._id,
      targetUserId: membership.userId,
      metadata: {
        agencyRole: input.agencyRole ?? membership.agencyRole,
        scope: input.scope ?? membership.scope,
        isActive: input.isActive ?? membership.isActive,
      },
    });

    return { membershipId: membership._id };
  },
});

/**
 * End somebody's membership.
 *
 * The membership is kept, and marked inactive, so the record of who was in
 * the agency — and when they left — survives.
 */
export const deactivateMember = mutation({
  args: {
    membershipId: v.id('agencyMemberships'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const membership = await ctx.db.get(args.membershipId);
    if (!membership) {
      throw new ConvexError({ code: 'not-found', message: 'That member does not exist.' });
    }

    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, membership.agencyId, 'team:manage');

    if (membership.userId === user._id) {
      throw new ConvexError({
        code: 'forbidden',
        message: 'You cannot remove yourself from the agency.',
      });
    }

    const owners = await ctx.db
      .query('agencyMemberships')
      .withIndex('by_agency_role', (q) =>
        q.eq('agencyId', membership.agencyId).eq('agencyRole', 'agency-owner'),
      )
      .collect();

    if (
      membership.agencyRole === 'agency-owner' &&
      owners.filter((owner) => owner.isActive).length === 1
    ) {
      throw new ConvexError({
        code: 'forbidden',
        message: 'An agency must always have at least one owner.',
      });
    }

    await ctx.db.patch(membership._id, { isActive: false, updatedAt: now() });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: membership.agencyId,
      action: 'membership.deactivate',
      entityType: 'agencyMembership',
      entityId: membership._id,
      targetUserId: membership.userId,
      severity: 'notice',
    });

    return { deactivated: true };
  },
});

/**
 * Keep the public agent profile in step with the membership.
 *
 * The profile is presentation only — it is what the public directory shows —
 * so it must never disagree with the membership about a person's role.
 */
async function mirrorIntoAgentProfile(
  ctx: MutationCtx,
  input: {
    userId: Id<'users'>;
    agencyId: Id<'agencies'>;
    role: AgencyRole;
    canManageListings: boolean;
    canManageTeam: boolean;
    timestamp: number;
  },
): Promise<void> {
  const profiles = await ctx.db
    .query('agentProfiles')
    .withIndex('by_agency_user', (q) => q.eq('agencyId', input.agencyId).eq('userId', input.userId))
    .collect();

  const existing = profiles[0];

  if (existing) {
    await ctx.db.patch(existing._id, {
      roles: [input.role],
      canManageListings: input.canManageListings,
      canManageTeam: input.canManageTeam,
      updatedAt: input.timestamp,
    });
    return;
  }

  await ctx.db.insert('agentProfiles', {
    userId: input.userId,
    agencyId: input.agencyId,
    roles: [input.role],
    canManageListings: input.canManageListings,
    canManageTeam: input.canManageTeam,
    isActive: true,
    createdAt: input.timestamp,
    updatedAt: input.timestamp,
  });
}
