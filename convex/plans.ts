import { ConvexError, v } from 'convex/values';

import { createPlanSchema, updatePlanSchema } from '@webinfo-net/validation';

import { writeAudit } from './lib/audit';
import { now, requirePlatformPermission, requireUser } from './lib/auth';
import { installDefaultPlans } from './lib/planDefaults';
import { mutation, query, type Doc } from './lib/types';

import { requirePlanByCode } from './lib/subscriptions';

/**
 * The plan catalogue.
 *
 * A plan is what the platform sells: what it costs, what it allows and what
 * it unlocks. Every one of those is administrator-configured and stored on
 * the plan, so the platform's ladder can change without a deployment — a new
 * tier can be added, a price can be moved, an allowance can be raised, and
 * none of it is a code change.
 *
 * The plan's *rank* is what makes "upgrade" mean something. It is separate
 * from the price on purpose: an administrator may price a plan however they
 * like, but the rank decides which plan is bigger.
 */
type PlanDoc = Doc<'plans'>;

/* -------------------------------------------------------------------------- */
/* Presentation                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * The public shape of a plan.
 *
 * Both the pricing page and the administrator's editor read the same shape,
 * so what a customer sees and what an administrator edits cannot drift apart.
 */
function presentPlan(plan: PlanDoc) {
  return {
    id: plan._id as string,
    code: plan.code,
    name: plan.name,
    description: plan.description,
    features: plan.features,
    rank: plan.rank,
    isActive: plan.isActive,
    isPublic: plan.isPublic,
    monthlyPrice: plan.monthlyPrice,
    annualPrice: plan.annualPrice,
    currency: plan.currency,
    trialDays: plan.trialDays,
    gracePeriodDays: plan.gracePeriodDays,
    limits: plan.limits,
    capabilities: plan.capabilities,
    createdAt: plan.createdAt,
    updatedAt: plan.updatedAt,
  };
}

/* -------------------------------------------------------------------------- */
/* The catalogue                                                               */
/* -------------------------------------------------------------------------- */

/**
 * The plans on sale.
 *
 * This is the public list — the one the pricing page shows. It carries only
 * the plans that may be bought and may be advertised, so a plan an
 * administrator is still drafting never reaches the public page.
 */
export const listPlans = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const plans = await ctx.db.query('plans').withIndex('by_rank').collect();

    const publicPlans = plans.filter((plan) => plan.isActive && plan.isPublic);

    // A signed-in administrator sees every plan, including the ones that are
    // not on sale, so that the catalogue editor and the public page read from
    // the same source.
    if (args.token) {
      const user = await requireUser(ctx, args.token);
      if (user.role === 'platform-super-admin' || user.role === 'platform-admin') {
        return plans.map(presentPlan);
      }
    }

    return publicPlans.map(presentPlan);
  },
});

/**
 * Every plan, in the ladder order.
 *
 * Platform staff only. This is what the administrator's plan editor reads.
 */
export const listAllPlans = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requirePlatformPermission(user, 'platform:configure');

    const plans = await ctx.db.query('plans').withIndex('by_rank').collect();

    return plans.map(presentPlan);
  },
});

/**
 * One plan, by its code.
 */
