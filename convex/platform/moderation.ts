/**
 * The marketplace: what is listed, what is waiting for a moderator, and the
 * viewing passes that let somebody walk in.
 *
 * Moderation is the platform's eye on the public site. Every listing that
 * goes live is checked by somebody, and that somebody is the platform rather
 * than the agency that wrote it.
 */
import { v } from 'convex/values';
import { ConvexError } from 'convex/values';

import { now } from '../lib/auth.js';
import { mutation, query } from '../lib/types.js';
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

/**
 * Every listing, with the agency that owns it.
 *
 * The moderator's screen. The queue is sorted so that whatever has been
 * waiting longest comes first, because a listing waiting a week is a
 * customer who has given up.
 */
export const listListings = query({
  args: {
    token: v.optional(v.string()),
    /** Narrows the list to one listing status. */
    status: v.optional(v.string()),
    search: v.optional(v.string()),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requirePlatformReader(ctx, args.token);

    const [properties, agencies, users] = await Promise.all([
      ctx.db.query('properties').collect(),
      indexAgencies(ctx),
      indexUsers(ctx),
    ]);

    const rows = properties.map((property) => ({
      id: property._id as string,
      title: property.title,
      slug: property.slug,
      status: property.status,
      propertyType: property.propertyType,
      transactionType: property.transactionType,
      price: property.price,
      rentAmount: property.rentAmount,
      currency: property.currency,
      district: property.district,
      city: property.city,
      agencyId: property.agencyId as string,
      agencyName: agencies.get(property.agencyId as string)?.name ?? 'Unknown agency',
      agentId: property.agentId as string | undefined,
      agentName: property.agentId ? users.get(property.agentId as string) : undefined,
      isVerified: property.isVerified,
      verificationStatus: property.verificationStatus,
      isFeatured: property.isFeatured,
      isArchived: property.isArchived,
      moderationNotes: property.moderationNotes,
      moderatedAt: property.moderatedAt,
      publishedAt: property.publishedAt,
      createdAt: property.createdAt,
      /** How long the listing has been waiting for a moderator. */
      waitingDays:
        property.status === 'pending-review'
          ? Math.floor((now() - property.createdAt) / 86_400_000)
          : 0,
    }));

    const filtered = rows.filter((row) => {
      if (args.status && args.status !== 'all' && row.status !== args.status) return false;
      return matchesSearch(args.search, [row.title, row.agencyName, row.agentName, row.district]);
    });

    // The waiting ones come first, oldest wait first within them.
    return paginate(
      filtered.sort((a, b) => {
        if (a.status === 'pending-review' && b.status !== 'pending-review') return -1;
        if (b.status === 'pending-review' && a.status !== 'pending-review') return 1;
        return b.createdAt - a.createdAt;
      }),
      args as ListArgs,
    );
  },
});

/**
 * Publish a listing, or turn it down.
 *
 * The decision is the platform's own, which is why it is written to the
 * audit trail with the reason: a listing that was turned down is a listing
 * somebody may well ask about.
 */
export const decideListing = mutation({
  args: {
    token: v.optional(v.string()),
    propertyId: v.id('properties'),
    decision: v.union(v.literal('published'), v.literal('rejected')),
    /** Why a listing was turned down. Shown to the agency. */
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const actor = await requirePlatformDecider(ctx, args.token);

    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new ConvexError({ code: 'not-found', message: 'That listing no longer exists.' });
    }

    if (args.decision === 'rejected' && !args.reason) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'Say why the listing was turned down.',
      });
    }

    const timestamp = now();

    await ctx.db.patch(args.propertyId, {
      status: args.decision,
      moderationNotes: args.decision === 'rejected' ? args.reason : undefined,
      moderatedAt: timestamp,
      publishedAt:
        args.decision === 'published' ? (property.publishedAt ?? timestamp) : property.publishedAt,
      updatedAt: timestamp,
    });

    await ctx.db.insert('listingHistory', {
      propertyId: property._id,
      agencyId: property.agencyId,
      actorUserId: actor._id,
      eventType: 'moderation-reviewed',
      fromStatus: property.status,
      toStatus: args.decision,
      note: args.reason,
      createdAt: timestamp,
    });

    await recordDecision(ctx, actor, {
      action: `property.moderation.${args.decision}`,
      entityType: 'property',
      entityId: args.propertyId as string,
      agencyId: property.agencyId,
      metadata: { title: property.title, reason: args.reason },
      severity: 'notice',
    });

    return { propertyId: args.propertyId as string, status: args.decision };
  },
});

/**
 * The viewing passes that have been sold.
 *
 * A pass is a request to view a property, paid for. The screen answers two
 * questions: how many are being bought, and which ones have not been used.
 */
