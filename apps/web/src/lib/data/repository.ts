import {
  decodeCursor,
  encodeCursor,
  type Amenity,
  type AvailabilityStatus,
  type Currency,
  type District,
  type FurnishingLevel,
  type Negotiability,
  type PropertyType,
  type TransactionType,
  type VerificationStatus,
} from '@webinfo-net/shared';

import { getSessionToken } from '@/lib/auth/session';

import { convexQuery, isConvexConfigured } from './convex-client';
import {
  SAMPLE_AGENCIES,
  SAMPLE_AGENTS,
  SAMPLE_CATEGORIES,
  SAMPLE_CATEGORY_COUNTS,
  SAMPLE_LISTINGS_VIEW,
  SAMPLE_POPULAR_LOCATIONS,
  SAMPLE_STATS,
} from './sample-data';
import type {
  AgencySummary,
  AgentSummary,
  AgentSchedule,
  GatewayPayment,
  GatewayPendingRefund,
  GatewayProvider,
  GatewayReconciliation,
  ListingDetail,
  ListingFilters,
  ListingPage,
  ListingSummary,
  MapBounds,
  MapListing,
  MapLocation,
  PassAgencyOption,
  PassPackage,
  PassPropertyOption,
  PassWallet,
  PopularLocation,
  PropertyCategory,
  PublicStats,
  RecentlyViewedListing,
  SavedListing,
  SavedSearchRecord,
  SearchFacets,
  ViewingDetail,
  ViewingProperty,
  ViewingSlotDay,
  ViewingSummary,
  WalletPayment,
} from './types';

/**
 * The public data layer.
 *
 * Every page on the public site reads through this module. It talks to Convex
 * when a deployment is configured and falls back to the development fixtures
 * when one is not — and it always reports which of the two happened, so the
 * interface can label the data honestly.
 *
 * The fallback is not a silent default. `source` travels with the data all
 * the way to the component that renders it, and the sample-data notice is
 * shown wherever sample data is on screen.
 */

/** A Convex document as it arrives over HTTP. */
interface ConvexDoc {
  _id: string;
  _creationTime: number;
  [key: string]: unknown;
}

/** The shape a Convex agency arrives in. */
type ConvexAgency = ConvexDoc & {
  name: string;
  slug: string;
  description?: string;
  logoUrl?: string;
  coverUrl?: string;
  contactEmail: string;
  contactPhone: string;
  address?: string;
  district?: District;
  isVerified: boolean;
  commissionRate: number;
  listingCount?: number;
  agentCount?: number;
  createdAt: number;
  updatedAt: number;
};

/** The shape a Convex agent arrives in. */
type ConvexAgent = ConvexDoc & {
  name: string;
  slug?: string;
  title?: string;
  bio?: string;
  specialisations?: string[];
  avatarUrl?: string;
  email: string;
  phone: string;
  isVerified: boolean;
  agencyId: string;
  agencyName: string;
  agencySlug: string;
  agencyVerified: boolean;
  district?: District;
  listingCount?: number;
  createdAt: number;
};

/** The shape a Convex listing arrives in. */
type ConvexListing = ConvexDoc & {
  title: string;
  slug?: string;
  reference?: string;
  description?: string;
  propertyType: PropertyType;
  transactionType: TransactionType;
  price?: number;
  rentAmount?: number;
  currency: Currency;
  paymentPeriod?: 'monthly' | 'quarterly' | 'semi-annual' | 'annual';
  negotiability: Negotiability;
  bedrooms: number;
  bathrooms: number;
  sizeSqm?: number;
  plotSizeSqm?: number;
  parkingSpaces: number;
  furnishing: FurnishingLevel;
  district: District;
  city?: string;
  area?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  availabilityStatus: AvailabilityStatus;
  availableFrom?: number;
  landlord?: { name: string; phone: string; email?: string };
  amenities: Amenity[];
  imageUrls: string[];
  videoUrls: string[];
  viewCount: number;
  inquiryCount?: number;
  favoriteCount?: number;
  isFeatured: boolean;
  isVerified: boolean;
  verificationStatus: VerificationStatus;
  isArchived: boolean;
  publishedAt?: number;
  expiresAt?: number;
  createdAt: number;
  updatedAt: number;
  agency?: ConvexAgency | null;
  agent?: ConvexAgent | null;
};

/* -------------------------------------------------------------------------- */
/* Mapping                                                                    */
/* -------------------------------------------------------------------------- */

