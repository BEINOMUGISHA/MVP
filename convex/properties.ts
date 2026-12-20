import { v } from 'convex/values';

import { filterProperties, sortProperties, similarProperties } from '@webinfo-net/business-logic';
import { isPlatformStaff } from '@webinfo-net/business-logic';
import {
  APPROXIMATE_LOCATION_RADIUS_METERS,
  approximateCoordinate,
} from '@webinfo-net/business-logic';
import {
  createPropertySchema,
  searchPropertiesSchema,
  updatePropertySchema,
} from '@webinfo-net/validation';
import {
  nextPropertyReference,
  uniqueSlug,
  type District,
  type Property as DomainProperty,
  type PropertyType,
} from '@webinfo-net/shared';

import {
  buildAccessContext,
  getOptionalUser,
  now,
  requireAgencyAccess,
  requirePropertyAccess,
  requireUser,
} from './lib/auth';
import { requirePlatformDecider } from './platform/lib';
import {
  collectPublished,
  decodeCursor,
  encodeCursor,
  findPropertyBySlug,
  resolveListingParties,
  type PropertyDoc,
} from './lib/public';
import { assertWithinLimit, requireWriteAccess } from './lib/subscriptions';
import { assertPublicWriteAllowed, recordPublicWrite } from './lib/publicLimit';
import { resolveMapAccess } from './maps';
import { mutation, query, asId, type Id, type MutationCtx, type QueryCtx } from './lib/types';

/**
 * The property catalogue.
 *
 * This module owns the listing lifecycle — draft, review, publish, archive —
 * and the public search that sits on top of it.
 *
 * Two rules run through everything here:
 *
 *  1. **The backend is the authority.** Every write re-validates through the
 *     shared Zod schema, so the client and the server cannot disagree about
 *     what a valid listing is.
 *  2. **The agency is the tenant boundary.** A listing belongs to exactly one
 *     agency, and a caller can only ever touch the listings they are
 *     authorised to manage.
 */

/** The listing fields a client is allowed to see in a search result. */
export interface PropertySummary {
  _id: string;
  slug?: string;
  reference?: string;
  title: string;
  description: string;
  propertyType: string;
  transactionType: string;
  status: string;
  price?: number;
  rentAmount?: number;
  currency: string;
  paymentPeriod?: string;
  negotiability: string;
  bedrooms: number;
  bathrooms: number;
  sizeSqm?: number;
  plotSizeSqm?: number;
  parkingSpaces: number;
  furnishing: string;
  district: string;
  city?: string;
  area?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  availabilityStatus: string;
  availableFrom?: number;
  landlord?: { name: string; phone: string; email?: string };
  amenities: string[];
  imageUrls: string[];
  videoUrls: string[];
  viewCount: number;
  inquiryCount: number;
  favoriteCount: number;
  isFeatured: boolean;
  isVerified: boolean;
  verificationStatus: string;
  isArchived: boolean;
  publishedAt?: number;
  expiresAt?: number;
  createdAt: number;
  updatedAt: number;
  agencyId: string;
  agentId: string;
}

function approximateListingCoordinates(property: PropertyDoc) {
  if (property.latitude === undefined || property.longitude === undefined) {
    return { latitude: undefined, longitude: undefined };
  }

  const approximate = approximateCoordinate(
    property.latitude,
    property.longitude,
    property._id as string,
    APPROXIMATE_LOCATION_RADIUS_METERS,
  );

  return {
    latitude: approximate.latitude,
    longitude: approximate.longitude,
  };
}

/**
 * Redact protected address, exact coordinates, and landlord contact details
 * unless the viewer is entitled (agency/platform staff or confirmed viewing).
 */
async function redactPropertyForViewer(
  ctx: QueryCtx,
  property: PropertyDoc,
  viewer: Awaited<ReturnType<typeof getOptionalUser>>,
): Promise<PropertyDoc> {
  const access = await resolveMapAccess(ctx, property, viewer);

  if (access.precision === 'exact') {
    if (access.reason === 'agency-staff') {
      return property;
    }

    return {
      ...property,
      landlord: undefined,
    };
  }

  const approximate = approximateListingCoordinates(property);

  return {
    ...property,
    address: undefined,
    latitude: approximate.latitude,
    longitude: approximate.longitude,
    landlord: undefined,
  };
}

