import { ConvexError, v } from 'convex/values';

import { savedSearchSchema } from '@webinfo-net/validation';

import { getOptionalUser, requireUser } from './lib/auth';
import { notify } from './lib/notifications';
import { isScheduledRun } from './lib/sweeps';
import { mutation, query } from './lib/types';

/**
 * Visitor activity: recently viewed listings and saved searches.
 *
 * Both are personal to the signed-in account and both exist to save the
 * visitor time: the recently-viewed rail lets them go back to something they
 * looked at, and a saved search lets them run the same search again later.
 */

/**
 * Record that the visitor opened a listing.
 *
 * One row per visitor and listing — the row is updated rather than
 * duplicated, so the table stays small however much a visitor browses.
 */
export const recordPropertyViewed = mutation({
  args: {
    token: v.optional(v.string()),
    propertyId: v.id('properties'),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new ConvexError({ code: 'not-found', message: 'That listing no longer exists.' });
    }

    const existing = await ctx.db
      .query('propertyViews')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();

    // Two listings opened inside the same millisecond would otherwise tie, and
    // the order of the history would be arbitrary. The timestamp is pushed
    // past everything already recorded so the order is always total.
    const latest = existing.reduce((max, view) => Math.max(max, view.viewedAt), 0);
    const viewedAt = Math.max(Date.now(), latest + 1);

    const row = existing.find((view) => view.propertyId === args.propertyId);

    if (row) {
      await ctx.db.patch(row._id, { viewedAt });
      return row._id;
    }

    return ctx.db.insert('propertyViews', {
      userId: user._id,
      propertyId: args.propertyId,
      viewedAt,
    });
  },
});

/**
 * The listings the visitor looked at most recently.
 *
 * Listings that have since been archived or removed are left out — a
 * recently-viewed rail should not show something the visitor can no longer
 * open.
 */
export const listRecentlyViewed = query({
  args: {
    token: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const views = await ctx.db
      .query('propertyViews')
      .withIndex('by_user_viewed', (q) => q.eq('userId', user._id))
      .collect();

    const sorted = views.sort((a, b) => b.viewedAt - a.viewedAt).slice(0, args.limit ?? 12);

    const items = await Promise.all(
      sorted.map(async (view) => {
        const property = await ctx.db.get(view.propertyId);
        if (!property || property.status !== 'published' || property.isArchived) return null;

        return {
          viewedAt: view.viewedAt,
          property: {
            _id: property._id,
            slug: property.slug,
            title: property.title,
            propertyType: property.propertyType,
            transactionType: property.transactionType,
            price: property.price,
            rentAmount: property.rentAmount,
            currency: property.currency,
            bedrooms: property.bedrooms,
            bathrooms: property.bathrooms,
            district: property.district,
            area: property.area,
            imageUrls: property.imageUrls,
            isVerified: property.isVerified,
          },
        };
      }),
    );

    return items.filter((item) => item !== null);
  },
});

/**
 * Forget a listing from the recently-viewed history.
 */
export const clearPropertyView = mutation({
  args: {
    token: v.optional(v.string()),
    propertyId: v.id('properties'),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const views = await ctx.db
      .query('propertyViews')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();

    for (const view of views) {
      if (view.propertyId === args.propertyId) {
        await ctx.db.delete(view._id);
      }
    }

    return args.propertyId;
  },
});

/**
 * Remember a search.
 */
export const saveSearch = mutation({
  args: {
    token: v.optional(v.string()),
    name: v.string(),
    filters: v.any(),
    resultCount: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const input = savedSearchSchema.parse(args);
    const timestamp = Date.now();

    return ctx.db.insert('savedSearches', {
      userId: user._id,
      name: input.name,
      filters: input.filters,
      resultCount: input.resultCount,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  },
});

/**
 * The searches the visitor asked the platform to remember.
 */
export const listSavedSearches = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const searches = await ctx.db
      .query('savedSearches')
      .withIndex('by_user_updated', (q) => q.eq('userId', user._id))
      .collect();

    return searches
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((search) => ({
        _id: search._id,
        name: search.name,
        filters: search.filters,
        resultCount: search.resultCount,
        createdAt: search.createdAt,
        updatedAt: search.updatedAt,
      }));
  },
});