function toAgencySummary(agency: ConvexAgency): AgencySummary {
  return {
    id: agency._id,
    name: agency.name,
    slug: agency.slug,
    description: agency.description,
    logoUrl: agency.logoUrl,
    coverUrl: agency.coverUrl,
    contactEmail: agency.contactEmail,
    contactPhone: agency.contactPhone,
    address: agency.address,
    district: agency.district,
    isVerified: agency.isVerified,
    commissionRate: agency.commissionRate,
    listingCount: agency.listingCount ?? 0,
    agentCount: agency.agentCount ?? 0,
    createdAt: agency.createdAt,
    updatedAt: agency.updatedAt,
  };
}

function toAgentSummary(agent: ConvexAgent): AgentSummary {
  return {
    id: agent._id,
    name: agent.name,
    slug: agent.slug,
    title: agent.title,
    bio: agent.bio,
    specialisations: agent.specialisations,
    avatarUrl: agent.avatarUrl,
    email: agent.email,
    phone: agent.phone,
    isVerified: agent.isVerified,
    agencyId: agent.agencyId,
    agencyName: agent.agencyName,
    agencySlug: agent.agencySlug,
    agencyVerified: agent.agencyVerified,
    district: agent.district,
    listingCount: agent.listingCount ?? 0,
    createdAt: agent.createdAt,
  };
}

function toListingSummary(listing: ConvexListing): ListingSummary {
  return {
    id: listing._id,
    // A listing created before slugs existed still needs a working URL.
    slug: listing.slug ?? listing._id,
    reference: listing.reference,
    title: listing.title,
    propertyType: listing.propertyType,
    transactionType: listing.transactionType,
    price: listing.price,
    rentAmount: listing.rentAmount,
    currency: listing.currency ?? 'UGX',
    paymentPeriod: listing.paymentPeriod,
    negotiability: listing.negotiability ?? 'negotiable',
    bedrooms: listing.bedrooms,
    bathrooms: listing.bathrooms,
    sizeSqm: listing.sizeSqm,
    plotSizeSqm: listing.plotSizeSqm,
    parkingSpaces: listing.parkingSpaces ?? 0,
    furnishing: listing.furnishing ?? 'unfurnished',
    district: listing.district,
    city: listing.city,
    area: listing.area,
    address: listing.address,
    amenities: listing.amenities ?? [],
    imageUrls: listing.imageUrls ?? [],
    videoUrls: listing.videoUrls ?? [],
    viewCount: listing.viewCount ?? 0,
    isFeatured: listing.isFeatured,
    isVerified: listing.isVerified,
    verificationStatus:
      listing.verificationStatus ?? (listing.isVerified ? 'verified' : 'unverified'),
    isArchived: listing.isArchived ?? false,
    availabilityStatus: listing.availabilityStatus ?? 'available-now',
    availableFrom: listing.availableFrom,
    publishedAt: listing.publishedAt,
    createdAt: listing.createdAt,
    agency: listing.agency ? toAgencySummary(listing.agency) : null,
    agent: listing.agent ? toAgentSummary(listing.agent) : null,
  };
}

function toListingDetail(listing: ConvexListing): ListingDetail {
  return {
    ...toListingSummary(listing),
    description: listing.description ?? '',
    latitude: listing.latitude,
    longitude: listing.longitude,
    landlord: listing.landlord,
    inquiryCount: listing.inquiryCount ?? 0,
    favoriteCount: listing.favoriteCount ?? 0,
    updatedAt: listing.updatedAt,
    expiresAt: listing.expiresAt,
  };
}

/* -------------------------------------------------------------------------- */
/* Sample-data equivalents                                                    */
/* -------------------------------------------------------------------------- */