/**
 * Reduce a listing document to the shape the search results return.
 *
 * The address, exact coordinates, and landlord contact details are withheld on
 * public summaries: exact location unlocks only once a viewing is confirmed.
 */
function toSummary(property: PropertyDoc): PropertySummary {
  const approximate = approximateListingCoordinates(property);

  return {
    _id: property._id,
    slug: property.slug,
    reference: property.reference,
    title: property.title,
    description: property.description,
    propertyType: property.propertyType,
    transactionType: property.transactionType,
    status: property.status,
    price: property.price,
    rentAmount: property.rentAmount,
    currency: property.currency,
    paymentPeriod: property.paymentPeriod,
    negotiability: property.negotiability,
    bedrooms: property.bedrooms,
    bathrooms: property.bathrooms,
    sizeSqm: property.sizeSqm,
    plotSizeSqm: property.plotSizeSqm,
    parkingSpaces: property.parkingSpaces,
    furnishing: property.furnishing,
    district: property.district,
    city: property.city,
    area: property.area,
    address: undefined,
    latitude: approximate.latitude,
    longitude: approximate.longitude,
    availabilityStatus: property.availabilityStatus,
    availableFrom: property.availableFrom,
    landlord: undefined,
    amenities: property.amenities,
    imageUrls: property.imageUrls,
    videoUrls: property.videoUrls,
    viewCount: property.viewCount,
    inquiryCount: property.inquiryCount,
    favoriteCount: property.favoriteCount,
    isFeatured: property.isFeatured,
    isVerified: property.isVerified,
    verificationStatus: property.verificationStatus,
    isArchived: property.isArchived,
    publishedAt: property.publishedAt,
    expiresAt: property.expiresAt,
    createdAt: property.createdAt,
    updatedAt: property.updatedAt,
    agencyId: property.agencyId,
    agentId: property.agentId,
  };
}

/**
 * The candidate set for a search, narrowed by an index scan.
 *
 * The index chosen depends on the filters that are in force, so the scan is
 * bounded by the data rather than reading the whole table. The remaining
 * filters are applied in memory by the shared `filterProperties` rule, which
 * keeps one definition of what a listing matches.
 */
async function collectCandidates(
  ctx: QueryCtx,
  filters: { district?: District; propertyType?: PropertyType },
): Promise<PropertyDoc[]> {
  if (filters.district) {
    return ctx.db
      .query('properties')
      .withIndex('by_district_status', (q) =>
        q.eq('district', filters.district!).eq('status', 'published'),
      )
      .collect();
  }

  if (filters.propertyType) {
    return ctx.db
      .query('properties')
      .withIndex('by_type_status', (q) =>
        q.eq('propertyType', filters.propertyType!).eq('status', 'published'),
      )
      .collect();
  }

  return ctx.db
    .query('properties')
    .withIndex('by_status', (q) => q.eq('status', 'published'))
    .collect();
}

/**
 * Public property search.
 *
 * Only published listings are returned to anonymous callers. A signed-in
 * agency member additionally sees their own unpublished listings when they
 * filter by their agency.
 */
export const listProperties = query({
  args: {
    token: v.optional(v.string()),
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

    const viewer = await getOptionalUser(ctx, args.token);

    // The published index is the default; a district or type filter narrows
    // the scan further.
    let candidates = await collectCandidates(ctx, parsed);

    // Archived listings leave the public results but stay in the agency's
    // portfolio, so they are filtered out here rather than deleted.
    candidates = candidates.filter(
      (property) => property.status === 'published' && !property.isArchived,
    );

    // An agency member sees their own unpublished listings when they ask for
    // their own agency.
    if (viewer && parsed.agencyId) {
      const access = await buildAccessContext(ctx, viewer, asId<'agencies'>(parsed.agencyId));
      if (access.membership) {
        const own = await ctx.db
          .query('properties')
          .withIndex('by_agency', (q) => q.eq('agencyId', asId<'agencies'>(parsed.agencyId!)))
          .collect();

        const ownUnpublished = own.filter(
          (property) => property.status !== 'published' && !property.isArchived,
        );

        candidates = [...candidates, ...ownUnpublished];
      }
    }

    // The shared rule decides what matches. It works on the domain type, so
    // the matching ids are read back off the documents afterwards rather
    // than casting the documents away.
    const matchedIds = new Set(
      filterProperties(candidates, parsed).map((property) => property._id),
    );

    const matched = candidates.filter((property) => matchedIds.has(property._id));

    const sorted = sortProperties(matched, parsed.sort);

    const offset = decodeCursor(args.cursor);
    const limit = parsed.limit ?? 24;
    const page = sorted.slice(offset, offset + limit);
    const nextOffset = offset + page.length;

    const items = await Promise.all(
      page.map(async (property) => ({
        ...toSummary(property),
        agency: (await resolveListingParties(ctx, property)).agency,
      })),
    );

    return {
      items,
      total: sorted.length,
      continueCursor: nextOffset < sorted.length ? encodeCursor(nextOffset) : null,
      isDone: nextOffset >= sorted.length,
    };
  },
});