export const getPlan = query({
  args: {
    code: v.string(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const plan = await requirePlanByCode(ctx, args.code);

    if (plan.isActive && plan.isPublic) return presentPlan(plan);

    const user = await requireUser(ctx, args.token);
    await requirePlatformPermission(user, 'platform:configure');

    return presentPlan(plan);
  },
});

/* -------------------------------------------------------------------------- */
/* The administrator's editor                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Create a plan.
 *
 * Platform staff only. The code must be unique, because it is what an agency
 * names when it subscribes and what the pricing page links to.
 */
export const createPlan = mutation({
  args: {
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requirePlatformPermission(user, 'platform:configure');

    const input = createPlanSchema.parse(args.input);

    const existing = await ctx.db
      .query('plans')
      .withIndex('by_code', (q) => q.eq('code', input.code))
      .first();

    if (existing) {
      throw new ConvexError({
        code: 'conflict',
        message: 'A plan with that code already exists.',
      });
    }

    const timestamp = now();

    const planId = await ctx.db.insert('plans', {
      code: input.code,
      name: input.name,
      description: input.description,
      features: input.features,
      rank: input.rank,
      isActive: input.isActive,
      isPublic: input.isPublic,
      monthlyPrice: input.monthlyPrice,
      annualPrice: input.annualPrice,
      currency: input.currency,
      trialDays: input.trialDays,
      gracePeriodDays: input.gracePeriodDays,
      limits: input.limits,
      capabilities: input.capabilities,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      action: 'plan.create',
      entityType: 'plan',
      entityId: planId,
      metadata: { code: input.code, rank: input.rank },
    });

    return planId;
  },
});

/**
 * Change a plan.
 *
 * The change applies to new subscriptions only. The agencies already on the
 * plan keep the allowances they were sold, because a plan's terms are a
 * promise and rewriting them after the fact would be a lie.
 */
export const updatePlan = mutation({
  args: {
    planId: v.id('plans'),
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requirePlatformPermission(user, 'platform:configure');

    const input = updatePlanSchema.parse(args.input);

    const plan = await ctx.db.get(args.planId);
    if (!plan) {
      throw new ConvexError({ code: 'not-found', message: 'That plan no longer exists.' });
    }

    // Changing the code would break every link and every agency that names it,
    // so the code is fixed once a plan exists.
    if (input.code !== undefined && input.code !== plan.code) {
      throw new ConvexError({
        code: 'invalid',
        message: 'A plan’s code cannot be changed once it has been used.',
      });
    }

    const patch: Record<string, unknown> = { updatedAt: now() };

    for (const field of [
      'name',
      'description',
      'features',
      'rank',
      'isActive',
      'isPublic',
      'monthlyPrice',
      'annualPrice',
      'currency',
      'trialDays',
      'gracePeriodDays',
      'limits',
      'capabilities',
    ] as const) {
      if (input[field] !== undefined) patch[field] = input[field];
    }

    await ctx.db.patch(plan._id, patch);

    await writeAudit(ctx, {
      actorUserId: user._id,
      action: 'plan.update',
      entityType: 'plan',
      entityId: plan._id,
      metadata: {
        code: plan.code,
        changed: Object.keys(patch).filter((key) => key !== 'updatedAt'),
      },
    });

    return plan._id;
  },
});

/**
 * Take a plan off sale.
 *
 * The plan stays in the database because the agencies on it still need to be
 * able to read what they bought. It simply stops being offered.
 */
export const archivePlan = mutation({
  args: {
    planId: v.id('plans'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requirePlatformPermission(user, 'platform:configure');

    const plan = await ctx.db.get(args.planId);
    if (!plan) {
      throw new ConvexError({ code: 'not-found', message: 'That plan no longer exists.' });
    }

    await ctx.db.patch(plan._id, { isActive: false, isPublic: false, updatedAt: now() });

    await writeAudit(ctx, {
      actorUserId: user._id,
      action: 'plan.archive',
      entityType: 'plan',
      entityId: plan._id,
      metadata: { code: plan.code },
    });

    return plan._id;
  },
});

/**
 * Put a plan back on sale.
 */
export const reinstatePlan = mutation({
  args: {
    planId: v.id('plans'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requirePlatformPermission(user, 'platform:configure');

    const plan = await ctx.db.get(args.planId);
    if (!plan) {
      throw new ConvexError({ code: 'not-found', message: 'That plan no longer exists.' });
    }

    await ctx.db.patch(plan._id, { isActive: true, updatedAt: now() });

    await writeAudit(ctx, {
      actorUserId: user._id,
      action: 'plan.reinstate',
      entityType: 'plan',
      entityId: plan._id,
      metadata: { code: plan.code },
    });

    return plan._id;
  },
});

/* -------------------------------------------------------------------------- */
/* The starting catalogue                                                       */
/* -------------------------------------------------------------------------- */

/**
 * Install the starting plan catalogue.
 *
 * It is idempotent: a plan whose code is already there is left exactly as it
 * is, so an administrator's changes are never overwritten by a second run.
 */
export const seedDefaultPlans = mutation({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requirePlatformPermission(user, 'platform:configure');

    const written = await installDefaultPlans(ctx);

    for (const code of written) {
      const plan = await ctx.db
        .query('plans')
        .withIndex('by_code', (q) => q.eq('code', code))
        .first();

      if (!plan) continue;

      await writeAudit(ctx, {
        actorUserId: user._id,
        action: 'plan.seed',
        entityType: 'plan',
        entityId: plan._id,
        metadata: { code },
      });
    }

    return { written };
  },
});
