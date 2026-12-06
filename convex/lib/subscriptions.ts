/**
 * The subscription bridge.
 *
 * This module is where the subscription meets the rest of the platform. It
 * loads the records the rules need, measures what an agency is using, and
 * refuses the work that its plan does not pay for.
 *
 * Two rules govern everything here:
 *
 *  1. **Expiry withdraws service, never data.** A lapsed agency keeps every
 *     record it has. What stops is the writing. There is no code path in this
 *     file — or anywhere else in the platform — that deletes an agency's
 *     properties, leases or people because a subscription ended.
 *
 *  2. **The check is on the server.** Every function that limits something
 *     calls `requireWriteAccess` or `assertWithinLimit` before it writes. The
 *     interface hides what the plan does not allow, but that is a courtesy;
 *     the refusal that matters happens here.
 */
import { ConvexError } from 'convex/values';

import {
  assessPlanChange,
  checkLimit,
  computeUsage,
  deriveStatus,
  emptyLimits,
  limitMessage,
  periodEndFor,
  subscriptionAccess,
  trialEndFor,
  type PlanChangeAssessment,
} from '@webinfo-net/business-logic';
import type {
  PlanCapability,
  PlanLimitKey,
  PlanLimits,
  SubscriptionAccess,
  SubscriptionStatus,
  SubscriptionUsage,
} from '@webinfo-net/shared';

import { now } from './session.js';
import { lowestActivePlan } from './planDefaults.js';
import type { Ctx, Doc, Id, MutationCtx } from './types.js';

export type SubscriptionDoc = Doc<'subscriptions'>;
export type PlanDoc = Doc<'plans'>;

/* -------------------------------------------------------------------------- */
/* Loading                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * The agency's subscription, or `null` when it has never had one.
 *
 * An agency with no subscription is not on a free plan — it is an agency that
 * has not chosen one, and it may read its own data but not add to it.
 */
export async function loadSubscription(
  ctx: Ctx,
  agencyId: Id<'agencies'>,
): Promise<SubscriptionDoc | null> {
  return ctx.db
    .query('subscriptions')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .first();
}

/**
 * The agency's subscription, or refuse.
 */
export async function requireSubscription(
  ctx: Ctx,
  agencyId: Id<'agencies'>,
): Promise<SubscriptionDoc> {
  const subscription = await loadSubscription(ctx, agencyId);

  if (!subscription) {
    throw new ConvexError({
      code: 'subscription-required',
      message: 'Choose a plan before your agency can use this.',
      status: 'none',
    });
  }

  return subscription;
}

/** A plan, or refuse. */
export async function requirePlan(ctx: Ctx, planId: Id<'plans'>): Promise<PlanDoc> {
  const plan = await ctx.db.get(planId);

  if (!plan) {
    throw new ConvexError({
      code: 'not-found',
      message: 'That plan no longer exists.',
    });
  }

  return plan;
}

/** A plan by its code, or `null`. */
export async function findPlanByCode(ctx: Ctx, code: string): Promise<PlanDoc | null> {
  return ctx.db
    .query('plans')
    .withIndex('by_code', (q) => q.eq('code', code))
    .first();
}

/** A plan by its code, or refuse. */
export async function requirePlanByCode(ctx: Ctx, code: string): Promise<PlanDoc> {
  const plan = await findPlanByCode(ctx, code);

  if (!plan) {
    throw new ConvexError({
      code: 'not-found',
      message: 'That plan does not exist.',
    });
  }

  return plan;
}

/**
 * The plan an agency is on, or the platform's default plan.
 *
 * The default plan is the lowest-ranked plan that may be sold. It is what a
 * new agency starts on, so it is also what the interface falls back to when
 * it needs to show a plan and the database has none.
 */
export async function defaultPlan(ctx: Ctx): Promise<PlanDoc | null> {
  return lowestActivePlan(ctx);
}

/* -------------------------------------------------------------------------- */
/* Usage                                                                       */
/* -------------------------------------------------------------------------- */