/**
 * The listings an agency publishes — used on the agency profile page.
 */
export const listPropertiesByAgency = query({
  args: {
    agencyId: v.id('agencies'),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const properties = await ctx.db
      .query('properties')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const published = properties
      .filter((property) => property.status === 'published' && !property.isArchived)
      .sort((a, b) => (b.publishedAt ?? b.createdAt) - (a.publishedAt ?? a.createdAt))
      .slice(0, args.limit ?? 50);

    return published.map((property) => ({ ...toSummary(property), agency: null }));
  },
});

/**
 * A single listing.
 *
 * Queries are read-only in Convex, so this function does not touch the view
 * counter. Use `recordPropertyView` for that.
 */
export const getProperty = query({
  args: {
    token: v.optional(v.string()),
    propertyId: v.id('properties'),
  },
  handler: async (ctx, args) => {
    const property = await ctx.db.get(args.propertyId);
    if (!property) return null;

    const viewer = await getOptionalUser(ctx, args.token);

    if (property.status === 'published' && !property.isArchived) {
      return redactPropertyForViewer(ctx, property, viewer);
    }

    if (!viewer) return null;

    const access = await buildAccessContext(ctx, viewer, property.agencyId);
    if (access.membership?.agencyId !== property.agencyId && !isPlatformStaff(viewer.role)) {
      return null;
    }

    return redactPropertyForViewer(ctx, property, viewer);
  },
});

/**
 * A listing by its public slug, with the agency and agent attached.
 *
 * This is what the public listing page uses, so the slug is the canonical
 * identifier that appears in a shared link.
 */
export const getPropertyBySlug = query({
  args: {
    token: v.optional(v.string()),
    slug: v.string(),
  },
  handler: async (ctx, args) => {
    const property = await findPropertyBySlug(ctx, args.slug);
    if (!property) return null;

    const viewer = await getOptionalUser(ctx, args.token);

    if (property.status !== 'published' || property.isArchived) {
      if (!viewer) return null;

      const access = await buildAccessContext(ctx, viewer, property.agencyId);
      if (access.membership?.agencyId !== property.agencyId && !isPlatformStaff(viewer.role)) {
        return null;
      }
    }

    const [redacted, parties] = await Promise.all([
      redactPropertyForViewer(ctx, property, viewer),
      resolveListingParties(ctx, property),
    ]);

    return { ...redacted, ...parties };
  },
});

/**
 * The listings an agent published — used on the agent profile page.
 */
export const listPropertiesByAgent = query({
  args: {
    agentId: v.id('users'),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const properties = await ctx.db
      .query('properties')
      .withIndex('by_agent', (q) => q.eq('agentId', args.agentId))
      .collect();

    return properties
      .filter((property) => property.status === 'published' && !property.isArchived)
      .sort((a, b) => (b.publishedAt ?? b.createdAt) - (a.publishedAt ?? a.createdAt))
      .slice(0, args.limit ?? 50)
      .map((property) => toSummary(property));
  },
});

/**
 * The neighbourhoods with the most live listings.
 *
 * Drives the "popular locations" section on the homepage.
 */
export const listPopularLocations = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const published = await collectPublished(ctx);

    const counts = new Map<string, { area: string; district: string; count: number }>();

    for (const property of published) {
      if (property.isArchived) continue;
      const area = property.area ?? property.district;
      const existing = counts.get(area);

      if (existing) {
        existing.count += 1;
      } else {
        counts.set(area, { area, district: property.district, count: 1 });
      }
    }

    return [...counts.values()]
      .sort((a, b) => b.count - a.count || a.area.localeCompare(b.area))
      .slice(0, args.limit ?? 8);
  },
});

/**
 * The counts shown in the homepage statistics band.
 */
