import { ConvexError } from 'convex/values';
import { v } from 'convex/values';

import { toggleFavoriteSchema } from '@webinfo-net/validation';

import { getOptionalUser, requireUser } from './lib/auth';
import { mutation, query } from './lib/types';

/**
 * Saved properties.
 *
 * A visitor signs in, saves the listings they are interested in and finds them
 * again on their saved-properties page. Saving is idempotent — pressing the
 * button twice leaves the listing saved, and pressing it a third time
 * removes it.
 */

/**
 * Save or unsave a listing.
 *
 * Returns the state after the call, so the caller can update the button
 * without a second round trip.
 */
export const toggleFavorite = mutation({
  args: {
    token: v.optional(v.string()),
    propertyId: v.id('properties'),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    // The shared schema types ids as plain strings, because the same schema
    // runs on the client where a Convex id type does not exist. The argument
    // is already a typed id, so it is used directly for the database calls.
    toggleFavoriteSchema.parse({ propertyId: args.propertyId });

    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new ConvexError({ code: 'not-found', message: 'That listing no longer exists.' });
    }

    const existing = await ctx.db
      .query('favorites')
      .withIndex('by_user_property', (q) =>
        q.eq('userId', user._id).eq('propertyId', args.propertyId),
      )
      .first();

    if (existing) {
      await ctx.db.delete(existing._id);
      const favoriteCount = Math.max(0, property.favoriteCount - 1);
      await ctx.db.patch(args.propertyId, { favoriteCount });
      return { isFavorite: false, favoriteCount };
    }

    await ctx.db.insert('favorites', {
      userId: user._id,
      propertyId: args.propertyId,
      createdAt: Date.now(),
    });

    const favoriteCount = property.favoriteCount + 1;
    await ctx.db.patch(args.propertyId, { favoriteCount });
    return { isFavorite: true, favoriteCount };
  },
});

/**
 * The listings the signed-in visitor has saved.
 *
 * Only published listings come back — a listing that has since been archived
 * or sold is not something the visitor can act on.
 */
export const listFavorites = query({
  args: {
    token: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const favorites = await ctx.db
      .query('favorites')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();

    const sorted = favorites.sort((a, b) => b.createdAt - a.createdAt).slice(0, args.limit ?? 60);

    const items = await Promise.all(
      sorted.map(async (favorite) => {
        const property = await ctx.db.get(favorite.propertyId);
        if (!property || property.status !== 'published' || property.isArchived) return null;

        return {
          favoriteId: favorite._id,
          savedAt: favorite.createdAt,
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
            sizeSqm: property.sizeSqm,
            district: property.district,
            city: property.city,
            area: property.area,
            imageUrls: property.imageUrls,
            isVerified: property.isVerified,
            createdAt: property.createdAt,
          },
        };
      }),
    );

    return items.filter((item) => item !== null);
  },
});

/**
 * Which of the given listings the visitor has saved.
 *
 * Used by the search results grid to fill in the heart buttons without
 * asking for every listing separately.
 */
export const listFavoriteIds = query({
  args: {
    token: v.optional(v.string()),
    propertyIds: v.array(v.id('properties')),
  },
  handler: async (ctx, args) => {
    const viewer = await getOptionalUser(ctx, args.token);
    if (!viewer) return [];

    const favorites = await ctx.db
      .query('favorites')
      .withIndex('by_user', (q) => q.eq('userId', viewer._id))
      .collect();

    const owned = new Set(favorites.map((favorite) => favorite.propertyId));
    return args.propertyIds.filter((id) => owned.has(id));
  },
});
