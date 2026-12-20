import { ConvexError, v } from 'convex/values';

import {
  capabilitiesFor,
  classifyPlanChange,
  daysRemaining,
  deriveStatus,
  periodEndFor,
  proratedUpgradeCharge,
  trialEndFor,
} from '@webinfo-net/business-logic';
import type {
  BillingCycle,
  Currency,
  PlanCapability,
  PlanLimits,
  SubscriptionStatus,
} from '@webinfo-net/shared';
import {
  cancelSubscriptionSchema,
  changePlanSchema,
  recordSubscriptionPaymentSchema,
  registerSubscriptionSchema,
} from '@webinfo-net/validation';

import { writeAudit } from './lib/audit';
import { requireSettledInAppPayment } from './lib/inAppPayments';
import { notify } from './lib/notifications';
import {
  now,
  requireAgencyAccess,
  requireAgencyMembership,
  requirePlatformPermission,
  requireUser,
} from './lib/auth';
import { mutation, query, asId, type Ctx, type Doc, type Id, type MutationCtx } from './lib/types';
import { isScheduledRun, platformActorId } from './lib/sweeps';
import {
  assessChange,
  // Aliased because this module exports a query of the same name; the helper
  // computes the answer, the query is how the interface asks for it.
  getAccess as computeAccess,
  issueInvoice,
  loadSubscription,
  measureUsage,
  requirePlanByCode,
  writeSubscriptionEvent,
  type PlanDoc,
  type SubscriptionDoc,
} from './lib/subscriptions';

/** The account behind a request. */
type UserDoc = Doc<'users'>;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The subscription lifecycle.
 *
 * An agency's subscription moves through a small number of states, and every
 * move is recorded — both on the subscription itself and in the event log
 * beside it. The rules that decide what a state *means* live in
 * `@webinfo-net/business-logic`; this module is the part that loads records,
 * writes them back and checks the caller.
 *
 * The one thing this module never does is delete an agency's data. When a
 * subscription lapses the agency keeps everything it had and loses the right
 * to add to it. That is a deliberate line: a lapsed payment must never be able
 * to cost someone their portfolio.
 */

/* -------------------------------------------------------------------------- */
/* Presentation                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * The shape of a subscription, as the interface reads it.
 */
function presentSubscription(subscription: SubscriptionDoc | null) {
  if (!subscription) return null;

  return {
    id: subscription._id as string,
    agencyId: subscription.agencyId as string,
    planId: subscription.planId as string,
    planCode: subscription.planCode,
    planName: subscription.planName,
    status: subscription.status,
    billingCycle: subscription.billingCycle,
    amount: subscription.amount,
    currency: subscription.currency,
    limits: subscription.limits,
    capabilities: subscription.capabilities,
    currentPeriodStart: subscription.currentPeriodStart,
    currentPeriodEnd: subscription.currentPeriodEnd,
    trialEndsAt: subscription.trialEndsAt,
    gracePeriodEndsAt: subscription.gracePeriodEndsAt,
    cancelledAt: subscription.cancelledAt,
    cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
    scheduledChange: subscription.scheduledChange
      ? {
          planId: subscription.scheduledChange.planId as string,
          planCode: subscription.scheduledChange.planCode,
          kind: subscription.scheduledChange.kind,
          effectiveAt: subscription.scheduledChange.effectiveAt,
          amount: subscription.scheduledChange.amount,
          currency: subscription.scheduledChange.currency,
          billingCycle: subscription.scheduledChange.billingCycle,
        }
      : undefined,
    renewalCount: subscription.renewalCount,
    lastPaymentAt: subscription.lastPaymentAt,
    createdAt: subscription.createdAt,
    updatedAt: subscription.updatedAt,
  };
}

/** The price of a plan on a billing cycle. */
function priceFor(plan: PlanDoc, cycle: BillingCycle): number {
  return cycle === 'annual' ? plan.annualPrice : plan.monthlyPrice;
}

/* -------------------------------------------------------------------------- */
/* Reading                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * The agency's subscription, its access and its usage.
 *
 * This is the one call the subscription screen makes. It returns everything
 * the screen needs to explain where the agency stands: the plan, the dates,
 * what the agency may still do, and how much of the plan is being used.
 */
export const getSubscription = query({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'subscription:manage');

    const subscription = await loadSubscription(ctx, args.agencyId);
    const access = await computeAccess(ctx, args.agencyId);

    const usage = subscription
      ? await measureUsage(ctx, args.agencyId, subscription.limits as PlanLimits)
      : null;

    return {
      subscription: presentSubscription(subscription),
      access,
      usage,
      daysRemaining: subscription ? daysRemaining(subscription.currentPeriodEnd, now()) : 0,
    };
  },
});

/**
 * What the agency may do right now, for any member of the agency.
 *
 * The full subscription — its plan, its invoices, its money — belongs to the
 * people who manage it. This is the smaller answer every member needs: can I
 * still work today?
 *
 * It matters that every member can read it. A screen that silently stops
 * accepting changes reads as a broken screen, and an agency that does not
 * know it is read-only cannot do anything about it.
 *
 * The gate is a live membership rather than a permission, because the people
 * who need this answer are the ones whose work is being refused — and the
 * plainest agent does not hold `report:read`.
 */