export const getPublicStats = query({
  args: {},
  handler: async (ctx) => {
    const published = await collectPublished(ctx);

    const agencies = await ctx.db
      .query('agencies')
      .withIndex('by_active', (q) => q.eq('isActive', true))
      .collect();

    const profiles = await ctx.db.query('agentProfiles').collect();

    const districts = new Set(
      published.filter((property) => !property.isArchived).map((property) => property.district),
    );

    return {
      listings: published.filter((property) => !property.isArchived).length,
      agencies: agencies.length,
      verifiedAgencies: agencies.filter((agency) => agency.isVerified).length,
      agents: profiles.filter((profile) => profile.isActive).length,
      districts: districts.size,
    };
  },
});

/**
 * The listings a map viewport contains.
 *
 * A listing without coordinates cannot be placed on a map, so it is left out
 * of the result rather than being shown at an assumed position.
 *
 * ## The positions are approximate
 *
 * This query is public, and the map it feeds plots every published listing at
 * once — which is exactly the shape of thing that lets somebody work out
 * where homes are. So each listing is returned at a point a few hundred
 * metres away from the true one, and the radius is returned with it so the
 * map can show how far the pin might really be.
 *
 * The viewport is matched against the **true** coordinates, so the set of
 * listings is right even though the pins are not exact.
 */
export const listPropertiesOnMap = query({
  args: {
    north: v.number(),
    south: v.number(),
    east: v.number(),
    west: v.number(),
    limit: v.optional(v.number()),
    filters: v.optional(v.any()),
  },
  handler: async (ctx, args) => {
    const parsedFilters = searchPropertiesSchema.safeParse(args.filters ?? {});
    if (!parsedFilters.success) throw new Error('Invalid map search filters.');

    const properties = await ctx.db
      .query('properties')
      .withIndex('by_status', (q) => q.eq('status', 'published'))
      .collect();

    const inBounds = properties.filter((property) => {
      if (property.isArchived) return false;
      if (property.latitude === undefined || property.longitude === undefined) return false;

      return (
        property.latitude <= args.north &&
        property.latitude >= args.south &&
        property.longitude <= args.east &&
        property.longitude >= args.west
      );
    });

    const filtered = filterProperties(inBounds, parsedFilters.data);

    return filtered.slice(0, args.limit ?? 500).map((property) => {
      const approximate = approximateCoordinate(
        property.latitude!,
        property.longitude!,
        property._id as string,
        APPROXIMATE_LOCATION_RADIUS_METERS,
      );

      return {
        id: property._id,
        title: property.title,
        slug: property.slug,
        latitude: approximate.latitude,
        longitude: approximate.longitude,
        /** How far the pin was moved from the true position. */
        radiusMeters: approximate.radiusMeters,
        /** The map is public, so the pin is never the true position. */
        precision: 'approximate' as const,
        price: property.price,
        rentAmount: property.rentAmount,
        currency: property.currency,
        transactionType: property.transactionType,
        propertyType: property.propertyType,
        bedrooms: property.bedrooms,
        bathrooms: property.bathrooms,
        imageUrls: property.imageUrls,
        isVerified: property.isVerified,
      };
    });
  },
});

/**
 * The listings most similar to the one a visitor is looking at.
 *
 * Similarity is scored by the shared rule so the "similar listings" strip on
 * a listing page and the "you might also like" rail agree.
 */
export const listSimilarProperties = query({
  args: {
    propertyId: v.id('properties'),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const source = await ctx.db.get(args.propertyId);
    if (!source) return [];

    const candidates = await ctx.db
      .query('properties')
      .withIndex('by_status', (q) => q.eq('status', 'published'))
      .collect();

    const published = candidates.filter(
      (property) => !property.isArchived && property._id !== source._id,
    );

    const similar = similarProperties(source, published, args.limit ?? 6);

    return Promise.all(
      similar.map(async (document) => ({
        ...toSummary(document),
        agency: (await resolveListingParties(ctx, document)).agency,
      })),
    );
  },
});

/**
 * The counts behind the filter panel.
 *
 * Each facet is counted over the listings that match the other filters, so
 * choosing "3 bedrooms" updates the count shown next to each district.
 */