function matchesSampleFilters(listing: ListingDetail, filters: ListingFilters): boolean {
  if (filters.district && listing.district !== filters.district) return false;

  if (filters.city && listing.city?.toLowerCase() !== filters.city.toLowerCase()) return false;

  if (filters.area && listing.area?.toLowerCase() !== filters.area.toLowerCase()) return false;

  if (filters.propertyType && listing.propertyType !== filters.propertyType) return false;

  if (filters.propertyTypes?.length && !filters.propertyTypes.includes(listing.propertyType)) {
    return false;
  }

  if (filters.transactionType && listing.transactionType !== filters.transactionType) return false;
  if (filters.bedrooms !== undefined && listing.bedrooms < filters.bedrooms) return false;
  if (filters.bathrooms !== undefined && listing.bathrooms < filters.bathrooms) return false;
  if (filters.agencyId && listing.agency?.id !== filters.agencyId) return false;
  if (filters.agentId && listing.agent?.id !== filters.agentId) return false;
  if (filters.isFeatured !== undefined && listing.isFeatured !== filters.isFeatured) return false;
  if (filters.verifiedOnly && !listing.isVerified) return false;
  if (filters.availableNow && listing.availabilityStatus !== 'available-now') return false;

  if (filters.availableFrom !== undefined) {
    const from = listing.availableFrom ?? 0;
    if (from < filters.availableFrom) return false;
  }

  if (filters.furnishing) {
    const rank: Record<FurnishingLevel, number> = {
      unfurnished: 0,
      'semi-furnished': 1,
      furnished: 2,
    };
    if (rank[listing.furnishing] < rank[filters.furnishing]) return false;
  }

  // The price bounds whatever the listing is asking for.
  const asking = listing.transactionType === 'rent' ? listing.rentAmount : listing.price;

  if (filters.minPrice !== undefined && (asking ?? 0) < filters.minPrice) return false;
  if (filters.maxPrice !== undefined && (asking ?? 0) > filters.maxPrice) return false;

  if (filters.minRent !== undefined && (listing.rentAmount ?? 0) < filters.minRent) return false;
  if (filters.maxRent !== undefined && (listing.rentAmount ?? 0) > filters.maxRent) return false;

  if (filters.amenities && filters.amenities.length > 0) {
    const owned = new Set(listing.amenities);
    if (!filters.amenities.every((amenity) => owned.has(amenity))) return false;
  }

  if (filters.bounds) {
    if (listing.latitude === undefined || listing.longitude === undefined) return false;
    const { north, south, east, west } = filters.bounds;
    if (listing.latitude > north || listing.latitude < south) return false;
    if (listing.longitude > east || listing.longitude < west) return false;
  }

  if (filters.search) {
    const needle = filters.search.toLowerCase();
    const haystack = [
      listing.title,
      listing.description,
      listing.area,
      listing.city,
      listing.address,
      listing.reference,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (!haystack.includes(needle)) return false;
  }

  return true;
}

function sortSampleListings(items: ListingDetail[], sort: ListingFilters['sort']): ListingDetail[] {
  const sorted = [...items];
  const priceOf = (listing: ListingDetail) =>
    listing.transactionType === 'rent' ? (listing.rentAmount ?? 0) : (listing.price ?? 0);

  switch (sort) {
    case 'price-asc':
      return sorted.sort((a, b) => priceOf(a) - priceOf(b));
    case 'price-desc':
      return sorted.sort((a, b) => priceOf(b) - priceOf(a));
    case 'popular':
      return sorted.sort(
        (a, b) => b.viewCount + b.favoriteCount * 3 - (a.viewCount + a.favoriteCount * 3),
      );
    case 'featured':
      return sorted.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));
    case 'largest':
      return sorted.sort((a, b) => (b.sizeSqm ?? 0) - (a.sizeSqm ?? 0));
    case 'most-bedrooms':
      return sorted.sort((a, b) => b.bedrooms - a.bedrooms || b.bathrooms - a.bathrooms);
    case 'newest':
    default:
      return sorted.sort((a, b) => (b.publishedAt ?? b.createdAt) - (a.publishedAt ?? a.createdAt));
  }
}

/* -------------------------------------------------------------------------- */
/* Public API                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * The listings a visitor should see first — the ones an agency paid to
 * promote, newest first.
 */
export async function getFeaturedListings(limit = 6): Promise<ListingSummary[]> {
  if (!isConvexConfigured()) {
    return SAMPLE_LISTINGS_VIEW.filter((listing) => listing.isFeatured)
      .slice(0, limit)
      .map((listing) => listing as ListingSummary);
  }

  const result = await convexQuery<{ items: ConvexListing[] }>('properties:listProperties', {
    filters: { isFeatured: true, sort: 'newest', limit },
    limit,
  });

  return result.items.map(toListingSummary);
}

/**
 * The most recently published listings.
 */
export async function getRecentListings(limit = 6): Promise<ListingSummary[]> {
  if (!isConvexConfigured()) {
    return SAMPLE_LISTINGS_VIEW.slice(0, limit).map((listing) => listing as ListingSummary);
  }

  const result = await convexQuery<{ items: ConvexListing[] }>('properties:listProperties', {
    filters: { sort: 'newest', limit },
    limit,
  });

  return result.items.map(toListingSummary);
}