export const getAccess = query({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyMembership(ctx, user, args.agencyId);

    const subscription = await loadSubscription(ctx, args.agencyId);
    const access = await computeAccess(ctx, args.agencyId);

    return {
      ...access,
      planCode: subscription?.planCode,
      planName: subscription?.planName,
      daysRemaining: subscription ? daysRemaining(subscription.currentPeriodEnd, now()) : 0,
    };
  },
});

/**
 * What the agency is using, against its allowances.
 *
 * Any member of the agency may read this — it is not billing information, it
 * is the state of their own work.
 */

export const getUsage = query({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'report:read');

    const subscription = await loadSubscription(ctx, args.agencyId);
    const limits = (subscription?.limits ?? {
      maxProperties: null,
      maxActiveListings: null,
      maxTeamMembers: null,
      maxBranches: null,
      maxLandlords: null,
      maxViewingsPerMonth: null,
      maxReportExportsPerMonth: null,
    }) as PlanLimits;

    return measureUsage(ctx, args.agencyId, limits);
  },
});

/**
 * The agency's subscription invoices.
 */
export const listInvoices = query({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'subscription:manage');

    const invoices = await ctx.db
      .query('subscriptionInvoices')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    return invoices
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((invoice) => ({
        id: invoice._id as string,
        invoiceNumber: invoice.invoiceNumber,
        planCode: invoice.planCode,
        planName: invoice.planName,
        billingCycle: invoice.billingCycle,
        periodStart: invoice.periodStart,
        periodEnd: invoice.periodEnd,
        amount: invoice.amount,
        currency: invoice.currency,
        status: invoice.status,
        lineItems: invoice.lineItems,
        issuedAt: invoice.issuedAt,
        dueAt: invoice.dueAt,
        paidAt: invoice.paidAt,
        paymentId: invoice.paymentId as string | undefined,
        createdAt: invoice.createdAt,
      }));
  },
});

/**
 * The agency's subscription payments.
 */
export const listPayments = query({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'subscription:manage');

    const payments = await ctx.db
      .query('subscriptionPayments')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    return payments
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((payment) => ({
        id: payment._id as string,
        amount: payment.amount,
        currency: payment.currency,
        provider: payment.provider,
        providerReference: payment.providerReference,
        method: payment.method,
        status: payment.status,
        invoiceId: payment.invoiceId as string | undefined,
        paidAt: payment.paidAt,
        verifiedAt: payment.verifiedAt,
        failureReason: payment.failureReason,
        createdAt: payment.createdAt,
      }));
  },
});

/**
 * The subscription's history.
 *
 * Every move the subscription has made, in order, so that an agency or an
 * operator can see exactly what happened and when.
 */
export const listEvents = query({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'subscription:manage');

    const events = await ctx.db
      .query('subscriptionEvents')
      .withIndex('by_agency_created', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    return events
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((event) => ({
        id: event._id as string,
        type: event.type,
        fromPlanCode: event.fromPlanCode,
        toPlanCode: event.toPlanCode,
        fromStatus: event.fromStatus,
        toStatus: event.toStatus,
        amount: event.amount,
        currency: event.currency,
        actorUserId: event.actorUserId as string | undefined,
        metadata: event.metadata,
        createdAt: event.createdAt,
      }));
  },
});

/**
 * The plans this agency could move to.
 *
 * Each plan is shown with what it would cost, what it would gain and what it
 * would lose, so the agency can decide without a phone call.
 */
export const listOptions = query({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'subscription:manage');

    const subscription = await loadSubscription(ctx, args.agencyId);
    const currentPlan = subscription ? await ctx.db.get(subscription.planId) : null;

    const plans = await ctx.db.query('plans').withIndex('by_rank').collect();
    const sellable = plans.filter((plan) => plan.isActive);

    const usage = subscription
      ? await measureUsage(ctx, args.agencyId, subscription.limits as PlanLimits)
      : null;

    const options = [];

    for (const plan of sellable) {
      const kind = currentPlan
        ? classifyPlanChange(
            { rank: currentPlan.rank, amount: subscription?.amount },
            { rank: plan.rank, amount: plan.monthlyPrice },
          )
        : 'upgrade';

      const assessment =
        subscription && currentPlan
          ? await assessChange(ctx, subscription, plan)
          : { allowed: true, violations: [] };

      options.push({
        id: plan._id as string,
        code: plan.code,
        name: plan.name,
        description: plan.description,
        features: plan.features,
        rank: plan.rank,
        monthlyPrice: plan.monthlyPrice,
        annualPrice: plan.annualPrice,
        currency: plan.currency,
        trialDays: plan.trialDays,
        gracePeriodDays: plan.gracePeriodDays,
        limits: plan.limits,
        capabilities: capabilitiesFor({ capabilities: plan.capabilities as PlanCapability[] }),
        kind,
        isCurrent: currentPlan?.code === plan.code,
        canChange: assessment.allowed,
        changeBlockedReason: assessment.allowed
          ? undefined
          : `You are using more than this plan allows: ${assessment.violations
              .map(
                (violation) =>
                  `${violation.used} ${violation.label} (limit ${violation.limitValue})`,
              )
              .join(', ')}.`,
      });
    }

    return { options, usage };
  },
});