export const getSearchFacets = query({
  args: { filters: v.optional(v.any()) },
  handler: async (ctx, args) => {
    const parsed = searchPropertiesSchema.parse(args.filters ?? {});

    const candidates = await collectCandidates(ctx, parsed);
    const published = candidates.filter(
      (property) => property.status === 'published' && !property.isArchived,
    );

    const base = filterProperties(
      published as unknown as DomainProperty[],
      parsed as unknown as Parameters<typeof filterProperties>[1],
    );

    const districts = new Map<string, number>();
    const propertyTypes = new Map<string, number>();
    const amenities = new Map<string, number>();
    const furnishings = new Map<string, number>();

    for (const property of base) {
      districts.set(property.district, (districts.get(property.district) ?? 0) + 1);
      propertyTypes.set(property.propertyType, (propertyTypes.get(property.propertyType) ?? 0) + 1);
      furnishings.set(property.furnishing, (furnishings.get(property.furnishing) ?? 0) + 1);

      for (const amenity of property.amenities) {
        amenities.set(amenity, (amenities.get(amenity) ?? 0) + 1);
      }
    }

    return {
      total: base.length,
      districts: [...districts.entries()].map(([value, count]) => ({ value, count })),
      propertyTypes: [...propertyTypes.entries()].map(([value, count]) => ({ value, count })),
      amenities: [...amenities.entries()].map(([value, count]) => ({ value, count })),
      furnishings: [...furnishings.entries()].map(([value, count]) => ({ value, count })),
    };
  },
});

/**
 * Increment the view counter for a listing.
 *
 * A separate mutation because Convex queries cannot write. Clients call this
 * once per listing view, without waiting for the result.
 */
export const recordPropertyView = mutation({
  args: {
    propertyId: v.id('properties'),
    ipAddress: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const property = await ctx.db.get(args.propertyId);
    if (!property) return null;

    // The counter is open to anybody, so it is counted by the address the
    // request came from. The limit is generous — browsing a hundred
    // listings is an ordinary afternoon — and exists only so that a
    // script cannot inflate the number until it means nothing.
    await assertPublicWriteAllowed(ctx, {
      kind: 'view',
      ipAddress: args.ipAddress,
    });

    await ctx.db.patch(args.propertyId, { viewCount: property.viewCount + 1 });

    await recordPublicWrite(ctx, { kind: 'view', ipAddress: args.ipAddress });

    return args.propertyId;
  },
});

async function recordListingHistory(
  ctx: MutationCtx,
  property: PropertyDoc,
  eventType:
    | 'created'
    | 'status-changed'
    | 'archived'
    | 'restored'
    | 'verification-added'
    | 'verification-withdrawn'
    | 'moderation-reviewed',
  details: {
    actorUserId?: Id<'users'>;
    fromStatus?: string;
    toStatus?: string;
    note?: string;
  } = {},
) {
  await ctx.db.insert('listingHistory', {
    propertyId: property._id,
    agencyId: property.agencyId,
    actorUserId: details.actorUserId,
    eventType,
    fromStatus: details.fromStatus,
    toStatus: details.toStatus,
    note: details.note,
    createdAt: now(),
  });
}