/**
 * Search the listings.
 *
 * The cursor is opaque and belongs to the repository — the page only ever
 * passes it back.
 */
export async function getListings(
  filters: ListingFilters = {},
  cursor?: string,
): Promise<ListingPage> {
  const limit = filters.limit ?? 12;

  if (!isConvexConfigured()) {
    const matched = SAMPLE_LISTINGS_VIEW.filter((listing) =>
      matchesSampleFilters(listing, filters),
    );
    const sorted = sortSampleListings(matched, filters.sort);

    const offset = decodeCursor(cursor);
    const start = offset > 0 ? offset : 0;
    const page = sorted.slice(start, start + limit);
    const nextOffset = start + page.length;

    return {
      items: page.map((listing) => listing as ListingSummary),
      total: sorted.length,
      continueCursor: nextOffset < sorted.length ? encodeCursor(nextOffset) : null,
      isDone: nextOffset >= sorted.length,
      source: 'sample',
    };
  }

  const result = await convexQuery<{
    items: ConvexListing[];
    total: number;
    continueCursor: string | null;
    isDone: boolean;
  }>('properties:listProperties', { filters: { ...filters, limit }, cursor, limit });

  return {
    items: result.items.map(toListingSummary),
    total: result.total,
    continueCursor: result.continueCursor,
    isDone: result.isDone,
    source: 'live',
  };
}

/**
 * A single listing, addressed by its slug or its document id.
 */
export async function getListing(idOrSlug: string): Promise<ListingDetail | null> {
  if (!isConvexConfigured()) {
    const found = SAMPLE_LISTINGS_VIEW.find(
      (listing) => listing.slug === idOrSlug || listing.id === idOrSlug,
    );
    return found ?? null;
  }

  const bySlug = await convexQuery<ConvexListing | null>('properties:getPropertyBySlug', {
    slug: idOrSlug,
  });

  if (bySlug) return toListingDetail(bySlug);

  const byId = await convexQuery<ConvexListing | null>('properties:getProperty', {
    propertyId: idOrSlug,
  });

  return byId ? toListingDetail(byId) : null;
}

/**
 * The listings belonging to one agency.
 */
export async function getAgencyListings(agencyId: string, limit = 12): Promise<ListingSummary[]> {
  if (!isConvexConfigured()) {
    return SAMPLE_LISTINGS_VIEW.filter((listing) => listing.agency?.id === agencyId)
      .slice(0, limit)
      .map((listing) => listing as ListingSummary);
  }

  const result = await convexQuery<ConvexListing[]>('properties:listPropertiesByAgency', {
    agencyId,
    limit,
  });

  return result.map(toListingSummary);
}

/**
 * The listings published by one agent.
 */
export async function getAgentListings(agentId: string, limit = 12): Promise<ListingSummary[]> {
  if (!isConvexConfigured()) {
    return SAMPLE_LISTINGS_VIEW.filter((listing) => listing.agent?.id === agentId)
      .slice(0, limit)
      .map((listing) => listing as ListingSummary);
  }

  const result = await convexQuery<ConvexListing[]>('properties:listPropertiesByAgent', {
    agentId,
    limit,
  });

  return result.map(toListingSummary);
}

/**
 * The agency directory.
 */
