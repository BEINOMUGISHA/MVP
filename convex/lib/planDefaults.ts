import { now } from './session.js';
import type { Ctx, Doc, MutationCtx } from './types.js';

/**
 * The starting plan catalogue.
 *
 * These are *starting values*, not rules: an administrator may change every
 * one of them from the plan editor, and the enforcement code never refers to
 * a plan by name — it reads the allowances off the plan the agency bought.
 *
 * The numbers below are a sensible first rung for the Ugandan market, chosen
 * so that a small agency can afford to start and a large one has to move up.
 */

/** The shape of a plan in this file. */
export interface DefaultPlan {
  code: string;
  name: string;
  description: string;
  features: string[];
  rank: number;
  monthlyPrice: number;
  annualPrice: number;
  trialDays: number;
  gracePeriodDays: number;
  limits: {
    maxProperties: number | null;
    maxActiveListings: number | null;
    maxTeamMembers: number | null;
    maxBranches: number | null;
    maxLandlords: number | null;
    maxViewingsPerMonth: number | null;
    maxReportExportsPerMonth: number | null;
  };
  capabilities: string[];
}

export const DEFAULT_PLANS: readonly DefaultPlan[] = [
  {
    code: 'starter',
    name: 'Starter',
    description: 'Everything a small agency needs to take on its first landlords and listings.',
    features: [
      'Basic property management',
      'Up to 25 properties',
      'Up to 3 team members',
      'Standard listings',
      'Basic reports',
    ],
    rank: 10,
    monthlyPrice: 150_000,
    annualPrice: 1_500_000,
    trialDays: 30,
    gracePeriodDays: 7,
    limits: {
      maxProperties: 25,
      maxActiveListings: 10,
      maxTeamMembers: 3,
      maxBranches: 1,
      maxLandlords: 50,
      maxViewingsPerMonth: 20,
      maxReportExportsPerMonth: 5,
    },
    capabilities: [],
  },
  {
    code: 'professional',
    name: 'Professional',
    description: 'A growing agency that runs viewings, landlords and its own reports.',
    features: [
      'Up to 100 properties',
      'Up to 10 team members',
      'Viewing management',
      'Landlord management',
      'Advanced reports',
      'Your own branding',
    ],
    rank: 20,
    monthlyPrice: 450_000,
    annualPrice: 4_500_000,
    trialDays: 30,
    gracePeriodDays: 14,
    limits: {
      maxProperties: 100,
      maxActiveListings: 50,
      maxTeamMembers: 10,
      maxBranches: 1,
      maxLandlords: 300,
      maxViewingsPerMonth: 100,
      maxReportExportsPerMonth: 50,
    },
    capabilities: ['advanced-reports', 'viewing-management', 'landlord-management', 'branding'],
  },
  {
    code: 'enterprise',
    name: 'Enterprise',
    description: 'An established agency with several branches, custom limits and someone to call.',
    features: [
      'Custom limits',
      'Multiple branches',
      'Advanced permissions',
      'Advanced analytics',
      'Priority support',
      'Advanced integrations',
    ],
    rank: 30,
    monthlyPrice: 1_200_000,
    annualPrice: 12_000_000,
    trialDays: 30,
    gracePeriodDays: 30,
    limits: {
      maxProperties: null,
      maxActiveListings: null,
      maxTeamMembers: null,
      maxBranches: null,
      maxLandlords: null,
      maxViewingsPerMonth: null,
      maxReportExportsPerMonth: null,
    },
    capabilities: [
      'advanced-reports',
      'viewing-management',
      'landlord-management',
      'branding',
      'multiple-branches',
      'advanced-permissions',
      'advanced-analytics',
      'priority-support',
      'advanced-integrations',
      'custom-limits',
    ],
  },
];

/**
 * Install the starting plan catalogue.
 *
 * It is idempotent: a plan whose code is already there is left exactly as it
 * is, so an administrator's changes are never overwritten by a second run.
 */
export async function installDefaultPlans(ctx: MutationCtx): Promise<string[]> {
  const timestamp = now();
  const written: string[] = [];

  for (const plan of DEFAULT_PLANS) {
    const existing = await ctx.db
      .query('plans')
      .withIndex('by_code', (q) => q.eq('code', plan.code))
      .first();

    if (existing) {
      // Move only untouched first-run Starter/Professional defaults from the
      // former 14-day trial to the new 30-day default. Plans administrators
      // have edited are preserved, even if they currently choose 14 days.
      if (
        plan.trialDays === 30 &&
        existing.trialDays === 14 &&
        existing.updatedAt === existing.createdAt
      ) {
        await ctx.db.patch(existing._id, { trialDays: 30, updatedAt: timestamp });
        written.push(`${plan.code}:trial-days`);
      }
      continue;
    }

    await ctx.db.insert('plans', {
      code: plan.code,
      name: plan.name,
      description: plan.description,
      features: plan.features,
      rank: plan.rank,
      isActive: true,
      isPublic: true,
      monthlyPrice: plan.monthlyPrice,
      annualPrice: plan.annualPrice,
      currency: 'UGX',
      trialDays: plan.trialDays,
      gracePeriodDays: plan.gracePeriodDays,
      limits: plan.limits,
      capabilities: plan.capabilities,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    written.push(plan.code);
  }

  return written;
}

/**
 * The plan an agency starts on: the lowest-ranked plan that may be sold.
 */
export async function lowestActivePlan(ctx: Ctx): Promise<Doc<'plans'> | null> {
  const plans = await ctx.db.query('plans').withIndex('by_rank').collect();

  const sellable = plans.filter((plan) => plan.isActive);
  if (sellable.length === 0) return null;

  return sellable[0] ?? null;
}