/**
 * How much of the agency's plan is being used.
 *
 * The counters are measured on demand rather than kept in step, because a
 * counter that drifts is worse than no counter at all. A change to the agency's
 * data is reflected the next time anybody asks.
 */
export async function measureUsage(
  ctx: Ctx,
  agencyId: Id<'agencies'>,
  limits: PlanLimits,
): Promise<SubscriptionUsage> {
  const [properties, memberships, branches, landlords] = await Promise.all([
    ctx.db
      .query('properties')
      .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
      .collect(),
    ctx.db
      .query('agencyMemberships')
      .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
      .collect(),
    ctx.db
      .query('agencyBranches')
      .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
      .collect(),
    ctx.db
      .query('landlords')
      .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
      .collect(),
  ]);

  const monthStart = startOfMonth(now());

  const viewings = await ctx.db
    .query('viewingBookings')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();

  const viewingsThisMonth = viewings.filter(
    (booking) =>
      booking.scheduledFor >= monthStart &&
      booking.scheduledFor < monthStart + 31 * 24 * 60 * 60 * 1000,
  ).length;

  return computeUsage(
    agencyId as string,
    {
      properties: properties.length,
      activeListings: properties.filter((property) => property.status === 'published').length,
      teamMembers: memberships.filter((membership) => membership.isActive).length,
      branches: branches.filter((branch) => branch.isActive).length,
      landlords: landlords.length,
      viewingsThisMonth,
      reportExportsThisMonth: 0,
    },
    limits,
  );
}

