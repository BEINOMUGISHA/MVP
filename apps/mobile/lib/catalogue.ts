import {
  PROPERTY_CATEGORY_GROUPS,
  toAgentSummary,
  toAgencySummary,
  toListingDetail,
  toListingSummary,
  type AgencySummary,
  type AgentSummary,
  type ConvexAgency,
  type ConvexAgent,
  type ConvexListing,
  type ListingDetail,
  type ListingFilters,
  type ListingPage,
  type ListingSummary,
  type MapBounds,
  type MapListing,
  type PopularLocation,
  type PropertyCategory,
  type PublicStats,
  type RecentlyViewedListing,
  type SavedListing,
  type SearchFacets,
  type SavedSearchRecord,
} from '@webinfo-net/shared/catalogue';
import type { District } from '@webinfo-net/shared';

import { convexMutation, convexQuery, isSignedIn } from './session';

/**
 * The catalogue the phone reads.
 *
 * Every call here is the same call the website makes, against the same
 * deployment, and the documents are turned into the same shapes by the same
 * mapping — that mapping lives in `@webinfo-net/shared/catalogue`, so a listing
 * on the phone is a listing on the site, field for field.
 *
 * The difference is the session. The website reads the token from the cookie
 * the browser holds; the phone reads it from the secure store, and the token
 * travels with every call that depends on who is asking.
 */

/** The listings an agency paid to promote, newest first. */
export async function getFeaturedListings(limit = 6): Promise<ListingSummary[]> {
  const result = await convexQuery<{ items: ConvexListing[] }>('properties:listProperties', {
    filters: { isFeatured: true, sort: 'newest', limit },
    limit,
  });

  return result.items.map(toListingSummary);
}

/** The listings published most recently. */
export async function getRecentListings(limit = 6): Promise<ListingSummary[]> {
  const result = await convexQuery<{ items: ConvexListing[] }>('properties:listProperties', {
    filters: { sort: 'newest', limit },
    limit,
  });

  return result.items.map(toListingSummary);
}

/**
 * Search the listings.
 *
 * The cursor is opaque and belongs to this layer — a screen only ever passes
 * it back.
 */
