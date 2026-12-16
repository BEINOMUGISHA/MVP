import { decodeCursor, encodeCursor, type District } from '@webinfo-net/shared';

import { getSessionToken } from '@/lib/auth/session';

import {
  matchesSampleFilters,
  sortSampleListings,
  toAgencySummary,
  toAgentSummary,
  toListingDetail,
  toListingSummary,
  type ConvexAgency,
  type ConvexAgent,
  type ConvexListing,
} from '@webinfo-net/shared/catalogue';

import { convexMutation, convexQuery, isConvexConfigured, mayUseSampleData } from './convex-client';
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

/* -------------------------------------------------------------------------- */
/* Mapping                                                                    */
/* -------------------------------------------------------------------------- */

/* -------------------------------------------------------------------------- */
/* Sample-data equivalents                                                    */
/* -------------------------------------------------------------------------- */

/* -------------------------------------------------------------------------- */
/* Public API                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * The listings a visitor should see first — the ones an agency paid to
 * promote, newest first.
 */
export async function getFeaturedListings(limit = 6): Promise<ListingSummary[]> {
  if (mayUseSampleData()) {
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

/** Notifications waiting for the signed-in customer. */
export async function getMyNotifications(): Promise<
  Array<{
    id: string;
    title: string;
    body?: string;
    kind?: string;
    createdAt: number;
    isRead?: boolean;
  }>
> {
  if (!isConvexConfigured()) return [];
  const token = await getSessionToken();
  if (!token) return [];

  return convexQuery<
    Array<{
      id: string;
      title: string;
      body?: string;
      kind?: string;
      createdAt: number;
      isRead?: boolean;
    }>
  >('inquiries:listMyNotifications', { limit: 100 }, token);
}

/**
 * The most recently published listings.
 */
export async function getRecentListings(limit = 6): Promise<ListingSummary[]> {
  if (mayUseSampleData()) {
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

  if (mayUseSampleData()) {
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
  if (mayUseSampleData()) {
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
  if (mayUseSampleData()) {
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
  if (mayUseSampleData()) {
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
  if (mayUseSampleData()) {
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
  if (mayUseSampleData()) {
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
  if (mayUseSampleData()) {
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
  if (mayUseSampleData()) {
    return SAMPLE_AGENTS.find((agent) => agent.slug === idOrSlug || agent.id === idOrSlug) ?? null;
  }

  const result = await convexQuery<ConvexAgent | null>('agents:getAgent', { id: idOrSlug });
  return result ? toAgentSummary(result) : null;
}

/**
 * The neighbourhoods with the most live listings.
 */
export async function getPopularLocations(limit = 8): Promise<PopularLocation[]> {
  if (mayUseSampleData()) {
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
  if (mayUseSampleData()) {
    return SAMPLE_STATS;
  }

  return convexQuery<PublicStats>('properties:getPublicStats');
}

/**
 * The listing type groupings shown on the homepage, with live counts.
 */
export async function getPropertyCategories(): Promise<PropertyCategory[]> {
  if (mayUseSampleData()) {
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
  if (mayUseSampleData()) {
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
  if (mayUseSampleData()) {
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
  if (mayUseSampleData()) {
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
 *
 * The saved list belongs to an account, so a visitor who is not signed in has
 * none. The backend refuses an anonymous caller, and a refusal that took the
 * page down with it would leave the visitor with nothing at all, so the
 * question is only asked when there is somebody to ask it about.
 */
export async function getSavedListings(): Promise<SavedListing[]> {
  if (mayUseSampleData()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  try {
    const result = await convexQuery<
      Array<{ favoriteId: string; savedAt: number; property: ConvexListing }>
    >('favorites:listFavorites', {}, token);

    return result.map((item) => ({
      favoriteId: item.favoriteId,
      savedAt: item.savedAt,
      property: toListingSummary(item.property),
    }));
  } catch {
    // A session that has expired, or a backend that cannot be reached, must
    // not take the page down with it. The page says there is nothing saved.
    return [];
  }
}

/**
 * The listings the visitor opened recently.
 *
 * The history belongs to an account, and the rail it feeds is a convenience
 * rather than the page itself — so a visitor who is not signed in, or whose
 * session the backend no longer accepts, is shown the page without the rail.
 */
export async function getRecentlyViewed(): Promise<RecentlyViewedListing[]> {
  if (mayUseSampleData()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  try {
    const result = await convexQuery<Array<{ viewedAt: number; property: ConvexListing }>>(
      'activity:listRecentlyViewed',
      {},
      token,
    );

    return result.map((item) => ({
      viewedAt: item.viewedAt,
      property: toListingSummary(item.property),
    }));
  } catch {
    return [];
  }
}

/**
 * The listings the visitor is comparing.
 *
 * The comparison is kept on the account, so an anonymous visitor has none,
 * and the backend refuses to answer for one. That refusal is not an error
 * worth failing a page over: the listings themselves are what the visitor
 * came for, and the tray stays out of the way until there is something in
 * it. So an empty comparison is returned rather than an exception thrown,
 * which is what used to take the whole listings page down.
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
  if (mayUseSampleData()) return { id: null, properties: [], rows: [] };

  const token = await getSessionToken();
  if (!token) return { id: null, properties: [], rows: [] };

  try {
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
  } catch {
    // The comparison is a convenience. A session the backend will not accept
    // means the visitor has no comparison to show, not that the page is
    // broken.
    return { id: null, properties: [], rows: [] };
  }
}

/** Public-safe listing history. */
export async function getListingHistory(propertyId: string): Promise<
  Array<{
    eventType: string;
    fromStatus?: string;
    toStatus?: string;
    note?: string;
    createdAt: number;
  }>
> {
  if (!isConvexConfigured()) return [];

  return convexQuery<
    Array<{
      eventType: string;
      fromStatus?: string;
      toStatus?: string;
      note?: string;
      createdAt: number;
    }>
  >('properties:getListingHistory' as Parameters<typeof convexQuery>[0], { propertyId });
}

/** Public listing freshness and last availability confirmation. */
export async function getListingFreshness(propertyId: string): Promise<{
  status: string;
  confirmedAt?: number;
  nextConfirmationDueAt?: number;
  fresh: boolean;
} | null> {
  if (!isConvexConfigured()) return null;

  return convexQuery<{
    status: string;
    confirmedAt?: number;
    nextConfirmationDueAt?: number;
    fresh: boolean;
  } | null>('properties:getListingFreshness' as Parameters<typeof convexQuery>[0], {
    propertyId,
  });
}

/** Record aggregate search activity for platform discovery analytics. */
export async function recordSearchEvent(
  filters: Record<string, unknown>,
  resultCount: number,
): Promise<void> {
  if (!isConvexConfigured()) return;
  const token = await getSessionToken();
  try {
    await convexMutation(
      'activity:recordSearchEvent' as Parameters<typeof convexMutation>[0],
      { filters, resultCount },
      token,
    );
  } catch (error) {
    console.warn('Could not record search activity.', error);
  }
}

/**
 * The searches the visitor asked the platform to remember.
 *
 * The saved searches belong to an account, so the same rule applies as for
 * the saved listings: no session means no saved searches, and the backend is
 * not asked a question it will refuse.
 */
export async function getSavedSearches(): Promise<SavedSearchRecord[]> {
  if (mayUseSampleData()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  try {
    return await convexQuery<SavedSearchRecord[]>('activity:listSavedSearches', {}, token);
  } catch {
    return [];
  }
}

/**
 * The agency the signed-in user belongs to.
 *
 * This is what an agent's workspace is built around: every listing they
 * create belongs to this agency, and the backend checks the membership before
 * it writes anything.
 *
 * The implementation lives in `agency-repository`, which the agency
 * management screens read. It is re-exported here so that there is one
 * answer to "which agency am I in" rather than two that can drift apart.
 */
export { getCurrentAgency, type CurrentAgency } from './agency-repository';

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
  if (mayUseSampleData()) {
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
  if (mayUseSampleData()) return null;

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
  if (mayUseSampleData()) return [];

  return convexQuery<PassPackage[]>('viewingPackages:listCatalogue', {});
}

/**
 * The packages an agency sells, including the ones it has taken off sale.
 *
 * This is the administrator's list, so it needs the session.
 */
export async function getAgencyPassPackages(agencyId: string): Promise<PassPackage[]> {
  if (mayUseSampleData()) return [];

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
 * The payments the platform took for an agency.
 *
 * These are the gateway's own records, so they are what the provider
 * confirmed — there is no separate "pending for confirmation" list any more,
 * because there is no longer a step in which somebody confirms that money
 * arrived.
 */
export async function getAgencyPassPayments(agencyId: string): Promise<GatewayPayment[]> {
  if (mayUseSampleData()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  const payments = await convexQuery<GatewayPayment[]>(
    'payments:listPaymentHistory',
    { agencyId, limit: 100 },
    token,
  );

  // Only the passes this agency sold are the agency's business. The rest of
  // the agency's money — its rent, its subscription — has its own screens.
  return payments.filter((payment) => payment.purpose === 'viewing-pass');
}

/** The agencies an administrator may include in a package. */ export async function getPassAgencyOptions(): Promise<
  PassAgencyOption[]
> {
  if (mayUseSampleData()) return [];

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
  if (mayUseSampleData()) return [];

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
  if (mayUseSampleData()) return [];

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
  if (mayUseSampleData()) return null;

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
  if (mayUseSampleData()) return [];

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
  if (mayUseSampleData()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  return await convexQuery<GatewayPayment[]>('paymentReconciliation:listAllPayments', {}, token);
}

/**
 * The refunds that were recorded but are still waiting for a person.
 */
export async function getPendingRefunds(): Promise<GatewayPendingRefund[]> {
  if (mayUseSampleData()) return [];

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
  if (mayUseSampleData()) return [];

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
  if (mayUseSampleData()) return null;

  const token = await getSessionToken();
  if (!token) return null;

  return convexQuery<ViewingDetail>('viewings:getViewingDetail', { bookingId }, token);
}

/**
 * The listings the customer's passes reach.
 *
 * These are the listings a viewing may be booked against, so the list comes
 * from the customer's own passes rather than from the whole catalogue.
 */
export async function getBookableProperties(): Promise<ViewingProperty[]> {
  if (mayUseSampleData()) return [];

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
  if (mayUseSampleData()) return null;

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
  if (mayUseSampleData()) return null;

  const token = await getSessionToken();

  return convexQuery<MapLocation>('maps:getMapLocation', { propertyId, bookingId }, token);
}

/**
 * An agent's day.
 */
export async function getAgentSchedule(date: string): Promise<AgentSchedule | null> {
  if (mayUseSampleData()) return null;

  const token = await getSessionToken();
  if (!token) return null;

  return convexQuery<AgentSchedule>('viewings:agentSchedule', { date }, token);
}
