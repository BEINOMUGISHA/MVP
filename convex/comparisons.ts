import { ConvexError, v } from 'convex/values';

import { compareProperties } from '@webinfo-net/business-logic';
import { comparisonSchema, MAX_COMPARISON_SIZE } from '@webinfo-net/validation';
import type { Property } from '@webinfo-net/shared';

import { requireUser } from './lib/auth';
import { mutation, query } from './lib/types';

/**
 * Property comparison.
 *
 * A visitor shortlists two to four listings and sets them side by side. The
 * comparison itself is held in the signed-in account rather than in the
 * browser, so it survives a reload and follows the visitor to another device.
 */

/**
 * Add a listing to the visitor's comparison.
 *
 * The comparison holds at most four listings; adding a fifth is refused with
 * a message the interface can show.
 */
export const addToComparison = mutation({
  args: {
    token: v.optional(v.string()),
    propertyId: v.id('properties'),
    name: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new ConvexError({ code: 'not-found', message: 'That listing no longer exists.' });
    }

    const comparison = await ctx.db
      .query('propertyComparisons')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .first();

    const timestamp = Date.now();

    // No comparison yet — start one with this listing in it.
    if (!comparison) {
      const comparisonId = await ctx.db.insert('propertyComparisons', {
        userId: user._id,
        propertyIds: [args.propertyId],
        name: args.name,
        createdAt: timestamp,
        updatedAt: timestamp,
      });

      return { comparisonId, propertyIds: [args.propertyId] };
    }

    const propertyIds = comparison.propertyIds;

    if (propertyIds.includes(args.propertyId)) {
      return { comparisonId: comparison._id, propertyIds };
    }

    if (propertyIds.length >= MAX_COMPARISON_SIZE) {
      throw new ConvexError({
        code: 'conflict',
        message: `You can compare up to ${MAX_COMPARISON_SIZE} listings at a time.`,
      });
    }

    const nextIds = [...propertyIds, args.propertyId];

    await ctx.db.patch(comparison._id, {
      propertyIds: nextIds,
      updatedAt: timestamp,
    });

    return { comparisonId: comparison._id, propertyIds: nextIds };
  },
});

/**
 * Remove a listing from the visitor's comparison.
 *
 * When the last listing leaves, the comparison is deleted rather than left
 * behind empty.
 */
export const removeFromComparison = mutation({
  args: {
    token: v.optional(v.string()),
    propertyId: v.id('properties'),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const comparison = await ctx.db
      .query('propertyComparisons')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .first();

    if (!comparison) return { propertyIds: [] };

    const propertyIds = comparison.propertyIds.filter((id) => id !== args.propertyId);

    if (propertyIds.length === 0) {
      await ctx.db.delete(comparison._id);
      return { propertyIds: [] };
    }

    await ctx.db.patch(comparison._id, { propertyIds, updatedAt: Date.now() });
    return { propertyIds };
  },
});

/**
 * The comparison table for the visitor's shortlist.
 *
 * The rows are produced by the shared comparison rule, so the table reads the
 * same way whether it is rendered on the web or on mobile.
 */
export const getComparison = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const comparison = await ctx.db
      .query('propertyComparisons')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .first();

    if (!comparison || comparison.propertyIds.length === 0) {
      return { id: null, name: undefined, properties: [], rows: [] };
    }

    const properties = await Promise.all(
      comparison.propertyIds.map(async (id) => {
        const property = await ctx.db.get(id);
        if (!property) return null;

        return {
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
          sizeSqm: property.sizeSqm,
          parkingSpaces: property.parkingSpaces,
          furnishing: property.furnishing,
          district: property.district,
          city: property.city,
          area: property.area,
          availabilityStatus: property.availabilityStatus,
          negotiability: property.negotiability,
          isVerified: property.isVerified,
          amenities: property.amenities,
          imageUrls: property.imageUrls,
        };
      }),
    );

    const available = properties.filter((property) => property !== null);

    return {
      id: comparison._id,
      name: comparison.name,
      properties: available,
      rows: compareProperties(available as unknown as Property[]),
    };
  },
});

/**
 * Replace the comparison with an explicit set of listings.
 *
 * Used when a visitor arrives from a shared comparison link.
 */
export const setComparison = mutation({
  args: {
    token: v.optional(v.string()),
    propertyIds: v.array(v.id('properties')),
    name: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    // The shared schema types ids as plain strings because it also runs on the
    // client; the argument is already a typed list of ids.
    comparisonSchema.parse(args);

    const timestamp = Date.now();

    const comparison = await ctx.db
      .query('propertyComparisons')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .first();

    if (comparison) {
      await ctx.db.patch(comparison._id, {
        propertyIds: args.propertyIds,
        name: args.name ?? comparison.name,
        updatedAt: timestamp,
      });
      return comparison._id;
    }

    return ctx.db.insert('propertyComparisons', {
      userId: user._id,
      propertyIds: args.propertyIds,
      name: args.name,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  },
});
