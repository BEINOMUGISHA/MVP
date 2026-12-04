import { v } from 'convex/values';

import { uniqueSlug } from '@webinfo-net/shared';
import { createAgencySchema } from '@webinfo-net/validation';

import { now, getOptionalUser, requireUser } from './lib/auth';
import { toAgentSummary, toAgencySummary, type AgentSummary } from './lib/public';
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

    const limited = sorted.slice(0, args.limit ?? 50);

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

    const profiles = await ctx.db
      .query('agentProfiles')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();

    const profile = profiles.find((item) => item.isActive);
    if (!profile) return null;

    const agency = await ctx.db.get(profile.agencyId);
    if (!agency || !agency.isActive) return null;

    const properties = await ctx.db
      .query('properties')
      .withIndex('by_agency', (q) => q.eq('agencyId', agency._id))
      .collect();

    return {
      ...toAgencySummary(agency),
      listingCount: properties.filter((property) => property.status === 'published').length,
      agentCount: profiles.length,
      role: profile.roles[0] ?? 'agent',
      canManageListings: profile.canManageListings,
    };
  },
});

/**
 * Register an agency.
 *
 * The creator becomes its owner. New agencies start unverified, so a platform
 * administrator has to approve them before their listings go live.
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

    return agencyId;
  },
});
