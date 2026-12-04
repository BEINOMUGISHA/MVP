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
    const profiles = await ctx.db.query('agentProfiles').collect();
    const needle = args.search?.trim().toLowerCase();

    const agents: AgentSummary[] = [];

    for (const profile of profiles) {
      if (!profile.isActive) continue;
      if (args.agencyId && profile.agencyId !== args.agencyId) continue;

      const agency = await ctx.db.get(profile.agencyId);
      if (!agency || !agency.isActive) continue;

      const user = await ctx.db.get(profile.userId);
      if (!user || user.isSuspended) continue;

      if (needle) {
        const haystack = [user.fullName, profile.title, agency.name]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(needle)) continue;
      }

      agents.push(toAgentSummary(user, profile, agency));
    }

    return agents
      .sort((a, b) => Number(b.isVerified) - Number(a.isVerified) || a.name.localeCompare(b.name))
      .slice(0, args.limit ?? 60);
  },
});

/**
 * A single agent, addressed by the id in their URL or by their public slug.
 */
export const getAgent = query({
  args: { id: v.string() },
  handler: async (ctx, args) => {
    let profile = await ctx.db
      .query('agentProfiles')
      .withIndex('by_slug', (q) => q.eq('slug', args.id))
      .first();

    if (!profile) {
      // Fall back to a direct lookup — the URL may carry a document id.
      profile = (await ctx.db.get(args.id as never)) as typeof profile;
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
      listingCount: properties.filter((property) => property.status === 'published').length,
    };
  },
});