export const listViewingPasses = query({
  args: {
    token: v.optional(v.string()),
    status: v.optional(v.string()),
    search: v.optional(v.string()),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requirePlatformReader(ctx, args.token);

    const [passes, properties, agencies, users] = await Promise.all([
      ctx.db.query('viewingPasses').collect(),
      ctx.db.query('properties').collect(),
      indexAgencies(ctx),
      indexUsers(ctx),
    ]);

    const propertyById = new Map(properties.map((property) => [property._id as string, property]));

    const rows = passes.map((pass) => {
      const property = propertyById.get(pass.propertyId as string);
      return {
        id: pass._id as string,
        code: pass.code,
        propertyId: pass.propertyId as string,
        propertyTitle: property?.title ?? 'Unknown property',
        agencyId: pass.agencyId as string,
        agencyName: agencies.get(pass.agencyId as string)?.name ?? 'Unknown agency',
        agentName: pass.agentId ? users.get(pass.agentId as string) : undefined,
        guestName: pass.guestName,
        guestPhone: pass.guestPhone,
        userId: pass.userId as string | undefined,
        preferredDate: pass.preferredDate,
        preferredSlot: pass.preferredSlot,
        status: pass.status,
        confirmedAt: pass.confirmedAt,
        validUntil: pass.validUntil,
        /** Whether the pass has run out of time without being used. */
        isExpired: pass.validUntil ? pass.validUntil < now() : false,
        createdAt: pass.createdAt,
      };
    });

    const filtered = rows.filter((row) => {
      if (args.status && args.status !== 'all' && row.status !== args.status) return false;
      return matchesSearch(args.search, [
        row.code,
        row.guestName,
        row.guestPhone,
        row.propertyTitle,
        row.agencyName,
      ]);
    });

    return paginate(
      filtered.sort((a, b) => b.createdAt - a.createdAt),
      args as ListArgs,
    );
  },
});

/**
 * The viewing packages agencies have put on sale.
 *
 * The platform's view of the offers being made across the marketplace: what
 * a bundle of viewings costs, how many credits it carries and how long it
 * lasts.
 */
export const listViewingPackages = query({
  args: {
    token: v.optional(v.string()),
    search: v.optional(v.string()),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requirePlatformReader(ctx, args.token);

    const [packages, agencies] = await Promise.all([
      ctx.db.query('viewingPackages').collect(),
      indexAgencies(ctx),
    ]);

    const rows = packages.map((pkg) => ({
      id: pkg._id as string,
      name: pkg.name,
      description: pkg.description,
      packageType: pkg.packageType,
      scope: pkg.scope,
      price: pkg.price,
      currency: pkg.currency,
      credits: pkg.credits,
      validityDays: pkg.validityDays,
      isActive: pkg.isActive,
      agencyId: pkg.agencyId as string,
      agencyName: agencies.get(pkg.agencyId as string)?.name ?? 'Unknown agency',
      createdAt: pkg.createdAt,
    }));

    const filtered = rows.filter((row) =>
      matchesSearch(args.search, [row.name, row.agencyName, row.packageType]),
    );

    return paginate(
      filtered.sort((a, b) => b.createdAt - a.createdAt),
      args as ListArgs,
    );
  },
});

/**
 * Turn a viewing package on or off.
 *
 * A package that is switched off cannot be bought, but the one that was
 * already sold stays valid. Turning it off stops new sales rather than
 * breaking an existing entitlement.
 */
export const setPackageActive = mutation({
  args: {
    token: v.optional(v.string()),
    packageId: v.id('viewingPackages'),
    isActive: v.boolean(),
    /** Why the package is being switched on or off. */
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const actor = await requirePlatformDecider(ctx, args.token);

    const pkg = await ctx.db.get(args.packageId);
    if (!pkg) {
      throw new ConvexError({ code: 'not-found', message: 'That package no longer exists.' });
    }

    await ctx.db.patch(args.packageId, {
      isActive: args.isActive,
      updatedAt: now(),
    });

    await recordDecision(ctx, actor, {
      action: args.isActive ? 'viewing-package.activate' : 'viewing-package.deactivate',
      entityType: 'viewingPackage',
      entityId: args.packageId as string,
      agencyId: pkg.agencyId,
      metadata: { name: pkg.name, reason: args.reason },
      severity: 'notice',
    });

    return { packageId: args.packageId as string, isActive: args.isActive };
  },
});

/**
 * The counts behind the moderation queue.
 */
export const moderationCounts = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requirePlatformReader(ctx, args.token);

    const [properties, passes] = await Promise.all([
      ctx.db.query('properties').collect(),
      ctx.db.query('viewingPasses').collect(),
    ]);

    const byStatus = {
      draft: 0,
      'pending-review': 0,
      published: 0,
      rejected: 0,
      expired: 0,
      rented: 0,
      sold: 0,
    };
    for (const property of properties) {
      if (property.status in byStatus) {
        byStatus[property.status as keyof typeof byStatus] += 1;
      }
    }

    const passByStatus = { requested: 0, confirmed: 0, used: 0, expired: 0, declined: 0 };
    for (const pass of passes) {
      if (pass.status in passByStatus) {
        passByStatus[pass.status as keyof typeof passByStatus] += 1;
      }
    }

    return { listings: byStatus, passes: passByStatus, totalListings: properties.length };
  },
});