/* -------------------------------------------------------------------------- */
/* Registration                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Subscribe an agency to a plan.
 *
 * Every newly subscribed eligible agency starts on the configured free trial.
 * A first paid period is invoiced after trial expiry; no client flag can skip
 * the trial or grant a second one because an existing subscription is refused.
 */
export const register = mutation({
  args: {
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const input = registerSubscriptionSchema.parse(args.input);

    const user = await requireUser(ctx, args.token);
    const agencyId = asId<'agencies'>(input.agencyId);
    await requireAgencyAccess(ctx, user, agencyId, 'subscription:manage');

    const existing = await loadSubscription(ctx, agencyId);
    if (existing) {
      throw new ConvexError({
        code: 'conflict',
        message: 'Your agency is already on a plan. Change plan instead of registering again.',
      });
    }

    const plan = await requirePlanByCode(ctx, input.planCode);
    if (!plan.isActive) {
      throw new ConvexError({
        code: 'invalid',
        message: 'That plan is not on sale.',
      });
    }

    const timestamp = now();
    const amount = priceFor(plan, input.billingCycle);

    const trialEndsAt = plan.trialDays > 0 ? trialEndFor(plan.trialDays, timestamp) : undefined;

    const periodEnd = trialEndsAt ?? periodEndFor(input.billingCycle, timestamp);

    const subscriptionId = await ctx.db.insert('subscriptions', {
      agencyId,
      planId: plan._id,
      planCode: plan.code,
      planName: plan.name,
      status: trialEndsAt ? 'trialing' : 'active',
      billingCycle: input.billingCycle,
      amount,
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
      amount,
      currency: plan.currency,
      actorUserId: user._id,
    });

    if (trialEndsAt) {
      await writeSubscriptionEvent(ctx, {
        agencyId,
        subscriptionId,
        type: 'trial-started',
        toPlanCode: plan.code,
        toStatus: 'trialing',
        actorUserId: user._id,
        metadata: { trialEndsAt },
      });
    } else {
      // The first period is billed. The subscription is active because the
      // agency is on a plan it has chosen; the invoice settles it.
      await issueInvoice(ctx, (await ctx.db.get(subscriptionId)) as SubscriptionDoc, {
        periodStart: timestamp,
        periodEnd,
        amount,
        dueAt: timestamp,
        lineItems: [
          {
            description: `${plan.name} plan — ${input.billingCycle === 'annual' ? 'annual' : 'monthly'} subscription`,
            amount,
          },
        ],
      });

      await writeSubscriptionEvent(ctx, {
        agencyId,
        subscriptionId,
        type: 'invoice-issued',
        toPlanCode: plan.code,
        amount,
        currency: plan.currency,
        actorUserId: user._id,
      });
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId,
      action: 'subscription.register',
      entityType: 'subscription',
      entityId: subscriptionId,
      metadata: {
        planCode: plan.code,
        billingCycle: input.billingCycle,
        trial: Boolean(trialEndsAt),
      },
    });

    return subscriptionId;
  },
});

/* -------------------------------------------------------------------------- */
/* Changing the plan                                                            */
/* -------------------------------------------------------------------------- */

/**
 * Move the agency to another plan.
 *
 * An upgrade takes effect at once: the agency gets the bigger allowances
 * immediately and is charged the difference for the days left on the period it
 * has already paid for.
 *
 * A downgrade waits until the period ends, so the agency keeps what it has
 * paid for. It is refused while the agency is using more than the smaller
 * plan allows — unless a platform administrator forces it, which is what the
 * `force` flag is for.
 */
