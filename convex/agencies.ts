import { v } from 'convex/values';

import { uniqueSlug } from '@webinfo-net/shared';
import { createAgencySchema } from '@webinfo-net/validation';

import { now, requireUser } from './lib/auth';
import { mutation, query } from './lib/types';

/** Active agencies, newest first. */
export const listAgencies = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    return ctx.db
      .query('agencies')
      .withIndex('by_active', (q) => q.eq('isActive', true))
      .order('desc')
      .take(args.limit ?? 50);
  },
});

/** A single agency by slug. */
export const getAgencyBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    return ctx.db
      .query('agencies')
      .withIndex('by_slug', (q) => q.eq('slug', args.slug))
      .first();
  },
});

/**
 * Register an agency.
 *
 * The creator becomes its owner. New agencies start unverified, so a platform
 * administrator has to approve them before their listings go live.
 */
export const createAgency = mutation({
  args: { input: v.any() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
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