export async function getListings(
  filters: ListingFilters = {},
  cursor?: string,
): Promise<ListingPage> {
  const limit = filters.limit ?? 12;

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

/** A single listing, addressed by its slug or its document id. */
export async function getListing(idOrSlug: string): Promise<ListingDetail | null> {
  const bySlug = await convexQuery<ConvexListing | null>('properties:getPropertyBySlug', {
    slug: idOrSlug,
  });

  if (bySlug) return toListingDetail(bySlug);

  const byId = await convexQuery<ConvexListing | null>('properties:getProperty', {
    propertyId: idOrSlug,
  });

  return byId ? toListingDetail(byId) : null;
}

/** The listings belonging to one agency. */
export async function getAgencyListings(agencyId: string, limit = 12): Promise<ListingSummary[]> {
  const result = await convexQuery<ConvexListing[]>('properties:listPropertiesByAgency', {
    agencyId,
    limit,
  });

  return result.map(toListingSummary);
}

/** The listings published by one agent. */
export async function getAgentListings(agentId: string, limit = 12): Promise<ListingSummary[]> {
  const result = await convexQuery<ConvexListing[]>('properties:listPropertiesByAgent', {
    agentId,
    limit,
  });

  return result.map(toListingSummary);
}

/** The agency directory. */
export async function getAgencies(
  options: {
    limit?: number;
    verifiedOnly?: boolean;
    search?: string;
    district?: string;
  } = {},
): Promise<AgencySummary[]> {
  const result = await convexQuery<ConvexAgency[]>('agencies:listAgencies', {
    limit: options.limit ?? 50,
    verifiedOnly: options.verifiedOnly,
    search: options.search,
    district: options.district,
  });

  return result.map(toAgencySummary);
}

/** One agency, with the people who work there. */
export async function getAgency(
  slug: string,
): Promise<(AgencySummary & { agents: AgentSummary[] }) | null> {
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

/** The agents a visitor can browse. */
export async function getAgents(
  options: { limit?: number; agencyId?: string; search?: string } = {},
): Promise<AgentSummary[]> {
  const result = await convexQuery<ConvexAgent[]>('agents:listAgents', {
    limit: options.limit ?? 60,
    agencyId: options.agencyId,
    search: options.search,
  });

  return result.map(toAgentSummary);
}

/** One agent, addressed by their slug or their document id. */
export async function getAgent(idOrSlug: string): Promise<AgentSummary | null> {
  const result = await convexQuery<ConvexAgent | null>('agents:getAgent', { id: idOrSlug });

  return result ? toAgentSummary(result) : null;
}

/** The neighbourhoods with the most live listings. */
export async function getPopularLocations(limit = 8): Promise<PopularLocation[]> {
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

/** The headline numbers shown across the app. */
export async function getPublicStats(): Promise<PublicStats> {
  return convexQuery<PublicStats>('properties:getPublicStats');
}

/**
 * The listing type groupings shown on the home screen.
 *
 * The counts are counted here rather than asked for, because the backend does
 * not publish a category table — the website counts the same way.
 */
export async function getPropertyCategories(): Promise<PropertyCategory[]> {
  const result = await convexQuery<{ items: ConvexListing[] }>('properties:listProperties', {
    filters: { sort: 'newest', limit: 60 },
    limit: 60,
  });

  const counts = result.items.reduce<Record<string, number>>((tally, listing) => {
    tally[listing.propertyType] = (tally[listing.propertyType] ?? 0) + 1;
    return tally;
  }, {});

  return PROPERTY_CATEGORY_GROUPS.map((category) => ({
    ...category,
    description: `${category.description} ${counts[category.type] ?? 0} available now.`,
  }));
}

/** The listings most similar to the one a visitor is looking at. */
export async function getSimilarListings(idOrSlug: string, limit = 6): Promise<ListingSummary[]> {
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
 *
 * The map query takes the viewport and nothing else, so the filters — when
 * there are any — are applied to the listings that come back. The website
 * does the same thing.
 */
export async function getMapListings(
  bounds: MapBounds,
  filters: ListingFilters = {},
): Promise<MapListing[]> {
  const result = await convexQuery<MapListing[]>('properties:listPropertiesOnMap', {
    north: bounds.north,
    south: bounds.south,
    east: bounds.east,
    west: bounds.west,
    limit: 500,
  });

  return result.filter((listing) => matchesMapFilters(listing, filters));
}

/**
 * Whether a listing on the map passes the filters.
 *
 * Only the filters the map listing carries can be checked here — a pin has no
 * amenities and no photographs to compare — so the others are left to the
 * search results, which the map screen shows alongside it.
 */
function matchesMapFilters(listing: MapListing, filters: ListingFilters): boolean {
  if (filters.propertyType && listing.propertyType !== filters.propertyType) return false;

  if (filters.transactionType && listing.transactionType !== filters.transactionType) return false;

  if (filters.bedrooms !== undefined && listing.bedrooms < filters.bedrooms) return false;

  if (filters.bathrooms !== undefined && listing.bathrooms < filters.bathrooms) return false;

  if (filters.minPrice !== undefined && (listing.price ?? 0) < filters.minPrice) return false;

  if (filters.maxPrice !== undefined && (listing.price ?? 0) > filters.maxPrice) return false;

  if (filters.minRent !== undefined && (listing.rentAmount ?? 0) < filters.minRent) return false;

  if (filters.maxRent !== undefined && (listing.rentAmount ?? 0) > filters.maxRent) return false;

  if (filters.verifiedOnly && !listing.isVerified) return false;

  return true;
}

/** The counts behind the filter panel. */
export async function getSearchFacets(filters: ListingFilters = {}): Promise<SearchFacets> {
  return convexQuery<SearchFacets>('properties:getSearchFacets', { filters });
}

/** The listings the visitor has saved. */
export async function getSavedListings(): Promise<SavedListing[]> {
  const result =
    await convexQuery<Array<{ favoriteId: string; savedAt: number; property: ConvexListing }>>(
      'favorites:listFavorites',
    );

  return result.map((item) => ({
    favoriteId: item.favoriteId,
    savedAt: item.savedAt,
    property: toListingSummary(item.property),
  }));
}

/** The listings the visitor opened recently. */
export async function getRecentlyViewed(): Promise<RecentlyViewedListing[]> {
  const result = await convexQuery<Array<{ viewedAt: number; property: ConvexListing }>>(
    'activity:listRecentlyViewed',
  );

  return result.map((item) => ({
    viewedAt: item.viewedAt,
    property: toListingSummary(item.property),
  }));
}

/**
 * Save a listing, or remove it from the saved list.
 *
 * The backend returns the state after the call, so the button can be
 * updated without a second round trip.
 */
export async function toggleSavedListing(
  propertyId: string,
): Promise<{ isFavorite: boolean; favoriteCount: number }> {
  return convexMutation<{ isFavorite: boolean; favoriteCount: number }>(
    'favorites:toggleFavorite',
    { propertyId },
  );
}

/**
 * Record that a listing was opened, so it can be shown again later.
 *
 * Two different things are recorded. The public view counter belongs to
 * the listing and is open to anybody. The recently-viewed history belongs
 * to the visitor, so it is only recorded for somebody who has signed in.
 *
 * Both are mutations. A Convex query cannot write, so a call that goes
 * through the query path fails at runtime — and the failure is invisible,
 * because these calls are made in the background and nobody is waiting
 * for the answer.
 */
export async function recordPropertyView(propertyId: string): Promise<void> {
  await convexMutation<string>('properties:recordPropertyView', { propertyId });

  if (isSignedIn()) {
    await convexMutation<{ ok: boolean }>('activity:recordPropertyViewed', { propertyId });
  }
}

/** Save the filters behind an Explore search to the signed-in account. */
export async function saveSearch(
  name: string,
  filters: Record<string, unknown>,
  resultCount: number,
): Promise<string> {
  return convexMutation<string>('activity:saveSearch', { name, filters, resultCount });
}

/** The signed-in customer's saved searches. */
export async function getSavedSearches(): Promise<SavedSearchRecord[]> {
  return convexQuery<SavedSearchRecord[]>('activity:listSavedSearches');
}

/** Remove a saved search owned by the signed-in customer. */
export async function deleteSavedSearch(savedSearchId: string): Promise<void> {
  await convexMutation('activity:deleteSavedSearch', { savedSearchId });
}

/* -------------------------------------------------------------------------- */
/* The viewing passes and the wallet                                           */
/* -------------------------------------------------------------------------- */

/** A pass package on sale. */
export interface PassPackageSummary {
  id: string;
  name: string;
  description?: string;
  price: number;
  currency: string;
  credits: number;
  validityDays: number;
  packageType: string;
  scope: string;
  promoLabel?: string;
  isActive: boolean;
}

/** The pass packages a customer can buy. */
export async function getPassCatalogue(agencyId?: string): Promise<PassPackageSummary[]> {
  return convexQuery<PassPackageSummary[]>('viewingPackages:listCatalogue', { agencyId });
}

/** The passes in the customer's wallet. */
export interface WalletPassSummary {
  id: string;
  packageName: string;
  packageType: string;
  scope: string;
  creditsTotal: number;
  creditsAvailable: number;
  creditsReserved: number;
  creditsConsumed: number;
  status: string;
  effectiveStatus: string;
  issuedAt: number;
  expiresAt: number;
  daysRemaining: number;
}

/** The customer's wallet. */
export async function getWallet(): Promise<WalletPassSummary[]> {
  return convexQuery<WalletPassSummary[]>('passWallet:myEntitlements');
}

/* -------------------------------------------------------------------------- */
/* Comparing and enquiring                                                    */
/* -------------------------------------------------------------------------- */

/** The listings the customer is comparing. */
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
  }>('comparisons:getComparison');

  return {
    id: result.id,
    name: result.name,
    properties: result.properties.map(toListingSummary),
    rows: result.rows,
  };
}

/** Add a listing to the comparison. */
export async function addToComparison(propertyId: string): Promise<void> {
  await convexMutation('comparisons:addToComparison', { propertyId });
}

/** Remove a listing from the comparison. */
export async function removeFromComparison(propertyId: string): Promise<void> {
  await convexMutation('comparisons:removeFromComparison', { propertyId });
}

/** Ask the agency about a listing. */
export async function createInquiry(
  propertyId: string,
  input: { name: string; email?: string; phone?: string; message: string },
): Promise<string> {
  return convexMutation<string>('inquiries:createPublicInquiry', { propertyId, input });
}

/** Send a message to the platform. */
export async function createContactMessage(input: {
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  kind?: string;
}): Promise<string> {
  return convexMutation<string>('contactMessages:createContactMessage', { input });
}

/** The inquiries the customer has sent. */
export interface MobileInquiry {
  id: string;
  propertyId: string;
  propertyTitle?: string;
  createdAt: number;
  status: string;
  isRead?: boolean;
  message?: string;
}

/** The customer's inquiries. */
export async function getMyInquiries(): Promise<MobileInquiry[]> {
  return convexQuery<MobileInquiry[]>('inquiries:listMyInquiries');
}

/** The notifications waiting for the customer. */
export interface MobileNotification {
  id: string;
  title: string;
  body?: string;
  kind?: string;
  createdAt: number;
  isRead?: boolean;
}

/** The customer's notifications. */
export async function getMyNotifications(): Promise<MobileNotification[]> {
  return convexQuery<MobileNotification[]>('inquiries:listMyNotifications');
}