/** Public-safe lifecycle history for a published listing. */
export const getListingHistory = query({
  args: { propertyId: v.id('properties') },
  handler: async (ctx, args) => {
    const property = await ctx.db.get(args.propertyId);
    if (!property || property.status !== 'published' || property.isArchived) return [];

    const history = await ctx.db
      .query('listingHistory')
      .withIndex('by_property_created', (q) => q.eq('propertyId', args.propertyId))
      .collect();

    return history
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((entry) => ({
        eventType: entry.eventType,
        fromStatus: entry.fromStatus,
        toStatus: entry.toStatus,
        note: entry.note,
        createdAt: entry.createdAt,
      }));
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
    token: v.optional(v.string()),
    agencyId: v.id('agencies'),
    input: v.any(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const input = createPropertySchema.parse({
      ...args.input,
      agencyId: args.agencyId,
    });

    await requireAgencyAccess(ctx, user, args.agencyId, 'property:create');

    // The plan decides how many listings the agency may hold, and whether it
    // may add to them at all. A lapsed agency keeps everything it has; it
    // simply may not add another listing.
    await requireWriteAccess(ctx, args.agencyId);
    await assertWithinLimit(ctx, args.agencyId, 'maxProperties', 'properties');

    const timestamp = now();

    // The agency issues the reference when the agent leaves it blank.
    let reference = input.reference;
    if (!reference) {
      const existing = await ctx.db
        .query('properties')
        .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
        .collect();

      const references = existing
        .map((property) => property.reference)
        .filter((value): value is string => Boolean(value));

      reference = nextPropertyReference(input.district, references);
    }

    const propertyId = await ctx.db.insert('properties', {
      agencyId: args.agencyId,
      agentId: user._id,
      title: input.title,
      slug: uniqueSlug(input.title),
      reference,
      description: input.description,
      propertyType: input.propertyType,
      transactionType: input.transactionType,
      status: 'draft',
      price: input.price,
      rentAmount: input.rentAmount,
      viewingFee: input.viewingFee,
      currency: input.currency,
      paymentPeriod: input.paymentPeriod,
      negotiability: input.negotiability,
      bedrooms: input.bedrooms,
      bathrooms: input.bathrooms,
      sizeSqm: input.sizeSqm,
      plotSizeSqm: input.plotSizeSqm,
      parkingSpaces: input.parkingSpaces,
      furnishing: input.furnishing,
      district: input.district,
      city: input.city,
      area: input.area,
      address: input.address,
      latitude: input.latitude,
      longitude: input.longitude,
      availabilityStatus: input.availabilityStatus,
      availableFrom: input.availableFrom,
      landlord: input.landlord,
      amenities: input.amenities,
      imageUrls: input.imageUrls,
      imageThumbnailUrls: [],
      videoUrls: input.videoUrls,
      viewCount: 0,
      inquiryCount: 0,
      favoriteCount: 0,
      isFeatured: false,
      isVerified: false,
      verificationStatus: 'unverified',
      isArchived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await recordListingHistory(ctx, (await ctx.db.get(propertyId)) as PropertyDoc, 'created', {
      actorUserId: user._id,
      toStatus: 'draft',
    });

    return propertyId;
  },
});

/**
 * Edit a listing.
 *
 * Only the fields the client actually sent are written, so a partial edit
 * never blanks a field the form did not show.
 */
export const updateProperty = mutation({
  args: {
    token: v.optional(v.string()),
    propertyId: v.id('properties'),
    input: v.any(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new Error('Listing not found');
    }

    await requirePropertyAccess(ctx, user, property, 'property:update');
    await requireWriteAccess(ctx, property.agencyId);

    const input = updatePropertySchema.parse({ ...args.input, propertyId: args.propertyId });

    const patch: Record<string, unknown> = { updatedAt: now() };

    // Fields the platform always stores. An empty value here is ignored
    // rather than written, because a listing cannot exist without them.
    const requiredFields = [
      'title',
      'description',
      'propertyType',
      'transactionType',
      'currency',
      'negotiability',
      'bedrooms',
      'bathrooms',
      'parkingSpaces',
      'furnishing',
      'district',
      'availabilityStatus',
      'amenities',
      'imageUrls',
      'videoUrls',
    ] as const;

    // Fields the listing may leave empty. Sending one as "nothing" clears
    // it, which is how a listing loses an address or a plot size.
    const optionalFields = [
      'price',
      'rentAmount',
      'viewingFee',
      'paymentPeriod',
      'sizeSqm',
      'plotSizeSqm',
      'city',
      'area',
      'address',
      'latitude',
      'longitude',
      'availableFrom',
      'landlord',
      'reference',
    ] as const;

    for (const field of requiredFields) {
      // `Object.hasOwn` rather than a truthiness check: a field the client
      // did not send must keep the value it already had.
      if (Object.hasOwn(input, field) && input[field] !== undefined) {
        patch[field] = input[field];
      }
    }

    for (const field of optionalFields) {
      if (Object.hasOwn(input, field)) patch[field] = input[field];
    }

    await ctx.db.patch(args.propertyId, patch);
    return args.propertyId;
  },
});

/** Move a listing through its publication lifecycle. */
export const changePropertyStatus = mutation({
  args: {
    token: v.optional(v.string()),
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
    rejectionReason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new Error('Listing not found');
    }

    await requirePropertyAccess(ctx, user, property, 'property:publish');

    // Publishing is what counts against the agency's allowance of listings
    // that are live at the same time.
    if (args.status === 'published' && property.status !== 'published') {
      await requireWriteAccess(ctx, property.agencyId);
      await assertWithinLimit(ctx, property.agencyId, 'maxActiveListings', 'published listings');
    }

    const timestamp = now();
    const patch: Record<string, unknown> = {
      status: args.status,
      updatedAt: timestamp,
    };

    if (args.status === 'published' && !property.publishedAt) {
      patch.publishedAt = timestamp;
    }

    // A listing that comes off the market loses its published timestamp, so
    // republishing it puts it back at the top of the "newest" order.
    if (args.status !== 'published') {
      patch.publishedAt = undefined;
    }

    await ctx.db.patch(args.propertyId, patch);
    await recordListingHistory(ctx, property, 'status-changed', {
      actorUserId: user._id,
      fromStatus: property.status,
      toStatus: args.status,
      note: args.rejectionReason,
    });
    return args.propertyId;
  },
});

/**
 * Archive a listing.
 *
 * Archiving withdraws a listing from the public results while keeping it in
 * the agency's portfolio, together with its statistics and its history. It is
 * the reversible counterpart to deleting.
 */
export const archiveProperty = mutation({
  args: {
    token: v.optional(v.string()),
    propertyId: v.id('properties'),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new Error('Listing not found');
    }

    await requirePropertyAccess(ctx, user, property, 'property:publish');

    await ctx.db.patch(args.propertyId, {
      isArchived: true,
      archivedAt: now(),
      updatedAt: now(),
    });
    await recordListingHistory(ctx, property, 'archived', { actorUserId: user._id });

    return args.propertyId;
  },
});

/**
 * Bring an archived listing back into the agency's portfolio.
 */
export const restoreProperty = mutation({
  args: {
    token: v.optional(v.string()),
    propertyId: v.id('properties'),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new Error('Listing not found');
    }

    await requirePropertyAccess(ctx, user, property, 'property:publish');
    await requireWriteAccess(ctx, property.agencyId);

    await ctx.db.patch(args.propertyId, {
      isArchived: false,
      archivedAt: undefined,
      updatedAt: now(),
    });
    await recordListingHistory(ctx, property, 'restored', { actorUserId: user._id });

    return args.propertyId;
  },
});