export const changePlan = mutation({
  args: {
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const input = changePlanSchema.parse(args.input);

    const user = await requireUser(ctx, args.token);
    const agencyId = asId<'agencies'>(input.agencyId);
    const subscription = await requireSubscriptionForAgency(ctx, user, agencyId);

    const target = await requirePlanByCode(ctx, input.planCode);
    if (!target.isActive) {
      throw new ConvexError({ code: 'invalid', message: 'That plan is not on sale.' });
    }

    if (target.code === subscription.planCode) {
      throw new ConvexError({
        code: 'invalid',
        message: 'Your agency is already on that plan.',
      });
    }

    const current = await ctx.db.get(subscription.planId);
    const billingCycle = input.billingCycle ?? subscription.billingCycle;

    const kind = classifyPlanChange(
      { rank: current?.rank ?? 0, amount: subscription.amount },
      { rank: target.rank, amount: priceFor(target, billingCycle) },
    );

    const assessment = await assessChange(ctx, subscription, target, { force: input.force });

    if (!assessment.allowed) {
      throw new ConvexError({
        code: 'plan-change-blocked',
        message: assessment.reason ?? 'Your agency cannot move to that plan yet.',
        violations: assessment.violations.map((violation) => violation.label),
      });
    }

    const timestamp = now();

    /* ------------------------------------------------------------------ */
    /* Downgrade: scheduled for the end of the period already paid for.    */
    /* ------------------------------------------------------------------ */
    if (kind === 'downgrade') {
      await ctx.db.patch(subscription._id, {
        scheduledChange: {
          planId: target._id,
          planCode: target.code,
          kind: 'downgrade',
          effectiveAt: subscription.currentPeriodEnd,
          amount: priceFor(target, billingCycle),
          currency: target.currency,
          billingCycle,
        },
        updatedAt: timestamp,
      });

      await writeSubscriptionEvent(ctx, {
        agencyId: subscription.agencyId,
        subscriptionId: subscription._id,
        type: 'change-scheduled',
        fromPlanCode: subscription.planCode,
        toPlanCode: target.code,
        amount: priceFor(target, billingCycle),
        currency: target.currency,
        actorUserId: user._id,
        metadata: { effectiveAt: subscription.currentPeriodEnd },
      });

      await writeAudit(ctx, {
        actorUserId: user._id,
        agencyId: subscription.agencyId,
        action: 'subscription.schedule-downgrade',
        entityType: 'subscription',
        entityId: subscription._id,
        metadata: { from: subscription.planCode, to: target.code },
      });

      return { subscriptionId: subscription._id, kind, effective: 'period-end' as const };
    }

    /* ------------------------------------------------------------------ */
    /* Upgrade: at once, with the difference charged for the days left.    */
    /* ------------------------------------------------------------------ */
    const onTrial = subscription.status === 'trialing';
    const newAmount = priceFor(target, billingCycle);

    // A trial has not been paid for, so there is nothing to credit against:
    // an upgrade during a trial starts the first paid period in full.
    const charge = onTrial
      ? newAmount
      : proratedUpgradeCharge(
          subscription.amount,
          newAmount,
          subscription.currentPeriodStart,
          subscription.currentPeriodEnd,
          timestamp,
        );

    const periodStart = onTrial ? timestamp : subscription.currentPeriodStart;
    const periodEnd = periodEndFor(billingCycle, periodStart);

    await ctx.db.patch(subscription._id, {
      planId: target._id,
      planCode: target.code,
      planName: target.name,
      status: 'active',
      billingCycle,
      amount: newAmount,
      currency: target.currency,
      limits: target.limits,
      capabilities: target.capabilities,
      currentPeriodStart: periodStart,
      currentPeriodEnd: periodEnd,
      trialEndsAt: undefined,
      gracePeriodEndsAt: undefined,
      scheduledChange: undefined,
      cancelAtPeriodEnd: false,
      cancelledAt: undefined,
      updatedAt: timestamp,
    });

    await writeSubscriptionEvent(ctx, {
      agencyId: subscription.agencyId,
      subscriptionId: subscription._id,
      type: 'upgraded',
      fromPlanCode: subscription.planCode,
      toPlanCode: target.code,
      fromStatus: subscription.status,
      toStatus: 'active',
      amount: charge,
      currency: target.currency,
      actorUserId: user._id,
    });

    if (charge > 0) {
      const updated = (await ctx.db.get(subscription._id)) as SubscriptionDoc;

      await issueInvoice(ctx, updated, {
        periodStart: periodStart,
        periodEnd,
        amount: charge,
        dueAt: timestamp,
        lineItems: [
          {
            description: `Upgrade to ${target.name} — ${billingCycle === 'annual' ? 'annual' : 'monthly'} plan`,
            amount: charge,
          },
        ],
      });
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: subscription.agencyId,
      action: 'subscription.upgrade',
      entityType: 'subscription',
      entityId: subscription._id,
      metadata: { from: subscription.planCode, to: target.code, charge },
    });

    return { subscriptionId: subscription._id, kind, effective: 'immediately' as const, charge };
  },
});

/* -------------------------------------------------------------------------- */
/* Cancelling                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Cancel the subscription.
 *
 * A cancellation that waits for the end of the period lets the agency use
 * what it has paid for until then. One that takes effect at once ends the
 * period there and then.
 */
export const cancel = mutation({
  args: {
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const input = cancelSubscriptionSchema.parse(args.input);

    const user = await requireUser(ctx, args.token);
    const agencyId = asId<'agencies'>(input.agencyId);
    const subscription = await requireSubscriptionForAgency(ctx, user, agencyId);

    const timestamp = now();

    await ctx.db.patch(subscription._id, {
      status: 'cancelled',
      cancelledAt: timestamp,
      cancelAtPeriodEnd: input.atPeriodEnd,
      scheduledChange: undefined,
      updatedAt: timestamp,
    });

    await writeSubscriptionEvent(ctx, {
      agencyId: subscription.agencyId,
      subscriptionId: subscription._id,
      type: 'cancelled',
      fromPlanCode: subscription.planCode,
      toPlanCode: subscription.planCode,
      fromStatus: subscription.status,
      toStatus: 'cancelled',
      actorUserId: user._id,
      metadata: { atPeriodEnd: input.atPeriodEnd, reason: input.reason },
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: subscription.agencyId,
      action: 'subscription.cancel',
      entityType: 'subscription',
      entityId: subscription._id,
      metadata: { atPeriodEnd: input.atPeriodEnd },
    });

    return subscription._id;
  },
});

/**
 * Undo a cancellation.
 *
 * A subscription that has not yet run out comes straight back to where it
 * was. One that has already lapsed has to be renewed instead — there is no
 * period left to restore.
 */
