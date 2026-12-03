import { v } from 'convex/values';

import { createPropertySchema, searchPropertiesSchema } from '@webinfo-net/validation';

import {
  buildAccessContext,
  getOptionalUser,
  now,
  requireAgencyAccess,
  requireUser,
} from './lib/auth';
import { mutation, query, asId } from './lib/types';

/**
 * Public property search.
 *
 * Only published listings are returned to anonymous callers. A signed-in
 * agency member additionally sees their own unpublished listings when they
 * filter by their agency.
 */
export const listProperties = query({
  args: {
    filters: v.optional(v.any()),
    cursor: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const parsed = searchPropertiesSchema.parse({
      ...(args.filters ?? {}),
      cursor: args.cursor,
      limit: args.limit,
    });

    const viewer = await getOptionalUser(ctx);

    const page = await ctx.db
      .query('properties')
      .withIndex('by_status', (q) => q.eq('status', 'published'))
      .paginate({ numItems: parsed.limit ?? 24, cursor: parsed.cursor ?? null });

    let items = page.page;

    // Agency members can include their own drafts and listings awaiting review.
    const agencyFilter = parsed.agencyId;
    if (viewer && agencyFilter) {
      const access = await buildAccessContext(ctx, viewer, agencyFilter);
      if (access.agencyProfile) {
        const own = await ctx.db
          .query('properties')
          .withIndex('by_agency', (q) => q.eq('agencyId', asId<'agencies'>(agencyFilter)))
          .collect();
        items = [...items, ...own.filter((property) => property.status !== 'published')];
      }
    }

    const filtered = items.filter((property) => {
      if (parsed.district && property.district !== parsed.district) return false;
      if (parsed.propertyType && property.propertyType !== parsed.propertyType) return false;
      if (parsed.transactionType && property.transactionType !== parsed.transactionType)
        return false;
      if (parsed.bedrooms !== undefined && property.bedrooms < parsed.bedrooms) return false;
      if (parsed.bathrooms !== undefined && property.bathrooms < parsed.bathrooms) return false;
      if (agencyFilter && property.agencyId !== agencyFilter) return false;
      if (parsed.minPrice !== undefined && (property.price ?? 0) < parsed.minPrice) return false;
      if (parsed.maxPrice !== undefined && (property.price ?? 0) > parsed.maxPrice) return false;
      if (parsed.minRent !== undefined && (property.rentAmount ?? 0) < parsed.minRent) return false;
      if (parsed.maxRent !== undefined && (property.rentAmount ?? 0) > parsed.maxRent) return false;
      return true;
    });

    return {
      items: filtered,
      continueCursor: page.continueCursor,
      isDone: page.isDone,
    };
  },
});

/**
 * A single listing.
 *
 * Queries are read-only in Convex, so this function does not touch the view
 * counter. Use `recordPropertyView` for that.
 */
export const getProperty = query({
  args: { propertyId: v.id('properties') },
  handler: async (ctx, args) => {
    const property = await ctx.db.get(args.propertyId);
    if (!property) return null;

    if (property.status === 'published') return property;

    const viewer = await getOptionalUser(ctx);
    if (!viewer) return null;

    const access = await buildAccessContext(ctx, viewer, property.agencyId);
    if (access.agencyProfile?.agencyId !== property.agencyId && viewer.role !== 'platform-admin') {
      return null;
    }

    return property;
  },
});

/**
 * Increment the view counter for a listing.
 *
 * A separate mutation because Convex queries cannot write. Clients call this
 * once per listing view, without waiting for the result.
 */
export const recordPropertyView = mutation({
  args: { propertyId: v.id('properties') },
  handler: async (ctx, args) => {
    const property = await ctx.db.get(args.propertyId);
    if (!property) return null;

    await ctx.db.patch(args.propertyId, { viewCount: property.viewCount + 1 });
    return args.propertyId;
  },
});

/**
 * Create a listing.
 *
 * The caller must belong to the agency and hold the `property:create`
 * permission. Validation runs through the shared Zod schema so the client and
 * the backend enforce exactly the same rules.
 */
export const createProperty = mutation({
  args: {
    agencyId: v.id('agencies'),
    input: v.any(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const input = createPropertySchema.parse({
      ...args.input,
      agencyId: args.agencyId,
    });

    await requireAgencyAccess(ctx, user, args.agencyId, 'property:create');

    const timestamp = now();
    return ctx.db.insert('properties', {
      agencyId: args.agencyId,
      agentId: user._id,
      title: input.title,
      description: input.description,
      propertyType: input.propertyType,
      transactionType: input.transactionType,
      status: 'draft',
      price: input.price,
      rentAmount: input.rentAmount,
      paymentPeriod: input.paymentPeriod,
      bedrooms: input.bedrooms,
      bathrooms: input.bathrooms,
      sizeSqm: input.sizeSqm,
      plotSizeSqm: input.plotSizeSqm,
      district: input.district,
      area: input.area,
      address: input.address,
      latitude: input.latitude,
      longitude: input.longitude,
      amenities: input.amenities,
      imageUrls: input.imageUrls,
      videoUrl: input.videoUrl,
      viewCount: 0,
      inquiryCount: 0,
      favoriteCount: 0,
      isFeatured: false,
      isVerified: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  },
});

/** Move a listing through its publication lifecycle. */
export const changePropertyStatus = mutation({
  args: {
    propertyId: v.id('properties'),
    status: v.union(
      v.literal('draft'),
      v.literal('pending-review'),
      v.literal('published'),
      v.literal('rejected'),
      v.literal('expired'),
      v.literal('rented'),
      v.literal('sold'),
    ),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new Error('Listing not found');
    }

    await requireAgencyAccess(ctx, user, property.agencyId, 'property:publish');

    const timestamp = now();
    const patch: Record<string, unknown> = {
      status: args.status,
      updatedAt: timestamp,
    };

    if (args.status === 'published' && !property.publishedAt) {
      patch.publishedAt = timestamp;
    }

    await ctx.db.patch(args.propertyId, patch);
    return args.propertyId;
  },
});
