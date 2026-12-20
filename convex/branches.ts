import { ConvexError, v } from 'convex/values';

import { now, requireAgencyAccess, requireAgencyWriteAccess, requireUser } from './lib/auth';
import { writeAudit } from './lib/audit';
import { assertWithinLimit, requireCapability } from './lib/subscriptions';
import { mutation, query } from './lib/types';

/**
 * An agency's branches.
 *
 * An agency starts with one branch — its head office. An Enterprise agency may
 * run more, and the branch is where its people sit and which listings belong
 * to, so it is a record rather than a setting.
 *
 * The number of branches is an allowance the plan sets, and having more than
 * one at all is a capability the plan unlocks. An agency without the
 * capability keeps the branch it has; it cannot open a second.
 */

/** The shape of a branch, as the interface reads it. */
function presentBranch(branch: {
  _id: string;
  agencyId: string;
  name: string;
  code?: string;
  address?: string;
  district?: string;
  phone?: string;
  email?: string;
  isHeadOffice: boolean;
  isActive: boolean;
  createdAt: number;
  updatedAt: number;
}) {
  return {
    id: branch._id as string,
    agencyId: branch.agencyId as string,
    name: branch.name,
    code: branch.code,
    address: branch.address,
    district: branch.district,
    phone: branch.phone,
    email: branch.email,
    isHeadOffice: branch.isHeadOffice,
    isActive: branch.isActive,
    createdAt: branch.createdAt,
    updatedAt: branch.updatedAt,
  };
}

/**
 * The agency's branches.
 */
export const listBranches = query({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'report:read');

    const branches = await ctx.db
      .query('agencyBranches')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    return branches
      .sort(
        (a, b) => Number(b.isHeadOffice) - Number(a.isHeadOffice) || a.name.localeCompare(b.name),
      )
      .map(presentBranch);
  },
});

/**
 * Open a branch.
 */
export const createBranch = mutation({
  args: {
    agencyId: v.id('agencies'),
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyWriteAccess(ctx, user, args.agencyId, 'agency:update');

    // Running more than one office is a capability the plan unlocks, and the
    // number of offices is an allowance it sets.
    await requireCapability(ctx, args.agencyId, 'multiple-branches', 'Multiple branches');
    await assertWithinLimit(ctx, args.agencyId, 'maxBranches', 'branches');

    const input = args.input as {
      name: string;
      code?: string;
      address?: string;
      district?: string;
      phone?: string;
      email?: string;
    };

    const name = input.name?.trim();
    if (!name) {
      throw new ConvexError({
        code: 'invalid',
        message: 'Give the branch a name.',
      });
    }

    const timestamp = now();

    const branchId = await ctx.db.insert('agencyBranches', {
      agencyId: args.agencyId,
      name,
      code: input.code?.trim() || undefined,
      address: input.address?.trim() || undefined,
      district: input.district as never,
      phone: input.phone?.trim() || undefined,
      email: input.email?.trim() || undefined,
      isHeadOffice: false,
      isActive: true,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'branch.create',
      entityType: 'branch',
      entityId: branchId,
      metadata: { name },
    });

    return branchId;
  },
});

/**
 * Change a branch.
 */
export const updateBranch = mutation({
  args: {
    branchId: v.id('agencyBranches'),
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const branch = await ctx.db.get(args.branchId);
    if (!branch) {
      throw new ConvexError({ code: 'not-found', message: 'That branch does not exist.' });
    }

    await requireAgencyWriteAccess(ctx, user, branch.agencyId, 'agency:update');

    const input = args.input as {
      name?: string;
      code?: string;
      address?: string;
      district?: string;
      phone?: string;
      email?: string;
    };

    const patch: Record<string, unknown> = { updatedAt: now() };

    if (input.name !== undefined) patch.name = input.name.trim();
    if (input.code !== undefined) patch.code = input.code.trim() || undefined;
    if (input.address !== undefined) patch.address = input.address.trim() || undefined;
    if (input.district !== undefined) patch.district = input.district;
    if (input.phone !== undefined) patch.phone = input.phone.trim() || undefined;
    if (input.email !== undefined) patch.email = input.email.trim() || undefined;

    await ctx.db.patch(branch._id, patch);

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: branch.agencyId,
      action: 'branch.update',
      entityType: 'branch',
      entityId: branch._id,
    });

    return branch._id;
  },
});

/**
 * Close a branch.
 *
 * A branch is closed rather than deleted: the records that name it — the
 * listings, the people who work there — must keep making sense.
 */
export const closeBranch = mutation({
  args: {
    branchId: v.id('agencyBranches'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const branch = await ctx.db.get(args.branchId);
    if (!branch) {
      throw new ConvexError({ code: 'not-found', message: 'That branch does not exist.' });
    }

    await requireAgencyWriteAccess(ctx, user, branch.agencyId, 'agency:update');

    if (branch.isHeadOffice) {
      throw new ConvexError({
        code: 'invalid',
        message: 'The head office cannot be closed.',
      });
    }

    await ctx.db.patch(branch._id, { isActive: false, updatedAt: now() });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: branch.agencyId,
      action: 'branch.close',
      entityType: 'branch',
      entityId: branch._id,
    });

    return branch._id;
  },
});

/**
 * Make a branch the agency's head office.
 */
export const setHeadOffice = mutation({
  args: {
    branchId: v.id('agencyBranches'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const branch = await ctx.db.get(args.branchId);
    if (!branch) {
      throw new ConvexError({ code: 'not-found', message: 'That branch does not exist.' });
    }

    await requireAgencyWriteAccess(ctx, user, branch.agencyId, 'agency:update');

    const branches = await ctx.db
      .query('agencyBranches')
      .withIndex('by_agency', (q) => q.eq('agencyId', branch.agencyId))
      .collect();

    const timestamp = now();

    for (const other of branches) {
      if (other.isHeadOffice !== (other._id === branch._id)) {
        await ctx.db.patch(other._id, {
          isHeadOffice: other._id === branch._id,
          updatedAt: timestamp,
        });
      }
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: branch.agencyId,
      action: 'branch.set-head-office',
      entityType: 'branch',
      entityId: branch._id,
    });

    return branch._id;
  },
});
