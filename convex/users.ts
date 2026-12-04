import { v } from 'convex/values';

import { updateProfileSchema } from '@webinfo-net/validation';

import { now, requireUser } from './lib/auth';
import { mutation, query } from './lib/types';

/** The signed-in user's own profile. */
export const me = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const { passwordHash: _passwordHash, ...safeUser } = user;
    return safeUser;
  },
});

/** The agencies the signed-in user belongs to. */
export const myAgencies = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const profiles = await ctx.db
      .query('agentProfiles')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();

    const agencies = await Promise.all(profiles.map((profile) => ctx.db.get(profile.agencyId)));

    return agencies.filter((agency) => agency !== null);
  },
});

/** Update the signed-in user's profile. */
export const updateProfile = mutation({
  args: {
    token: v.optional(v.string()),
    input: v.any(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const input = updateProfileSchema.parse(args.input);

    const patch: Record<string, unknown> = { updatedAt: now() };
    if (input.fullName !== undefined) patch.fullName = input.fullName;
    if (input.phone !== undefined) patch.phone = input.phone;
    if (input.avatarUrl !== undefined) patch.avatarUrl = input.avatarUrl;

    await ctx.db.patch(user._id, patch);
    return args.input;
  },
});