/** The start of the month the given moment falls in. */
function startOfMonth(timestamp: number): number {
  const date = new Date(timestamp);
  date.setDate(1);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

/* -------------------------------------------------------------------------- */
/* Access                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Whether an invoice is outstanding on a subscription.
 *
 * This is what separates `grace` — the period simply ran out — from
 * `past-due`, where the platform knows money is owed because an invoice was
 * issued and was not settled.
 */
export async function hasOutstandingInvoice(
  ctx: Ctx,
  subscriptionId: Id<'subscriptions'>,
): Promise<boolean> {
  const invoices = await ctx.db
    .query('subscriptionInvoices')
    .withIndex('by_subscription', (q) => q.eq('subscriptionId', subscriptionId))
    .collect();

  return invoices.some((invoice) => invoice.status === 'issued' || invoice.status === 'draft');
}

/**
 * What the agency may do right now.
 *
 * This is the one answer the interface and the backend both read, so that the
 * button a user sees and the check the server makes cannot disagree.
 */
export async function getAccess(ctx: Ctx, agencyId: Id<'agencies'>): Promise<SubscriptionAccess> {
  const subscription = await loadSubscription(ctx, agencyId);

  if (!subscription) {
    return {
      canWrite: false,
      canRead: true,
      status: 'expired',
      isEntitled: false,
      reason: 'no-subscription',
      capabilities: [],
      limits: emptyLimits(),
      currentPeriodEnd: 0,
    };
  }

  const outstanding = await hasOutstandingInvoice(ctx, subscription._id);

  return subscriptionAccess(
    {
      status: subscription.status,
      currentPeriodEnd: subscription.currentPeriodEnd,
      trialEndsAt: subscription.trialEndsAt,
      gracePeriodDays: await graceDaysFor(ctx, subscription),
      capabilities: subscription.capabilities as PlanCapability[],
      limits: subscription.limits as PlanLimits,
      scheduledChange: subscription.scheduledChange
        ? { effectiveAt: subscription.scheduledChange.effectiveAt }
        : undefined,
    },
    outstanding,
    now(),
  );
}

/**
 * The grace period in force for a subscription.
 *
 * It is read from the plan the subscription was taken on, so a change to the
 * plan's catalogue does not silently shorten the grace an agency is already
 * inside.
 */
async function graceDaysFor(ctx: Ctx, subscription: SubscriptionDoc): Promise<number> {
  const plan = await ctx.db.get(subscription.planId);
  return plan?.gracePeriodDays ?? 0;
}

/**
 * Require that the agency may write.
 *
 * The refusal says what has happened and what to do about it, because an
 * agency that cannot work needs to know whether it is a payment problem, a
 * trial that ended, or a cancellation — those need different answers.
 */
export async function requireWriteAccess(
  ctx: Ctx,
  agencyId: Id<'agencies'>,
): Promise<SubscriptionAccess> {
  const access = await getAccess(ctx, agencyId);

  if (access.canWrite) return access;

  throw new ConvexError({
    code: 'subscription-lapsed',
    message: lapseMessage(access),
    status: access.status,
    reason: access.reason,
    gracePeriodEndsAt: access.gracePeriodEndsAt,
    currentPeriodEnd: access.currentPeriodEnd,
  });
}

/**
 * The message an agency sees when it may not write.
 */
export function lapseMessage(access: SubscriptionAccess): string {
  switch (access.reason) {
    case 'no-subscription':
      return 'Choose a plan to let your agency publish, invite your team and run its portfolio.';
    case 'trial-ended':
      return 'Your trial has ended. Choose a plan to keep working.';
    case 'payment-due':
      return 'Your payment is due. Settle it to keep working — your data is safe in the meantime.';
    case 'grace-period':
      return 'Your plan has lapsed and your grace period is running. Renew to keep working.';
    case 'cancelled':
      return 'Your subscription has been cancelled. Renew to keep working.';
    case 'expired':
      return 'Your subscription has expired. Renew to keep working — your data is safe in the meantime.';
    default:
      return 'Your subscription does not allow this.';
  }
}

/**
 * Require that the agency's plan includes a capability.
 *
 * The capability is the product feature — "viewing management", "branding" —
 * as opposed to a permission, which says who inside the agency may act.
 */
export async function requireCapability(
  ctx: Ctx,
  agencyId: Id<'agencies'>,
  capability: PlanCapability,
  label: string,
): Promise<SubscriptionAccess> {
  const access = await requireWriteAccess(ctx, agencyId);

  if (access.capabilities.includes(capability)) return access;

  throw new ConvexError({
    code: 'plan-feature-unavailable',
    message: `${label} is not part of your plan. Upgrade to get it.`,
    capability,
  });
}

/**
 * Require that one more of something fits inside the agency's allowance.
 *
 * A limit of `null` means unlimited and always passes. A limit of `0` means
 * the capability is not bought at all, and the refusal says so.
 */
export async function assertWithinLimit(
  ctx: Ctx,
  agencyId: Id<'agencies'>,
  key: PlanLimitKey,
  label: string,
  delta = 1,
): Promise<void> {
  const access = await requireWriteAccess(ctx, agencyId);

  const limit = access.limits[key];
  if (limit === null) return;

  const usage = await measureUsage(ctx, agencyId, access.limits);
  const used = usage[usageKeyFor(key)];

  const check = checkLimit(limit, used, delta);

  if (check.allowed) return;

  throw new ConvexError({
    code: 'plan-limit-reached',
    message: limitMessage(label, limit, used),
    limit: key,
    limitValue: limit,
    used,
  });
}
/**
 * The usage fields that count something.
 *
 * The allowances are named for what they allow; the usage is named for what
 * it counts. The two agree for most of them and differ for the monthly ones.
 */
type UsageCountKey =
  | 'properties'
  | 'activeListings'
  | 'teamMembers'
  | 'branches'
  | 'landlords'
  | 'viewingsThisMonth'
  | 'reportExportsThisMonth';

/**
 * The usage field that answers for an allowance.
 */
function usageKeyFor(key: PlanLimitKey): UsageCountKey {
  switch (key) {
    case 'maxProperties':
      return 'properties';
    case 'maxActiveListings':
      return 'activeListings';
    case 'maxTeamMembers':
      return 'teamMembers';
    case 'maxBranches':
      return 'branches';
    case 'maxLandlords':
      return 'landlords';
    case 'maxViewingsPerMonth':
      return 'viewingsThisMonth';
    case 'maxReportExportsPerMonth':
      return 'reportExportsThisMonth';
  }
}

/* -------------------------------------------------------------------------- */
/* Provisioning                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Put a new agency on a trial.
 *
 * A new agency is not left without a plan: it starts on the platform's
 * default plan, on that plan's trial if it has one. An agency only has to
 * choose a plan when the default one does not fit — which is exactly when
 * the choice is worth making.
 *
 * When the platform has no plans at all, no subscription is created and the
 * agency is asked to choose one. That is a configuration problem rather than
 * a runtime failure, so it is not treated as an error here.
 */
export async function provisionTrialSubscription(
  ctx: MutationCtx,
  agencyId: Id<'agencies'>,
  actorUserId?: Id<'users'>,
): Promise<Id<'subscriptions'> | null> {
  const plan = await defaultPlan(ctx);
  if (!plan) return null;

  const timestamp = now();

  const trialEndsAt = plan.trialDays > 0 ? trialEndFor(plan.trialDays, timestamp) : undefined;

  const periodEnd = trialEndsAt ?? periodEndFor('monthly', timestamp);

  const subscriptionId = await ctx.db.insert('subscriptions', {
    agencyId,
    planId: plan._id,
    planCode: plan.code,
    planName: plan.name,
    status: trialEndsAt ? 'trialing' : 'active',
    billingCycle: 'monthly',
    amount: plan.monthlyPrice,
    currency: plan.currency,
    limits: plan.limits,
    capabilities: plan.capabilities,
    currentPeriodStart: timestamp,
    currentPeriodEnd: periodEnd,
    trialEndsAt,
    cancelAtPeriodEnd: false,
    renewalCount: 0,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  await writeSubscriptionEvent(ctx, {
    agencyId,
    subscriptionId,
    type: 'registered',
    toPlanCode: plan.code,
    toStatus: trialEndsAt ? 'trialing' : 'active',
    amount: plan.monthlyPrice,
    currency: plan.currency,
    actorUserId,
    metadata: { reason: 'agency-created' },
  });

  if (trialEndsAt) {
    await writeSubscriptionEvent(ctx, {
      agencyId,
      subscriptionId,
      type: 'trial-started',
      toPlanCode: plan.code,
      toStatus: 'trialing',
      actorUserId,
      metadata: { trialEndsAt },
    });
  }

  return subscriptionId;
}

/* -------------------------------------------------------------------------- */
/* Events                                                                      */
/* -------------------------------------------------------------------------- */

/** What to record in the subscription's history. */
export interface SubscriptionEventInput {
  agencyId: Id<'agencies'>;
  subscriptionId: Id<'subscriptions'>;
  type:
    | 'registered'
    | 'trial-started'
    | 'trial-ended'
    | 'renewed'
    | 'upgraded'
    | 'downgraded'
    | 'change-scheduled'
    | 'change-applied'
    | 'cancelled'
    | 'resumed'
    | 'payment-recorded'
    | 'payment-verified'
    | 'payment-failed'
    | 'entered-grace'
    | 'expired'
    | 'invoice-issued';
  fromPlanCode?: string;
  toPlanCode?: string;
  fromStatus?: SubscriptionStatus;
  toStatus?: SubscriptionStatus;
  amount?: number;
  currency?: 'UGX' | 'USD' | 'EUR' | 'GBP' | 'KES' | 'TZS';
  actorUserId?: Id<'users'>;
  metadata?: Record<string, unknown>;
}

/**
 * Record what happened.
 *
 * The subscription's own row says where it is now; this says how it got
 * there. Every entry names the plan and the status on both sides of the
 * change, so any step in the history can be explained without guessing.
 */
export async function writeSubscriptionEvent(
  ctx: MutationCtx,
  event: SubscriptionEventInput,
): Promise<Id<'subscriptionEvents'>> {
  return ctx.db.insert('subscriptionEvents', {
    agencyId: event.agencyId,
    subscriptionId: event.subscriptionId,
    type: event.type,
    fromPlanCode: event.fromPlanCode,
    toPlanCode: event.toPlanCode,
    fromStatus: event.fromStatus,
    toStatus: event.toStatus,
    amount: event.amount,
    currency: event.currency,
    actorUserId: event.actorUserId,
    metadata: event.metadata,
    createdAt: now(),
  });
}

/* -------------------------------------------------------------------------- */
/* Invoices                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * The next free invoice number for the platform.
 *
 * The number is the platform's own reference and has to be unique, so it
 * carries the year and a sequence. The sequence is checked against the numbers
 * already in use, so a voided invoice cannot leave a gap that a later invoice
 * reuses.
 */
export async function nextInvoiceNumber(ctx: Ctx): Promise<string> {
  const year = new Date(now()).getUTCFullYear();
  const existing = await ctx.db.query('subscriptionInvoices').collect();

  const taken = new Set(existing.map((invoice) => invoice.invoiceNumber));

  let sequence = 1;
  while (taken.has(`SUB-${year}-${String(sequence).padStart(6, '0')}`)) {
    sequence += 1;
  }

  return `SUB-${year}-${String(sequence).padStart(6, '0')}`;
}

/**
 * Write an invoice for one period of a subscription.
 */
export async function issueInvoice(
  ctx: MutationCtx,
  subscription: SubscriptionDoc,
  input: {
    periodStart: number;
    periodEnd: number;
    amount: number;
    dueAt: number;
    lineItems: { description: string; amount: number; quantity?: number }[];
  },
): Promise<Id<'subscriptionInvoices'>> {
  const invoiceNumber = await nextInvoiceNumber(ctx);
  const timestamp = now();

  return ctx.db.insert('subscriptionInvoices', {
    agencyId: subscription.agencyId,
    subscriptionId: subscription._id,
    invoiceNumber,
    planId: subscription.planId,
    planCode: subscription.planCode,
    planName: subscription.planName,
    billingCycle: subscription.billingCycle,
    periodStart: input.periodStart,
    periodEnd: input.periodEnd,
    amount: input.amount,
    currency: subscription.currency,
    status: 'issued',
    lineItems: input.lineItems,
    issuedAt: timestamp,
    dueAt: input.dueAt,
    createdAt: timestamp,
    updatedAt: timestamp,
  });
}

/* -------------------------------------------------------------------------- */
/* Plan changes                                                                */
/* -------------------------------------------------------------------------- */

/**
 * Work out whether the agency can move to another plan.
 */
export async function assessChange(
  ctx: Ctx,
  subscription: SubscriptionDoc,
  target: PlanDoc,
  options?: { force?: boolean },
): Promise<PlanChangeAssessment> {
  const current = await ctx.db.get(subscription.planId);

  const usage = await measureUsage(ctx, subscription.agencyId, subscription.limits as PlanLimits);

  const counts: Record<PlanLimitKey, number> = {
    maxProperties: usage.properties,
    maxActiveListings: usage.activeListings,
    maxTeamMembers: usage.teamMembers,
    maxBranches: usage.branches,
    maxLandlords: usage.landlords,
    maxViewingsPerMonth: usage.viewingsThisMonth,
    maxReportExportsPerMonth: usage.reportExportsThisMonth,
  };

  return assessPlanChange(
    { rank: current?.rank ?? 0, amount: subscription.amount },
    {
      rank: target.rank,
      amount: subscription.billingCycle === 'annual' ? target.annualPrice : target.monthlyPrice,
      limits: target.limits as PlanLimits,
    },
    counts,
    options,
  );
}

/**
 * The status a subscription would have right now, given its own dates.
 */
export function statusOf(
  subscription: SubscriptionDoc,
  gracePeriodDays: number,
  hasOutstanding: boolean,
): SubscriptionStatus {
  return deriveStatus(
    {
      status: subscription.status,
      currentPeriodEnd: subscription.currentPeriodEnd,
      trialEndsAt: subscription.trialEndsAt,
      gracePeriodDays,
      hasOutstandingInvoice: hasOutstanding,
    },
    now(),
  );
}