export const resume = mutation({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const subscription = await requireSubscriptionForAgency(ctx, user, args.agencyId);

    const timestamp = now();

    if (subscription.status !== 'cancelled') {
      throw new ConvexError({
        code: 'invalid',
        message: 'Your subscription is not cancelled.',
      });
    }

    if (timestamp >= subscription.currentPeriodEnd) {
      throw new ConvexError({
        code: 'invalid',
        message: 'Your subscription has already ended. Renew it instead.',
      });
    }

    await ctx.db.patch(subscription._id, {
      status:
        subscription.trialEndsAt && subscription.trialEndsAt > timestamp ? 'trialing' : 'active',
      cancelledAt: undefined,
      cancelAtPeriodEnd: false,
      updatedAt: timestamp,
    });

    await writeSubscriptionEvent(ctx, {
      agencyId: subscription.agencyId,
      subscriptionId: subscription._id,
      type: 'resumed',
      fromPlanCode: subscription.planCode,
      toPlanCode: subscription.planCode,
      fromStatus: 'cancelled',
      toStatus: 'active',
      actorUserId: user._id,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: subscription.agencyId,
      action: 'subscription.resume',
      entityType: 'subscription',
      entityId: subscription._id,
    });

    return subscription._id;
  },
});

/* -------------------------------------------------------------------------- */
/* Renewing                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Start the next period and bill for it.
 *
 * This is what an agency that has lapsed does to come back, and what a
 * healthy agency does ahead of time so the next period is paid for before it
 * starts. The subscription stays where it is until the invoice is settled —
 * the renewal is not a favour, it is a bill.
 */
export const renew = mutation({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const subscription = await requireSubscriptionForAgency(ctx, user, args.agencyId);

    const plan = await requirePlanByCode(ctx, subscription.planCode);

    const timestamp = now();

    // The next period starts where the current one ends, unless that has
    // already passed — in which case it starts now, and the agency is not
    // charged for the days it missed.
    const periodStart = Math.max(timestamp, subscription.currentPeriodEnd);
    const periodEnd = periodEndFor(subscription.billingCycle, periodStart);
    const amount = priceFor(plan, subscription.billingCycle);

    const invoiceId = await issueInvoice(ctx, subscription, {
      periodStart,
      periodEnd,
      amount,
      dueAt: timestamp,
      lineItems: [
        {
          description: `${plan.name} plan — ${subscription.billingCycle === 'annual' ? 'annual' : 'monthly'} subscription`,
          amount,
        },
      ],
    });

    await writeSubscriptionEvent(ctx, {
      agencyId: subscription.agencyId,
      subscriptionId: subscription._id,
      type: 'invoice-issued',
      fromPlanCode: subscription.planCode,
      toPlanCode: subscription.planCode,
      amount,
      currency: subscription.currency,
      actorUserId: user._id,
      metadata: { periodStart, periodEnd },
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: subscription.agencyId,
      action: 'subscription.renew',
      entityType: 'subscription',
      entityId: subscription._id,
      metadata: { amount, periodStart, periodEnd },
    });

    return invoiceId;
  },
});

/* -------------------------------------------------------------------------- */
/* Paying                                                                        */
/* -------------------------------------------------------------------------- */

/**
 * Record a payment against the subscription.
 *
 * The money was taken by the app, and the provider confirmed it — so this
 * function is not told that a payment happened, it is shown one. The
 * `paymentReference` names the payment the gateway took, and the gateway's own
 * record has to say that the provider settled it, for this agency, for this
 * amount, by this method. A subscription cannot be paid by somebody typing a
 * reference in, and it cannot be paid with money that never moved.
 *
 * Because the gateway has already confirmed the money, the payment is recorded
 * as settled here and for good. There is no second step in which somebody
 * confirms that it was — that step is exactly the one this platform does not
 * have.
 */
export const recordPayment = mutation({
  args: {
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const input = recordSubscriptionPaymentSchema.parse(args.input);

    const user = await requireUser(ctx, args.token);
    const agencyId = asId<'agencies'>(input.agencyId);
    const subscription = await requireSubscriptionForAgency(ctx, user, agencyId);

    const timestamp = now();

    // The money has to be money the app took and the provider confirmed.
    const settlement = await requireSettledInAppPayment(ctx, {
      reference: input.paymentReference,
      amount: input.amount,
      agencyId: subscription.agencyId,
      purposes: ['agency-subscription'],
      method: input.method,
    });

    // The same payment must not be recorded twice: the provider's reference
    // is the key, and a duplicate is a duplicate wherever it is sent from.
    const existing = await ctx.db
      .query('subscriptionPayments')
      .withIndex('by_provider_reference', (q) =>
        q.eq('provider', input.provider).eq('providerReference', input.providerReference),
      )
      .first();

    if (existing) {
      throw new ConvexError({
        code: 'conflict',
        message: 'That payment reference has already been recorded.',
      });
    }

    return settleSubscriptionPayment(ctx, {
      subscription,
      invoiceId: input.invoiceId as Id<'subscriptionInvoices'> | undefined,
      amount: input.amount,
      currency: input.currency,
      provider: input.provider,
      providerReference: input.providerReference,
      method: input.method,
      paymentReference: settlement.reference,
      actorUserId: user._id,
      timestamp,
    });
  },
});

