import { v } from 'convex/values';

import { toAgentSummary, type AgentSummary } from './lib/public';
import { query } from './lib/types';

/**
 * The agents a visitor can browse in the public directory.
 *
 * Only agents belonging to an active agency are shown, because an agent
 * without an agency cannot be contacted through the platform.
 */
export const listAgents = query({
  args: {
    limit: v.optional(v.number()),
    agencyId: v.optional(v.id('agencies')),
    search: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // The limit belongs to the caller, so it is clamped rather than trusted.
    const limit = Math.min(Math.max(Math.trunc(args.limit ?? 60), 1), 100);

    // An agency is asked for by id, and the index answers it without reading
    // the whole table.
    const profiles = args.agencyId
      ? await ctx.db
          .query('agentProfiles')
          .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId!))
          .collect()
      : await ctx.db.query('agentProfiles').collect();

    const active = profiles.filter((profile) => profile.isActive);

    // The agency and the account behind each profile are read together, in
    // two batches, rather than one pair at a time. Reading them one at a
    // time made the directory twice as slow as it needed to be.
    const agencyIds = [...new Set(active.map((profile) => profile.agencyId))];
    const userIds = [...new Set(active.map((profile) => profile.userId))];

    const [agencies, users] = await Promise.all([
      Promise.all(agencyIds.map((id) => ctx.db.get(id))),
      Promise.all(userIds.map((id) => ctx.db.get(id))),
    ]);

    const publishedProperties = await ctx.db
      .query('properties')
      .withIndex('by_status', (q) => q.eq('status', 'published'))
      .collect();
    const listingCounts = new Map<string, number>();
    for (const property of publishedProperties) {
      if (property.isArchived) continue;
      const agentId = property.agentId as string;
      listingCounts.set(agentId, (listingCounts.get(agentId) ?? 0) + 1);
    }

    const agencyById = new Map(agencyIds.map((id, index) => [id, agencies[index]] as const));
    const userById = new Map(userIds.map((id, index) => [id, users[index]] as const));

    const needle = args.search?.trim().toLowerCase();

    const agents: Array<AgentSummary & { listingCount: number }> = [];

    for (const profile of active) {
      const agency = agencyById.get(profile.agencyId);
      if (!agency || !agency.isActive) continue;

      const user = userById.get(profile.userId);
      if (!user || user.isSuspended) continue;

      if (needle) {
        const haystack = [user.fullName, profile.title, agency.name]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(needle)) continue;
      }

      agents.push({
        ...toAgentSummary(user, profile, agency),
        listingCount: listingCounts.get(user._id as string) ?? 0,
      });
    }

    return agents
      .sort((a, b) => Number(b.isVerified) - Number(a.isVerified) || a.name.localeCompare(b.name))
      .slice(0, limit);
  },
});

/**
 * A single agent, addressed by the user id in their URL or by their public slug.
 */
export const getAgent = query({
  args: { id: v.string() },
  handler: async (ctx, args) => {
    let profile = await ctx.db
      .query('agentProfiles')
      .withIndex('by_slug', (q) => q.eq('slug', args.id))
      .first();

    if (!profile) {
      // Public directory links use the user id when a profile has no slug.
      profile = await ctx.db
        .query('agentProfiles')
        .withIndex('by_user', (q) => q.eq('userId', args.id as never))
        .first();
    }

    if (!profile || !profile.isActive) return null;

    const user = await ctx.db.get(profile.userId);
    if (!user || user.isSuspended) return null;

    const agency = await ctx.db.get(profile.agencyId);
    if (!agency || !agency.isActive) return null;

    const properties = await ctx.db
      .query('properties')
      .withIndex('by_agent', (q) => q.eq('agentId', user._id))
      .collect();

    return {
      ...toAgentSummary(user, profile, agency),
      listingCount: properties.filter(
        (property) => property.status === 'published' && !property.isArchived,
      ).length,
    };
  },
});
