import type { MetadataRoute } from 'next';

import { getAgencies, getAgents, getListings } from '@/lib/data/repository';

/**
 * The sitemap.
 *
 * Every public page is listed, along with each live listing, agency and
 * agent. The date on each entry is the listing's publish date, which tells
 * a crawler how fresh the page is.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, changeFrequency: 'daily', priority: 1 },
    { url: `${baseUrl}/listings`, changeFrequency: 'daily', priority: 0.9 },
    { url: `${baseUrl}/map`, changeFrequency: 'daily', priority: 0.8 },
    { url: `${baseUrl}/agencies`, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/viewing-pass`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${baseUrl}/about`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${baseUrl}/contact`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${baseUrl}/support`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${baseUrl}/login`, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${baseUrl}/register`, changeFrequency: 'yearly', priority: 0.4 },
  ];

  try {
    const [listings, agencies, agents] = await Promise.all([
      getListings({ limit: 60 }),
      getAgencies({ limit: 60 }),
      getAgents({ limit: 60 }),
    ]);

    return [
      ...staticRoutes,
      ...listings.items.map((listing) => ({
        url: `${baseUrl}/listings/${listing.slug}`,
        lastModified: new Date(listing.publishedAt ?? listing.createdAt),
        changeFrequency: 'weekly' as const,
        priority: listing.isFeatured ? 0.8 : 0.7,
      })),
      ...agencies.map((agency) => ({
        url: `${baseUrl}/agencies/${agency.slug}`,
        lastModified: new Date(agency.updatedAt),
        changeFrequency: 'weekly' as const,
        priority: 0.6,
      })),
      ...agents
        .filter((agent) => agent.slug)
        .map((agent) => ({
          url: `${baseUrl}/agents/${agent.slug}`,
          lastModified: new Date(agent.createdAt),
          changeFrequency: 'monthly' as const,
          priority: 0.5,
        })),
    ];
  } catch {
    // A sitemap that only lists the static routes is still useful.
    return staticRoutes;
  }
}