/**
 * Forget a saved search.
 */
export const deleteSavedSearch = mutation({
  args: {
    token: v.optional(v.string()),
    savedSearchId: v.id('savedSearches'),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const search = await ctx.db.get(args.savedSearchId);
    if (!search) {
      throw new ConvexError({ code: 'not-found', message: 'That search no longer exists.' });
    }

    if (search.userId !== user._id && user.role !== 'platform-admin') {
      throw new ConvexError({ code: 'forbidden', message: 'That search belongs to someone else.' });
    }

    await ctx.db.delete(args.savedSearchId);
    return args.savedSearchId;
  },
});

/**
 * Compare every saved search with the published catalogue and notify the
 * visitor when the match count has increased.
 */
export const runSavedSearchAlerts = mutation({
  args: {
    cronToken: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (!isScheduledRun(args.cronToken)) {
      throw new ConvexError({
        code: 'unauthenticated',
        message: 'Saved-search alerts may only be run by the scheduled job.',
      });
    }

    const properties = await ctx.db
      .query('properties')
      .withIndex('by_status', (q) => q.eq('status', 'published'))
      .collect();

    const searches = await ctx.db.query('savedSearches').collect();
    let alerted = 0;

    for (const search of searches) {
      const filters =
        search.filters && typeof search.filters === 'object'
          ? (search.filters as Record<string, unknown>)
          : {};

      const matches = properties.filter((property) => {
        if (property.isArchived) return false;
        if (filters.propertyType && property.propertyType !== filters.propertyType) return false;
        if (filters.transactionType && property.transactionType !== filters.transactionType)
          return false;
        if (typeof filters.district === 'string' && property.district !== filters.district)
          return false;
        if (typeof filters.city === 'string' && property.city !== filters.city) return false;
        if (typeof filters.area === 'string' && property.area !== filters.area) return false;
        if (typeof filters.bedrooms === 'number' && (property.bedrooms ?? 0) < filters.bedrooms) {
          return false;
        }

        const price = property.transactionType === 'rent' ? property.rentAmount : property.price;
        if (typeof filters.minPrice === 'number' && (price ?? 0) < filters.minPrice) return false;
        if (typeof filters.maxPrice === 'number' && (price ?? 0) > filters.maxPrice) return false;

        return true;
      });

      const previous = search.resultCount ?? matches.length;
      if (matches.length <= previous) {
        await ctx.db.patch(search._id, { resultCount: matches.length, updatedAt: Date.now() });
        continue;
      }

      await ctx.db.patch(search._id, { resultCount: matches.length, updatedAt: Date.now() });
      await notify(ctx, {
        userId: search.userId,
        type: 'listing',
        title: 'New listings match your saved search',
        body: `${search.name} now has ${matches.length - previous} new matching listing${matches.length - previous === 1 ? '' : 's'}.`,
        href: '/saved',
      });
      alerted++;
    }

    return { checked: searches.length, alerted };
  },
});

/** Record a marketplace search for aggregate discovery analytics. */
export const recordSearchEvent = mutation({
  args: {
    token: v.optional(v.string()),
    filters: v.any(),
    resultCount: v.number(),
  },
  handler: async (ctx, args) => {
    const user = await getOptionalUser(ctx, args.token);
    await ctx.db.insert('searchEvents', {
      userId: user?._id,
      filters: args.filters,
      resultCount: Math.max(0, Math.floor(args.resultCount)),
      createdAt: Date.now(),
    });
    return { ok: true };
  },
});

/**
 * Whether the visitor has an account at all.
 *
 * The interface uses this to decide whether to offer "save" and "compare"
 * before the visitor signs in.
 */
export const isSignedIn = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const viewer = await getOptionalUser(ctx, args.token);
    return { isSignedIn: viewer !== null, userId: viewer?._id };
  },
});
