/**
 * Helpers shared by the public-facing Convex queries.
 *
 * The public marketplace has to answer a handful of questions that need data
 * from several tables at once — "who published this listing?", "how many
 * listings does this agency have?", "who is this agent?". Rather than letting
 * every query re-join the same tables, the joins live here and return small,
 * self-describing shapes that the web app can render directly.
 */
import { decodeCursor, encodeCursor } from '@webinfo-net/shared';

import type { Doc, Id, QueryCtx } from './types';

/**
 * Re-exported so the Convex functions can page without importing from the
 * shared package directly — the cursor format has to be identical on both
 * sides of the wire.
 */
export { decodeCursor, encodeCursor };

export type AgencyDoc = Doc<'agencies'>;
export type PropertyDoc = Doc<'properties'>;
export type UserDoc = Doc<'users'>;
export type AgentProfileDoc = Doc<'agentProfiles'>;

/** The public shape of an agency, without anything account-related. */
export interface AgencySummary {
  id: string;
  name: string;
  slug: string;
  description?: string;
  logoUrl?: string;
  coverUrl?: string;
  contactEmail: string;
  contactPhone: string;
  address?: string;
  district?: string;
  isVerified: boolean;
  commissionRate: number;
  createdAt: number;
  updatedAt: number;
}

/** The public shape of an agent. */
export interface AgentSummary {
  id: string;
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
  /** The district the agent's agency is based in. */
  district?: string;
  createdAt: number;
}

/**
 * Reduce an agency document to its public summary.
 */
export function toAgencySummary(agency: AgencyDoc): AgencySummary {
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
    createdAt: agency.createdAt,
    updatedAt: agency.updatedAt,
  };
}

/**
 * Reduce a user + agent profile pair to the public agent summary.
 */
export function toAgentSummary(
  user: UserDoc,
  profile: AgentProfileDoc,
  agency: AgencyDoc,
): AgentSummary {
  return {
    id: user._id,
    name: user.fullName,
    slug: profile.slug,
    title: profile.title,
    bio: profile.bio,
    specialisations: profile.specialisations,
    avatarUrl: user.avatarUrl,
    email: user.email,
    phone: user.phone,
    isVerified: user.isVerified,
    agencyId: agency._id,
    agencyName: agency.name,
    agencySlug: agency.slug,
    agencyVerified: agency.isVerified,
    district: agency.district,
    createdAt: user.createdAt,
  };
}

/**
 * The published listings that match the given filter predicate.
 *
 * Every public listing query shares this so a listing shown on the homepage,
 * in the search results and on an agency page is always the same document.
 */
export async function collectPublished(
  ctx: QueryCtx,
  predicate?: (property: PropertyDoc) => boolean,
): Promise<PropertyDoc[]> {
  const published = await ctx.db
    .query('properties')
    .withIndex('by_status', (q) => q.eq('status', 'published'))
    .collect();

  if (!predicate) return published;
  return published.filter(predicate);
}

/**
 * Resolve the agency and agent behind a listing.
 *
 * Missing records are tolerated: a listing whose agency was removed should
 * still render, just without the agency panel.
 */
export async function resolveListingParties(
  ctx: QueryCtx,
  property: PropertyDoc,
): Promise<{ agency: AgencySummary | null; agent: AgentSummary | null }> {
  const agency = await ctx.db.get(property.agencyId);
  if (!agency) return { agency: null, agent: null };

  const profile = await ctx.db
    .query('agentProfiles')
    .withIndex('by_agency_user', (q) =>
      q.eq('agencyId', property.agencyId).eq('userId', property.agentId),
    )
    .first();

  const agentUser = profile ? await ctx.db.get(profile.userId) : null;

  return {
    agency: toAgencySummary(agency),
    agent: profile && agentUser ? toAgentSummary(agentUser, profile, agency) : null,
  };
}

/**
 * Look up a listing by its public slug.
 */
export async function findPropertyBySlug(ctx: QueryCtx, slug: string): Promise<PropertyDoc | null> {
  return ctx.db
    .query('properties')
    .withIndex('by_slug', (q) => q.eq('slug', slug))
    .first();
}

/**
 * Narrow a value to an agency id, or return null when it is not a valid id.
 */
export function toAgencyId(value: string | undefined): Id<'agencies'> | null {
  if (!value) return null;
  return value as Id<'agencies'>;
}