/**
 * Delete a listing for good.
 *
 * This removes the listing and everything attached to it. It is separate from
 * archiving because it cannot be undone.
 */
export const deleteProperty = mutation({
  args: {
    token: v.optional(v.string()),
    propertyId: v.id('properties'),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new Error('Listing not found');
    }

    await requirePropertyAccess(ctx, user, property, 'property:delete');

    // Attachments go with the listing, or they would be orphaned rows.
    const media = await ctx.db
      .query('propertyMedia')
      .withIndex('by_property', (q) => q.eq('propertyId', args.propertyId))
      .collect();

    for (const item of media) {
      await ctx.db.delete(item._id);
    }

    const favorites = await ctx.db
      .query('favorites')
      .withIndex('by_property', (q) => q.eq('propertyId', args.propertyId))
      .collect();

    for (const favorite of favorites) {
      await ctx.db.delete(favorite._id);
    }

    await ctx.db.delete(args.propertyId);
    return args.propertyId;
  },
});

/**
 * Mark a listing as verified, or withdraw that verification.
 *
 * Verification is the promise the platform makes to a visitor, so it is only
 * ever set by someone who holds the authority to make it.
 */
export const setPropertyVerification = mutation({
  args: {
    token: v.optional(v.string()),
    propertyId: v.id('properties'),
    isVerified: v.boolean(),
  },
  handler: async (ctx, args) => {
    const actor = await requirePlatformDecider(ctx, args.token);
    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new Error('Listing not found');
    }

    await ctx.db.patch(args.propertyId, {
      isVerified: args.isVerified,
      verificationStatus: args.isVerified ? 'verified' : 'unverified',
      moderatedAt: now(),
      moderationNotes: args.isVerified
        ? 'Verified by the platform'
        : 'Verification withdrawn by the platform',
      updatedAt: now(),
    });
    await recordListingHistory(
      ctx,
      property,
      args.isVerified ? 'verification-added' : 'verification-withdrawn',
      {
        actorUserId: actor._id,
        fromStatus: property.verificationStatus,
        toStatus: args.isVerified ? 'verified' : 'unverified',
      },
    );

    await ctx.db.insert('auditLogs', {
      actorUserId: actor._id,
      agencyId: property.agencyId,
      action: args.isVerified
        ? 'property.verification.verified'
        : 'property.verification.unverified',
      entityType: 'property',
      entityId: property._id,
      metadata: { source: 'setPropertyVerification' },
      severity: 'notice',
      createdAt: now(),
    });

    return args.propertyId;
  },
});