export async function getAgencies(
  options: {
    limit?: number;
    verifiedOnly?: boolean;
    search?: string;
    district?: string;
  } = {},
): Promise<AgencySummary[]> {
  if (!isConvexConfigured()) {
    const needle = options.search?.trim().toLowerCase();

    return SAMPLE_AGENCIES.filter((agency) => {
      if (options.verifiedOnly && !agency.isVerified) return false;
      if (options.district && agency.district !== options.district) return false;
      if (needle) {
        const haystack = [agency.name, agency.description, agency.address]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      return true;
    })
      .sort((a, b) => Number(b.isVerified) - Number(a.isVerified) || a.name.localeCompare(b.name))
      .slice(0, options.limit ?? 50);
  }

  const result = await convexQuery<ConvexAgency[]>('agencies:listAgencies', {
    limit: options.limit ?? 50,
    verifiedOnly: options.verifiedOnly,
    search: options.search,
    district: options.district,
  });

  return result.map(toAgencySummary);
}

/**
 * One agency, with the people who work there.
 */
export async function getAgency(
  slug: string,
): Promise<(AgencySummary & { agents: AgentSummary[] }) | null> {
  if (!isConvexConfigured()) {
    const agency = SAMPLE_AGENCIES.find((item) => item.slug === slug);
    if (!agency) return null;

    return {
      ...agency,
      agents: SAMPLE_AGENTS.filter((agent) => agent.agencyId === agency.id),
    };
  }

  const result = await convexQuery<(ConvexAgency & { agents?: ConvexAgent[] }) | null>(
    'agencies:getAgencyBySlug',
    { slug },
  );

  if (!result) return null;

  return {
    ...toAgencySummary(result),
    agents: (result.agents ?? []).map(toAgentSummary),
  };
}

/**
 * The agents a visitor can browse.
 */
export async function getAgents(
  options: { limit?: number; agencyId?: string; search?: string } = {},
): Promise<AgentSummary[]> {
  if (!isConvexConfigured()) {
    const needle = options.search?.trim().toLowerCase();

    return SAMPLE_AGENTS.filter((agent) => {
      if (options.agencyId && agent.agencyId !== options.agencyId) return false;
      if (needle) {
        const haystack = [agent.name, agent.title, agent.agencyName]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      return true;
    }).slice(0, options.limit ?? 60);
  }

  const result = await convexQuery<ConvexAgent[]>('agents:listAgents', {
    limit: options.limit ?? 60,
    agencyId: options.agencyId,
    search: options.search,
  });

  return result.map(toAgentSummary);
}

/**
 * One agent, addressed by their slug or their document id.
 */
export async function getAgent(idOrSlug: string): Promise<AgentSummary | null> {
  if (!isConvexConfigured()) {
    return SAMPLE_AGENTS.find((agent) => agent.slug === idOrSlug || agent.id === idOrSlug) ?? null;
  }

  const result = await convexQuery<ConvexAgent | null>('agents:getAgent', { id: idOrSlug });
  return result ? toAgentSummary(result) : null;
}

/**
 * The neighbourhoods with the most live listings.
 */
export async function getPopularLocations(limit = 8): Promise<PopularLocation[]> {
  if (!isConvexConfigured()) {
    return SAMPLE_POPULAR_LOCATIONS.slice(0, limit);
  }

  const result = await convexQuery<{ area: string; district: District; count: number }[]>(
    'properties:listPopularLocations',
    { limit },
  );

  return result.map((item) => ({
    name: item.area,
    district: item.district,
    listingCount: item.count,
  }));
}

/**
 * The headline numbers shown across the site.
 */
export async function getPublicStats(): Promise<PublicStats> {
  if (!isConvexConfigured()) {
    return SAMPLE_STATS;
  }

  return convexQuery<PublicStats>('properties:getPublicStats');
}

/**
 * The listing type groupings shown on the homepage, with live counts.
 */
export async function getPropertyCategories(): Promise<PropertyCategory[]> {
  if (!isConvexConfigured()) {
    return SAMPLE_CATEGORIES.map((category) => ({
      ...category,
      description: `${category.description} ${SAMPLE_CATEGORY_COUNTS[category.type] ?? 0} available now.`,
    }));
  }

  const counts = await countListingsByType();

  return SAMPLE_CATEGORIES.map((category) => ({
    ...category,
    description: `${category.description} ${counts[category.type] ?? 0} available now.`,
  }));
}

/**
 * How many live listings sit under each property type.
 */
async function countListingsByType(): Promise<Record<string, number>> {
  const result = await convexQuery<{ items: ConvexListing[] }>('properties:listProperties', {
    filters: { sort: 'newest', limit: 60 },
    limit: 60,
  });

  return result.items.reduce<Record<string, number>>((counts, listing) => {
    counts[listing.propertyType] = (counts[listing.propertyType] ?? 0) + 1;
    return counts;
  }, {});
}

/**
 * The listings most similar to the one a visitor is looking at.
 */
export async function getSimilarListings(idOrSlug: string, limit = 6): Promise<ListingSummary[]> {
  if (!isConvexConfigured()) {
    const source = SAMPLE_LISTINGS_VIEW.find(
      (listing) => listing.slug === idOrSlug || listing.id === idOrSlug,
    );
    if (!source) return [];

    // The sample set is scored with the same rule the backend uses.
    const { similarProperties } = await import('@webinfo-net/business-logic');

    const similar = similarProperties(
      source as unknown as Parameters<typeof similarProperties>[0],
      SAMPLE_LISTINGS_VIEW as unknown as Parameters<typeof similarProperties>[1],
      limit,
    );

    return similar.map((listing) => listing as unknown as ListingSummary);
  }

  const listing = await getListing(idOrSlug);
  if (!listing) return [];

  const result = await convexQuery<ConvexListing[]>('properties:listSimilarProperties', {
    propertyId: listing.id,
    limit,
  });

  return result.map(toListingSummary);
}

/**
 * The listings that sit inside a map viewport.
 */
export async function getMapListings(
  bounds: MapBounds,
  filters: ListingFilters = {},
): Promise<MapListing[]> {
  if (!isConvexConfigured()) {
    const matched = SAMPLE_LISTINGS_VIEW.filter((listing) =>
      matchesSampleFilters(listing, { ...filters, bounds }),
    );

    return matched
      .filter((listing) => listing.latitude !== undefined && listing.longitude !== undefined)
      .map((listing) => ({
        id: listing.id,
        slug: listing.slug,
        title: listing.title,
        latitude: listing.latitude as number,
        longitude: listing.longitude as number,
        price: listing.price,
        rentAmount: listing.rentAmount,
        currency: listing.currency,
        transactionType: listing.transactionType,
        propertyType: listing.propertyType,
        bedrooms: listing.bedrooms,
        bathrooms: listing.bathrooms,
        imageUrls: listing.imageUrls,
        isVerified: listing.isVerified,
      }));
  }

  const result = await convexQuery<MapListing[]>('properties:listPropertiesOnMap', {
    north: bounds.north,
    south: bounds.south,
    east: bounds.east,
    west: bounds.west,
    limit: 500,
  });

  return result;
}

/**
 * The counts behind the filter panel.
 */
export async function getSearchFacets(filters: ListingFilters = {}): Promise<SearchFacets> {
  if (!isConvexConfigured()) {
    const matched = SAMPLE_LISTINGS_VIEW.filter((listing) =>
      matchesSampleFilters(listing, filters),
    );

    const count = (values: string[]) =>
      values.reduce<Record<string, number>>((counts, value) => {
        counts[value] = (counts[value] ?? 0) + 1;
        return counts;
      }, {});

    const districts = count(matched.map((listing) => listing.district));
    const propertyTypes = count(matched.map((listing) => listing.propertyType));
    const furnishings = count(matched.map((listing) => listing.furnishing));
    const amenities = count(matched.flatMap((listing) => listing.amenities));

    return {
      total: matched.length,
      districts: Object.entries(districts).map(([value, total]) => ({ value, count: total })),
      propertyTypes: Object.entries(propertyTypes).map(([value, total]) => ({
        value,
        count: total,
      })),
      amenities: Object.entries(amenities).map(([value, total]) => ({ value, count: total })),
      furnishings: Object.entries(furnishings).map(([value, total]) => ({ value, count: total })),
    };
  }

  const result = await convexQuery<SearchFacets>('properties:getSearchFacets', { filters });

  return result;
}

/**
 * The listings the visitor has saved.
 */
export async function getSavedListings(): Promise<SavedListing[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();

  const result = await convexQuery<
    Array<{ favoriteId: string; savedAt: number; property: ConvexListing }>
  >('favorites:listFavorites', {}, token);

  return result.map((item) => ({
    favoriteId: item.favoriteId,
    savedAt: item.savedAt,
    property: toListingSummary(item.property),
  }));
}

/**
 * The listings the visitor opened recently.
 */
export async function getRecentlyViewed(): Promise<RecentlyViewedListing[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();

  const result = await convexQuery<Array<{ viewedAt: number; property: ConvexListing }>>(
    'activity:listRecentlyViewed',
    {},
    token,
  );

  return result.map((item) => ({
    viewedAt: item.viewedAt,
    property: toListingSummary(item.property),
  }));
}

/**
 * The listings the visitor is comparing.
 */
export async function getComparison(): Promise<{
  id: string | null;
  name?: string;
  properties: ListingSummary[];
  rows: Array<{
    field: string;
    label: string;
    values: Array<string | number | boolean | null>;
    same: boolean;
  }>;
}> {
  if (!isConvexConfigured()) return { id: null, properties: [], rows: [] };

  const token = await getSessionToken();

  const result = await convexQuery<{
    id: string | null;
    name?: string;
    properties: ConvexListing[];
    rows: Array<{
      field: string;
      label: string;
      values: Array<string | number | boolean | null>;
      same: boolean;
    }>;
  }>('comparisons:getComparison', {}, token);

  return {
    id: result.id,
    name: result.name,
    properties: result.properties.map(toListingSummary),
    rows: result.rows,
  };
}

/**
 * The searches the visitor asked the platform to remember.
 */
export async function getSavedSearches(): Promise<SavedSearchRecord[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();

  return convexQuery<SavedSearchRecord[]>('activity:listSavedSearches', {}, token);
}

/**
 * The agency the signed-in user belongs to.
 *
 * This is what an agent's workspace is built around: every listing they
 * create belongs to this agency, and the backend checks the membership before
 * it writes anything.
 */
export async function getCurrentAgency(): Promise<{
  id: string;
  name: string;
  slug: string;
  role: string;
  canManageListings: boolean;
  listingCount: number;
} | null> {
  if (!isConvexConfigured()) return null;

  const token = await getSessionToken();
  if (!token) return null;

  try {
    const result = await convexQuery<{
      _id: string;
      name: string;
      slug: string;
      role: string;
      canManageListings: boolean;
      listingCount: number;
    } | null>('agencies:getAgencyForUser', {}, token);

    if (!result) return null;

    return {
      id: result._id,
      name: result.name,
      slug: result.slug,
      role: result.role,
      canManageListings: result.canManageListings,
      listingCount: result.listingCount,
    };
  } catch {
    return null;
  }
}

/**
 * The agency's own portfolio — the listings it is managing.
 *
 * Only the agency that owns a listing can see it, so this is the list an
 * agent works from.
 */
export async function getAgencyPortfolio(
  agencyId: string,
  options: { includeArchived?: boolean } = {},
): Promise<ListingSummary[]> {
  if (!isConvexConfigured()) {
    const matched = SAMPLE_LISTINGS_VIEW.filter((listing) => listing.agency?.id === agencyId);
    return matched.map((listing) => listing as unknown as ListingSummary);
  }

  const token = await getSessionToken();

  const result = await convexQuery<ConvexListing[]>(
    'properties:listPropertiesByAgency',
    {
      agencyId,
      limit: 200,
    },
    token,
  );

  const listings = result.map(toListingSummary);

  return options.includeArchived ? listings : listings.filter((listing) => !listing.isArchived);
}

/* -------------------------------------------------------------------------- */
/* Viewing passes                                                               */
/* -------------------------------------------------------------------------- */

/**
 * The customer's wallet.
 *
 * The wallet is the customer's own record, so it needs the session; there is
 * no sample-data version of it, because a wallet of made-up credits would be
 * worse than no wallet at all.
 */
export async function getPassWallet(): Promise<PassWallet | null> {
  if (!isConvexConfigured()) return null;

  const token = await getSessionToken();
  if (!token) return null;

  const wallet = await convexQuery<PassWallet>('passWallet:myWallet', {}, token);

  return wallet;
}

/**
 * The packages on sale across the platform.
 *
 * This one is public: a visitor has to be able to see what they are buying,
 * and the policies travel with the package so the customer knows the terms
 * before they pay.
 */
export async function getPassCatalogue(): Promise<PassPackage[]> {
  if (!isConvexConfigured()) return [];

  try {
    const packages = await convexQuery<PassPackage[]>('viewingPackages:listCatalogue', {});

    return packages;
  } catch {
    // The catalogue is public, so a backend that cannot be reached must not
    // take the page down with it. The page says there is nothing on sale.
    return [];
  }
}

/**
 * The packages an agency sells, including the ones it has taken off sale.
 *
 * This is the administrator's list, so it needs the session.
 */
export async function getAgencyPassPackages(agencyId: string): Promise<PassPackage[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  const packages = await convexQuery<PassPackage[]>(
    'viewingPackages:listPackages',
    { agencyId },
    token,
  );

  return packages;
}

/**
 * The payments an agency is waiting to settle.
 *
 * A purchase is recorded the moment the customer pays; the credits are issued
 * when the payment is verified, so this list is what the agency looks at.
 */
export async function getAgencyPassPayments(agencyId: string): Promise<WalletPayment[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  return await convexQuery<WalletPayment[]>('passPayments:listPayments', { agencyId }, token);
}

/** The agencies an administrator may include in a package. */ export async function getPassAgencyOptions(): Promise<
  PassAgencyOption[]
> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  return await convexQuery<PassAgencyOption[]>(
    'viewingPackages:listParticipatingAgencies',
    {},
    token,
  );
}

/** The listings an administrator may include in a package. */
export async function getPassPropertyOptions(agencyId?: string): Promise<PassPropertyOption[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  return await convexQuery<PassPropertyOption[]>(
    'viewingPackages:listEligibleProperties',
    agencyId ? { agencyId } : {},
    token,
  );
}

/* -------------------------------------------------------------------------- */
/* The payment gateway                                                           */
/* -------------------------------------------------------------------------- */

/**
 * The providers the platform can take money through.
 *
 * This one is deliberately not behind the session: the payment screen has to
 * know which methods are on offer before anybody has signed in. It carries no
 * credential — only a label, a mode and the names of any missing settings.
 */
export async function getPaymentProviders(): Promise<GatewayProvider[]> {
  if (!isConvexConfigured()) return [];

  const result = await convexQuery<{ providers: GatewayProvider[] }>(
    'payments:listPaymentProviders',
    {},
  );

  return result.providers;
}

/**
 * The reconciliation report.
 *
 * Platform staff only. The backend refuses anybody else, so a failure here is
 * a permission problem rather than a missing deployment.
 */
export async function getReconciliationSummary(): Promise<GatewayReconciliation | null> {
  if (!isConvexConfigured()) return null;

  const token = await getSessionToken();
  if (!token) return null;

  return await convexQuery<GatewayReconciliation>(
    'paymentReconciliation:reconciliationSummary',
    {},
    token,
  );
}

/**
 * The settled payments that nobody has signed off yet.
 */
export async function getUnreconciledPayments(): Promise<GatewayPayment[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  return await convexQuery<GatewayPayment[]>(
    'paymentReconciliation:listUnreconciledPayments',
    {},
    token,
  );
}

/**
 * Every payment on record, newest first.
 */
export async function getAllPayments(): Promise<GatewayPayment[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  return await convexQuery<GatewayPayment[]>('paymentReconciliation:listAllPayments', {}, token);
}

/**
 * The refunds that were recorded but are still waiting for a person.
 */
export async function getPendingRefunds(): Promise<GatewayPendingRefund[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  return await convexQuery<GatewayPendingRefund[]>(
    'paymentReconciliation:listPendingRefunds',
    {},
    token,
  );
}

/* -------------------------------------------------------------------------- */
/* Viewings                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * The customer's own viewings, newest first.
 *
 * This is the customer's record, so it needs the session; there is no
 * sample-data version of it, because a history of made-up viewings would be
 * worse than no history at all.
 */
export async function getViewingHistory(): Promise<ViewingSummary[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  return await convexQuery<ViewingSummary[]>('viewings:myViewingHistory', {}, token);
}

/**
 * One viewing, in full.
 *
 * The customer who booked it and the staff who host it both read it; the
 * backend decides which of them is asking.
 */
export async function getViewingDetail(bookingId: string): Promise<ViewingDetail | null> {
  if (!isConvexConfigured()) return null;

  const token = await getSessionToken();
  if (!token) return null;

  try {
    return await convexQuery<ViewingDetail>('viewings:getViewingDetail', { bookingId }, token);
  } catch {
    return null;
  }
}

/**
 * The listings the customer's passes reach.
 *
 * These are the listings a viewing may be booked against, so the list comes
 * from the customer's own passes rather than from the whole catalogue.
 */
export async function getBookableProperties(): Promise<ViewingProperty[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  return await convexQuery<ViewingProperty[]>('viewings:listBookableProperties', {}, token);
}

/**
 * The slots an agent offers on a date.
 */
export async function getViewingSlots(
  propertyId: string,
  date: string,
): Promise<ViewingSlotDay | null> {
  if (!isConvexConfigured()) return null;

  return await convexQuery<ViewingSlotDay>('viewings:listAvailableSlots', { propertyId, date });
}

/**
 * The map view of a listing.
 *
 * The backend decides how precise the point may be: the exact location for the
 * people entitled to it, and an approximate point for everybody else.
 */
export async function getMapLocation(
  propertyId: string,
  bookingId?: string,
): Promise<MapLocation | null> {
  if (!isConvexConfigured()) return null;

  const token = await getSessionToken();

  try {
    return await convexQuery<MapLocation>(
      'maps:getMapLocation',
      { propertyId, bookingId },
      token,
    );
  } catch {
    return null;
  }
}

/**
 * An agent's day.
 */
export async function getAgentSchedule(date: string): Promise<AgentSchedule | null> {
  if (!isConvexConfigured()) return null;

  const token = await getSessionToken();
  if (!token) return null;

  try {
    return await convexQuery<AgentSchedule>('viewings:agentSchedule', { date }, token);
  } catch {
    return null;
  }
}
