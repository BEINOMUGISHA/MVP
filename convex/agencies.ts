import { v } from 'convex/values';

import { isCustomerRole } from '@webinfo-net/shared';
import { uniqueSlug } from '@webinfo-net/shared';
import { createAgencySchema } from '@webinfo-net/validation';

import { now, getOptionalUser, listMemberships, requireUser } from './lib/auth';
import { writeAudit } from './lib/audit';
import { toAgentSummary, toAgencySummary, type AgentSummary } from './lib/public';
import { provisionTrialSubscription } from './lib/subscriptions';
import { mutation, query } from './lib/types';

/**
 * Active agencies.
 *
 * The public directory shows verified agencies first, then the rest by name,
 * so the top of the list is always the agencies that have been vetted.
 */
export const listAgencies = query({
  args: {
    limit: v.optional(v.number()),
    verifiedOnly: v.optional(v.boolean()),
    search: v.optional(v.string()),
    district: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const agencies = await ctx.db
      .query('agencies')
      .withIndex('by_active', (q) => q.eq('isActive', true))
      .collect();

    const needle = args.search?.trim().toLowerCase();

    const filtered = agencies.filter((agency) => {
      if (args.verifiedOnly && !agency.isVerified) return false;
      if (args.district && agency.district !== args.district) return false;

      if (needle) {
        const haystack = [agency.name, agency.description, agency.address]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(needle)) return false;
      }

      return true;
    });

    const sorted = filtered.sort((a, b) => {
      if (a.isVerified !== b.isVerified) return a.isVerified ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

    // The limit belongs to the caller, so it is clamped rather than trusted.
    const limit = Math.min(Math.max(Math.trunc(args.limit ?? 50), 1), 100);

    const limited = sorted.slice(0, limit);

    // Attach the listing count so the directory can show how big each
    // agency's portfolio is without a second round trip.
    const items = await Promise.all(
      limited.map(async (agency) => {
        const properties = await ctx.db
          .query('properties')
          .withIndex('by_agency', (q) => q.eq('agencyId', agency._id))
          .collect();

        const profiles = await ctx.db
          .query('agentProfiles')
          .withIndex('by_agency', (q) => q.eq('agencyId', agency._id))
          .collect();

        return {
          ...toAgencySummary(agency),
          listingCount: properties.filter((property) => property.status === 'published').length,
          agentCount: profiles.filter((profile) => profile.isActive).length,
        };
      }),
    );

    return items;
  },
});

/**
 * A single agency by slug, with the agents who work there.
 */
export const getAgencyBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    const agency = await ctx.db
      .query('agencies')
      .withIndex('by_slug', (q) => q.eq('slug', args.slug))
      .first();

    if (!agency || !agency.isActive) return null;

    const properties = await ctx.db
      .query('properties')
      .withIndex('by_agency', (q) => q.eq('agencyId', agency._id))
      .collect();

    const profiles = await ctx.db
      .query('agentProfiles')
      .withIndex('by_agency', (q) => q.eq('agencyId', agency._id))
      .collect();

    const agents: AgentSummary[] = [];

    for (const profile of profiles) {
      if (!profile.isActive) continue;
      const user = await ctx.db.get(profile.userId);
      if (!user || user.isSuspended) continue;
      agents.push(toAgentSummary(user, profile, agency));
    }

    return {
      ...toAgencySummary(agency),
      listingCount: properties.filter((property) => property.status === 'published').length,
      agentCount: agents.length,
      agents: agents.sort((a, b) => a.name.localeCompare(b.name)),
    };
  },
});

/**
 * The agency the signed-in user belongs to.
 *
 * This is what an agent's workspace is built around: every listing they
 * create belongs to this agency, and the backend checks the membership before
 * it writes anything.
 */
export const getAgencyForUser = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await getOptionalUser(ctx, args.token);
    if (!user) return null;

    // The membership is what says the person belongs to an agency, so it is
    // what the workspace is built around.
    const memberships = await listMemberships(ctx, user._id);
    const membership = memberships[0];
    if (!membership) return null;

    const agency = await ctx.db.get(membership.agencyId);
    if (!agency || !agency.isActive) return null;

    const properties = await ctx.db
      .query('properties')
      .withIndex('by_agency', (q) => q.eq('agencyId', agency._id))
      .collect();

    return {
      ...toAgencySummary(agency),
      listingCount: properties.filter((property) => property.status === 'published').length,
      agentCount: memberships.length,
      role: membership.agencyRole,
      scope: membership.scope,
      canManageListings: membership.canManageListings,
      canManageTeam: membership.canManageTeam,
      extraPermissions: membership.extraPermissions ?? [],
      deniedPermissions: membership.deniedPermissions ?? [],
    };
  },
});

/**
 * Register an agency.
 *
 * The creator becomes its owner. New agencies start unverified, so a platform
 * administrator has to approve them before their listings go live.
 *
 * The creator is given an agency membership, which is what actually grants
 * them authority inside the agency — the account role alone would not.
 */
export const createAgency = mutation({
  args: {
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const input = createAgencySchema.parse(args.input);

    const timestamp = now();
    const agencyId = await ctx.db.insert('agencies', {
      name: input.name,
      slug: uniqueSlug(input.name),
      description: input.description,
      contactEmail: input.contactEmail,
      contactPhone: input.contactPhone,
      address: input.address,
      district: input.district,
      logoUrl: input.logoUrl,
      isVerified: false,
      isActive: true,
      commissionRate: input.commissionRate,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await ctx.db.insert('agencyMemberships', {
      userId: user._id,
      agencyId,
      agencyRole: 'agency-owner',
      scope: 'agency',
      canManageListings: true,
      canManageTeam: true,
      isActive: true,
      invitedByUserId: user._id,
      invitedAt: timestamp,
      joinedAt: timestamp,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await ctx.db.insert('agentProfiles', {
      userId: user._id,
      agencyId,
      roles: ['agency-owner'],
      canManageListings: true,
      canManageTeam: true,
      isActive: true,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    // A new agency starts on the platform's default plan, on its trial when it
    // has one. It is not left without a subscription, because an agency with
    // no plan can read its own data but not add to it — which is a confusing
    // way to arrive on a product.
    await provisionTrialSubscription(ctx, agencyId, user._id);

    // The account role records the person's standing across the platform. It
    // is only raised for a person who was not already platform or agency
    // staff — nobody's platform role is ever lowered by joining an agency.
    if (isCustomerRole(user.role)) {
      await ctx.db.patch(user._id, {
        role: 'agency-owner',
        defaultAgencyId: agencyId,
        updatedAt: timestamp,
      });
    } else {
      await ctx.db.patch(user._id, { defaultAgencyId: agencyId, updatedAt: timestamp });
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId,
      action: 'agency.create',
      entityType: 'agency',
      entityId: agencyId,
      metadata: { name: input.name },
    });

    return agencyId;
  },
});