/**
 * Record a settled payment against a subscription, and renew it.
 *
 * This is the one place a subscription payment becomes a fact, and it is
 * reached from one direction only: money the app took and the provider
 * confirmed. The gateway calls it when a provider settles a payment for a
 * subscription; the mutation calls it when an agency points at a payment the
 * gateway has already settled. Either way the money was seen, and the
 * platform does the rest on its own — the bill is paid, the ledger is written
 * and the subscription moves into the period it has paid for.
 *
 * The payment is written as `verified` because by the time this runs, the
 * provider has said so. There is no second opinion to gather and no button to
 * press.
 */
export async function settleSubscriptionPayment(
  ctx: MutationCtx,
  input: {
    /** The subscription being paid for. */
    subscription: SubscriptionDoc;
    /** The bill this settles. The oldest unpaid one when it is not named. */
    invoiceId?: Id<'subscriptionInvoices'>;
    amount: number;
    currency: Currency;
    /** The provider that took the money. */
    provider: string;
    /** The provider's own reference for the payment. */
    providerReference: string;
    /** How the agency paid. */
    method: 'mobile-money' | 'bank-transfer' | 'card';
    /** The gateway's reference — the evidence that the money moved. */
    paymentReference: string;
    /** Who to blame for the change, when a person made it. */
    actorUserId?: Id<'users'>;
    timestamp?: number;
  },
): Promise<Id<'subscriptionPayments'>> {
  const { subscription } = input;
  const timestamp = input.timestamp ?? now();

  let invoiceId = input.invoiceId;

  if (invoiceId) {
    const invoice = await ctx.db.get(invoiceId);
    if (!invoice || invoice.agencyId !== subscription.agencyId) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That invoice does not exist.',
      });
    }
  } else {
    // With no invoice named, the payment settles the oldest unpaid one.
    const invoices = await ctx.db
      .query('subscriptionInvoices')
      .withIndex('by_subscription', (q) => q.eq('subscriptionId', subscription._id))
      .collect();

    const unpaid = invoices
      .filter((invoice) => invoice.status === 'issued')
      .sort((a, b) => a.createdAt - b.createdAt);

    invoiceId = unpaid[0]?._id;
  }

  const paymentId = await ctx.db.insert('subscriptionPayments', {
    agencyId: subscription.agencyId,
    subscriptionId: subscription._id,
    invoiceId,
    amount: input.amount,
    currency: input.currency,
    provider: input.provider,
    providerReference: input.providerReference,
    method: input.method,
    // The provider has already confirmed this money, so it is settled.
    status: 'verified',
    verification: {
      provider: input.provider,
      providerReference: input.providerReference,
      digest: input.paymentReference,
      signatureValid: true,
      verifiedAt: timestamp,
    },
    paidAt: timestamp,
    verifiedAt: timestamp,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  // A settled payment settles the bill it was for and renews the
  // subscription. The money moved; the platform says so on its own.
  const periodStart = Math.max(timestamp, subscription.currentPeriodEnd);
  const periodEnd = periodEndFor(subscription.billingCycle, periodStart);

  if (invoiceId) {
    const invoice = await ctx.db.get(invoiceId);

    await ctx.db.patch(invoiceId, {
      status: 'paid',
      paidAt: timestamp,
      paymentId: paymentId,
      updatedAt: timestamp,
    });

    await moveSubscriptionForward(
      ctx,
      subscription,
      invoice?.periodStart ?? periodStart,
      invoice?.periodEnd ?? periodEnd,
    );
  } else {
    await moveSubscriptionForward(ctx, subscription, periodStart, periodEnd);
  }

  await writeSubscriptionEvent(ctx, {
    agencyId: subscription.agencyId,
    subscriptionId: subscription._id,
    type: 'payment-recorded',
    amount: input.amount,
    currency: input.currency,
    actorUserId: input.actorUserId,
    metadata: { provider: input.provider, providerReference: input.providerReference },
  });

  await writeAudit(ctx, {
    actorUserId: input.actorUserId ?? (await platformActorId(ctx)),
    agencyId: subscription.agencyId,
    action: 'subscription.payment-recorded',
    entityType: 'subscription',
    entityId: subscription._id,
    metadata: { amount: input.amount, provider: input.provider },
  });

  return paymentId;
}

/**
 * Move a subscription into the period that has just been paid for.
 *
 * A payment for a period that runs past the current one extends the
 * subscription. A payment for the period it is already in simply brings it
 * back into good standing and clears the grace.
 */
async function moveSubscriptionForward(
  ctx: Parameters<typeof issueInvoice>[0],
  subscription: SubscriptionDoc,
  periodStart: number,
  periodEnd: number,
): Promise<void> {
  const timestamp = now();

  const movesForward = periodEnd > subscription.currentPeriodEnd;

  const patch: Record<string, unknown> = {
    status: 'active',
    gracePeriodEndsAt: undefined,
    cancelledAt: undefined,
    cancelAtPeriodEnd: false,
    lastPaymentAt: timestamp,
    updatedAt: timestamp,
  };

  if (movesForward) {
    patch.currentPeriodStart = periodStart;
    patch.currentPeriodEnd = periodEnd;
    patch.renewalCount = subscription.renewalCount + 1;
    patch.trialEndsAt = undefined;
  }

  // A downgrade that was waiting for the end of the period takes effect when
  // the new period begins.
  if (movesForward && subscription.scheduledChange) {
    const change = subscription.scheduledChange;
    const target = await ctx.db.get(change.planId);

    if (target && change.effectiveAt <= timestamp) {
      patch.planId = target._id;
      patch.planCode = target.code;
      patch.planName = target.name;
      patch.limits = target.limits;
      patch.capabilities = target.capabilities;
      patch.amount = change.amount;
      patch.currency = change.currency;
      patch.billingCycle = change.billingCycle;
      patch.scheduledChange = undefined;
    }
  }

  await ctx.db.patch(subscription._id, patch);

  if (movesForward) {
    await writeSubscriptionEvent(ctx, {
      agencyId: subscription.agencyId,
      subscriptionId: subscription._id,
      type: 'renewed',
      fromPlanCode: subscription.planCode,
      toPlanCode: (patch.planCode as string) ?? subscription.planCode,
      fromStatus: subscription.status,
      toStatus: 'active',
      amount: subscription.amount,
      currency: subscription.currency,
      metadata: { periodStart, periodEnd },
    });
  }
}

/* -------------------------------------------------------------------------- */
/* The sweep                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Bring every subscription up to date.
 *
 * The sweep is what turns the dates into facts: it expires the subscriptions
 * that have run out, applies the plan changes that were waiting for the end
 * of a period, and issues the invoices for the periods that are about to
 * start.
 *
 * It never deletes anything. An agency whose subscription has expired keeps
 * every record it has; what it loses is the right to add to them.
 */
export const sweep = mutation({
  args: {
    token: v.optional(v.string()),
    /**
     * The deployment's sweep secret. The scheduled job has no session, so it
     * holds this instead. It is only accepted when the deployment has a
     * `SWEEP_SECRET` set.
     */
    cronToken: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const scheduled = isScheduledRun(args.cronToken);

    let actorId: Id<'users'>;
    if (scheduled) {
      actorId = await platformActorId(ctx);
    } else {
      const user = await requireUser(ctx, args.token);
      await requirePlatformPermission(user, 'platform:configure');
      actorId = user._id;
    }

    const timestamp = now();
    const subscriptions = await ctx.db.query('subscriptions').collect();

    let expired = 0;
    let applied = 0;
    let invoiced = 0;

    for (const subscription of subscriptions) {
      const plan = await ctx.db.get(subscription.planId);
      const gracePeriodDays = plan?.gracePeriodDays ?? 0;

      const invoices = await ctx.db
        .query('subscriptionInvoices')
        .withIndex('by_subscription', (q) => q.eq('subscriptionId', subscription._id))
        .collect();

      const outstanding = invoices.some(
        (invoice) => invoice.status === 'issued' || invoice.status === 'draft',
      );

      const derived = deriveStatusFor(subscription, gracePeriodDays, outstanding, timestamp);

      await sendTrialReminders(ctx, subscription, timestamp);

      /* ---------------------------------------------------------------- */
      /* A plan change that was waiting for the end of the period.         */
      /* ---------------------------------------------------------------- */
      if (
        subscription.scheduledChange &&
        subscription.scheduledChange.effectiveAt <= timestamp &&
        derived !== 'expired'
      ) {
        const change = subscription.scheduledChange;
        const target = await ctx.db.get(change.planId);

        if (target) {
          await ctx.db.patch(subscription._id, {
            planId: target._id,
            planCode: target.code,
            planName: target.name,
            limits: target.limits,
            capabilities: target.capabilities,
            amount: change.amount,
            currency: change.currency,
            billingCycle: change.billingCycle,
            scheduledChange: undefined,
            updatedAt: timestamp,
          });

          await writeSubscriptionEvent(ctx, {
            agencyId: subscription.agencyId,
            subscriptionId: subscription._id,
            type: 'change-applied',
            fromPlanCode: subscription.planCode,
            toPlanCode: target.code,
            fromStatus: subscription.status,
            toStatus: derived,
            amount: change.amount,
            currency: change.currency,
          });

          applied += 1;

          // The status is not left for the next sweep: the period this change
          // was waiting for has ended, so the subscription's standing has to
          // be brought up to date in the same pass.
          //
          // Expiry cannot happen here — the guard above skips a plan change on a
          // lapsed subscription, so what is left is a period that ended and
          // moved into its grace period.
          if (derived !== subscription.status) {
            await ctx.db.patch(subscription._id, { status: derived, updatedAt: timestamp });

            await writeSubscriptionEvent(ctx, {
              agencyId: subscription.agencyId,
              subscriptionId: subscription._id,
              type: derived === 'grace' || derived === 'past-due' ? 'entered-grace' : 'renewed',
              fromPlanCode: subscription.planCode,
              toPlanCode: target.code,
              fromStatus: subscription.status,
              toStatus: derived,
            });
          }

          continue;
        }
      }

      /* ---------------------------------------------------------------- */
      /* The status has changed.                                           */
      /* ---------------------------------------------------------------- */
      if (derived !== subscription.status) {
        await ctx.db.patch(subscription._id, {
          status: derived,
          updatedAt: timestamp,
        });

        const eventType =
          derived === 'expired'
            ? 'expired'
            : derived === 'grace' || derived === 'past-due'
              ? 'entered-grace'
              : derived === 'trialing'
                ? 'trial-ended'
                : 'renewed';

        await writeSubscriptionEvent(ctx, {
          agencyId: subscription.agencyId,
          subscriptionId: subscription._id,
          type: eventType,
          fromPlanCode: subscription.planCode,
          toPlanCode: subscription.planCode,
          fromStatus: subscription.status,
          toStatus: derived,
        });

        if (derived === 'expired') expired += 1;
      }

      /* ---------------------------------------------------------------- */
      /* The next period is close and nobody has been billed for it yet.    */
      /* ---------------------------------------------------------------- */
      if (
        (derived === 'active' || derived === 'trialing') &&
        !outstanding &&
        subscription.currentPeriodEnd - timestamp <= 7 * 24 * 60 * 60 * 1000
      ) {
        const targetPlan = await ctx.db.get(subscription.planId);
        if (!targetPlan) continue;

        const amount =
          subscription.billingCycle === 'annual' ? targetPlan.annualPrice : targetPlan.monthlyPrice;

        await issueInvoice(ctx, subscription, {
          periodStart: subscription.currentPeriodEnd,
          periodEnd: periodEndFor(subscription.billingCycle, subscription.currentPeriodEnd),
          amount,
          dueAt: subscription.currentPeriodEnd,
          lineItems: [
            {
              description: `${targetPlan.name} plan — ${subscription.billingCycle === 'annual' ? 'annual' : 'monthly'} subscription`,
              amount,
            },
          ],
        });

        invoiced += 1;
      }
    }

    await writeAudit(ctx, {
      actorUserId: actorId,
      action: 'subscription.sweep',
      entityType: 'subscription',
      entityId: 'sweep',
      metadata: { expired, applied, invoiced },
    });

    return { expired, applied, invoiced };
  },
});

/* -------------------------------------------------------------------------- */
/* Helpers                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * The status a subscription is in, given its dates.
 *
 * The rule itself lives in `@webinfo-net/business-logic`, so the sweep and
 * every other reader of a subscription agree on what "expired" means.
 */
function deriveStatusFor(
  subscription: SubscriptionDoc,
  gracePeriodDays: number,
  hasOutstandingInvoice: boolean,
  timestamp: number,
): SubscriptionStatus {
  return deriveStatus(
    {
      status: subscription.status,
      currentPeriodEnd: subscription.currentPeriodEnd,
      trialEndsAt: subscription.trialEndsAt,
      gracePeriodDays,
      hasOutstandingInvoice,
    },
    timestamp,
  );
}

/**
 * Write the in-app trial reminders once per subscription and reminder day.
 *
 * Positive offsets are days remaining. The -3 reminder is sent three days
 * after expiry. Owners receive billing actions; other active members receive
 * the expiry notice only so nobody is asked to buy an individual plan.
 */
async function sendTrialReminders(
  ctx: MutationCtx,
  subscription: SubscriptionDoc,
  timestamp: number,
): Promise<void> {
  if (!subscription.trialEndsAt) return;

  const remaining = subscription.trialEndsAt - timestamp;
  const reminderDay = Math.ceil(remaining / DAY_MS);
  if (![7, 3, 1, 0, -3].includes(reminderDay)) return;

  const sent = subscription.trialReminderDaysSent ?? [];
  if (sent.includes(reminderDay)) return;

  const memberships = await ctx.db
    .query('agencyMemberships')
    .withIndex('by_agency', (q) => q.eq('agencyId', subscription.agencyId))
    .collect();
  const active = memberships.filter((membership) => membership.isActive);
  const owners = active.filter((membership) => membership.agencyRole === 'agency-owner');
  const recipients = reminderDay <= 0 ? active : owners;
  const date = new Date(subscription.trialEndsAt).toLocaleDateString('en-UG', { timeZone: 'UTC' });

  for (const membership of recipients) {
    const owner = membership.agencyRole === 'agency-owner';
    const title = reminderDay > 0
      ? `Your free trial ends in ${reminderDay} day${reminderDay === 1 ? '' : 's'}`
      : reminderDay === 0
        ? 'Your free trial ends today'
        : 'Your agency trial has ended';
    const body = reminderDay > 0
      ? `Your ${subscription.planName} trial ends ${date}. Review your plan and billing options.`
      : owner
        ? 'Choose or renew a plan to restore subscription-controlled agency features. Your records are preserved.'
        : 'Your agency trial has ended. Contact your agency owner to restore restricted business features.';

    await notify(ctx, {
      userId: membership.userId,
      agencyId: subscription.agencyId,
      type: 'system',
      title,
      body,
      href: owner ? '/dashboard/subscription' : '/dashboard',
    });
  }

  await ctx.db.patch(subscription._id, {
    trialReminderDaysSent: [...sent, reminderDay],
    updatedAt: timestamp,
  });
}

/**
 * The agency's subscription, or refuse.
 *
 * The caller must hold `subscription:manage` in the agency — which only the
 * owner holds — so the billing of one agency can never be changed by another
 * agency's staff.
 */
async function requireSubscriptionForAgency(
  ctx: Ctx,
  user: UserDoc,
  agencyId: Id<'agencies'>,
): Promise<SubscriptionDoc> {
  await requireAgencyAccess(ctx, user, agencyId, 'subscription:manage');

  const subscription = await loadSubscription(ctx, agencyId);

  if (!subscription) {
    throw new ConvexError({
      code: 'subscription-required',
      message: 'Your agency is not on a plan yet.',
      status: 'none',
    });
  }

  return subscription;
}
