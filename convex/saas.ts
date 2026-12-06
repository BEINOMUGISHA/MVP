import { v } from 'convex/values';

import { deriveStatus, daysRemaining } from '@webinfo-net/business-logic';
import type { SubscriptionStatus } from '@webinfo-net/shared';

import { now, requirePlatformPermission, requireUser } from './lib/auth';
import { writeAudit } from './lib/audit';
import { mutation, query } from './lib/types';
import {
  hasOutstandingInvoice,
  loadSubscription,
  measureUsage,
  provisionTrialSubscription,
} from './lib/subscriptions';

/**
 * The platform administrator's view of the subscription business.
 *
 * This is the SaaS side of the platform: which agencies are on which plan,
 * what they are paying, which of them are lapsing, and what the catalogue
 * earns. It is platform staff only, and every read is of the same tables the
 * agencies read — there is no separate reporting copy that could drift.
 */

/** How many months an annual subscription is worth, when it is normalised. */
const MONTHS_PER_YEAR = 12;

/**
 * The monthly value of a subscription.
 *
 * An annual subscription is worth a twelfth of its price a month, so the
 * figure is comparable with the monthly ones. It is a reporting number, not a
 * charge — nobody is billed a twelfth of an annual fee.
 */
function monthlyValue(amount: number, billingCycle: 'monthly' | 'annual'): number {
  return billingCycle === 'annual' ? Math.round(amount / MONTHS_PER_YEAR) : amount;
}

/**
 * Every subscription on the platform, with the agency it belongs to.
 *
 * The list is the administrator's main screen: it is sorted so that the
 * agencies that need attention come first, and it carries the derived status
 * rather than the stored one, so a subscription that has run out shows as
 * lapsed even if no sweep has run yet.
 */
export const listSubscriptions = query({
  args: {
    token: v.optional(v.string()),
    /** Narrows the list to one status. */
    status: v.optional(v.string()),
    /** A search over the agency's name. */
    search: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requirePlatformPermission(user, 'platform:read');

    const subscriptions = await ctx.db.query('subscriptions').collect();
    const agencies = await ctx.db.query('agencies').collect();

    const agencyById = new Map(agencies.map((agency) => [agency._id as string, agency]));

    const rows = [];

    for (const subscription of subscriptions) {
      const agency = agencyById.get(subscription.agencyId as string);

      const plan = await ctx.db.get(subscription.planId);
      const outstanding = await hasOutstandingInvoice(ctx, subscription._id);

      const status = deriveStatus(
        {
          status: subscription.status,
          currentPeriodEnd: subscription.currentPeriodEnd,
          trialEndsAt: subscription.trialEndsAt,
          gracePeriodDays: plan?.gracePeriodDays ?? 0,
          hasOutstandingInvoice: outstanding,
        },
        now(),
      );

      rows.push({
        id: subscription._id as string,
        agencyId: subscription.agencyId as string,
        agencyName: agency?.name ?? 'Unknown agency',
        agencySlug: agency?.slug ?? '',
        planCode: subscription.planCode,
        planName: subscription.planName,
        planId: subscription.planId as string,
        status,
        storedStatus: subscription.status,
        billingCycle: subscription.billingCycle,
        amount: subscription.amount,
        monthlyValue: monthlyValue(subscription.amount, subscription.billingCycle),
        currency: subscription.currency,
        currentPeriodStart: subscription.currentPeriodStart,
        currentPeriodEnd: subscription.currentPeriodEnd,
        daysRemaining: daysRemaining(subscription.currentPeriodEnd, now()),
        trialEndsAt: subscription.trialEndsAt,
        hasOutstandingInvoice: outstanding,
        renewalCount: subscription.renewalCount,
        lastPaymentAt: subscription.lastPaymentAt,
        scheduledChange: subscription.scheduledChange
          ? {
              planCode: subscription.scheduledChange.planCode,
              kind: subscription.scheduledChange.kind,
              effectiveAt: subscription.scheduledChange.effectiveAt,
            }
          : undefined,
        createdAt: subscription.createdAt,
      });
    }

    const filtered = rows.filter((row) => {
      if (args.status && args.status !== 'all' && row.status !== args.status) return false;
      if (args.search) {
        const needle = args.search.toLowerCase();
        if (!row.agencyName.toLowerCase().includes(needle)) return false;
      }
      return true;
    });

    // The agencies that need attention come first: lapsed, then overdue,
    // then those about to lapse, then everyone else.
    const attention: Record<SubscriptionStatus, number> = {
      expired: 0,
      'past-due': 1,
      grace: 2,
      cancelled: 3,
      trialing: 4,
      active: 5,
    };

    return filtered.sort(
      (a, b) => attention[a.status] - attention[b.status] || a.daysRemaining - b.daysRemaining,
    );
  },
});

/**
 * The numbers the platform administrator looks at first.
 *
 * Monthly recurring revenue is the headline; the rest tells the administrator
 * whether the business is healthy or bleeding.
 */
export const overview = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requirePlatformPermission(user, 'platform:read');

    const subscriptions = await ctx.db.query('subscriptions').collect();
    const invoices = await ctx.db.query('subscriptionInvoices').collect();
    const payments = await ctx.db.query('subscriptionPayments').collect();

    const counts: Record<SubscriptionStatus, number> = {
      trialing: 0,
      active: 0,
      'past-due': 0,
      grace: 0,
      cancelled: 0,
      expired: 0,
    };

    let mrr = 0;
    let arr = 0;
    let activeCount = 0;
    let trialingCount = 0;
    let outstandingAmount = 0;

    for (const subscription of subscriptions) {
      const plan = await ctx.db.get(subscription.planId);
      const outstanding = await hasOutstandingInvoice(ctx, subscription._id);

      const status = deriveStatus(
        {
          status: subscription.status,
          currentPeriodEnd: subscription.currentPeriodEnd,
          trialEndsAt: subscription.trialEndsAt,
          gracePeriodDays: plan?.gracePeriodDays ?? 0,
          hasOutstandingInvoice: outstanding,
        },
        now(),
      );

      counts[status] += 1;

      const value = monthlyValue(subscription.amount, subscription.billingCycle);

      if (status === 'active') {
        mrr += value;
        arr += value * MONTHS_PER_YEAR;
        activeCount += 1;
      }

      if (status === 'trialing') trialingCount += 1;
    }

    for (const invoice of invoices) {
      if (invoice.status === 'issued' || invoice.status === 'draft') {
        outstandingAmount += invoice.amount;
      }
    }

    const collected = payments
      .filter((payment) => payment.status === 'verified')
      .reduce((total, payment) => total + payment.amount, 0);

    const plans = await ctx.db.query('plans').withIndex('by_rank').collect();

    const byPlan = plans.map((plan) => {
      const onPlan = subscriptions.filter((subscription) => subscription.planId === plan._id);

      return {
        planId: plan._id as string,
        code: plan.code,
        name: plan.name,
        rank: plan.rank,
        isActive: plan.isActive,
        monthlyPrice: plan.monthlyPrice,
        annualPrice: plan.annualPrice,
        currency: plan.currency,
        agencies: onPlan.length,
        mrr: onPlan
          .filter((subscription) => subscription.status === 'active')
          .reduce(
            (total, subscription) =>
              total + monthlyValue(subscription.amount, subscription.billingCycle),
            0,
          ),
      };
    });

    return {
      counts,
      total: subscriptions.length,
      mrr,
      arr,
      activeCount,
      trialingCount,
      outstandingAmount,
      collectedAmount: collected,
      invoiceCount: invoices.length,
      paymentCount: payments.length,
      byPlan,
      agenciesWithoutPlan: (await ctx.db.query('agencies').collect()).length - subscriptions.length,
    };
  },
});

/**
 * The usage of one agency, as the administrator sees it.
 *
 * An administrator looking at a lapsed agency needs to know how much it is
 * using — that is how they decide whether to grant an extension.
 */
export const agencyUsage = query({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requirePlatformPermission(user, 'platform:read');

    const subscription = await loadSubscription(ctx, args.agencyId);

    if (!subscription) {
      return { subscription: null, usage: null };
    }

    return {
      subscription,
      usage: await measureUsage(ctx, args.agencyId, subscription.limits),
    };
  },
});

/**
 * Put the agencies that have no plan onto one.
 *
 * An agency without a subscription can read its own data but not add to it,
 * which is a confusing way to arrive on a product. This puts every such
 * agency on the platform's default plan, on its trial when it has one.
 *
 * It is the administrative answer to agencies that existed before the plan
 * catalogue was configured.
 */
export const provisionMissing = mutation({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requirePlatformPermission(user, 'platform:configure');

    const agencies = await ctx.db.query('agencies').collect();
    const subscriptions = await ctx.db.query('subscriptions').collect();

    const withPlan = new Set(subscriptions.map((subscription) => subscription.agencyId as string));

    const missing = agencies.filter((agency) => !withPlan.has(agency._id as string));

    const provisioned: string[] = [];

    for (const agency of missing) {
      const subscriptionId = await provisionTrialSubscription(ctx, agency._id, user._id);
      if (subscriptionId) provisioned.push(agency.name);
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      action: 'subscription.provision-missing',
      entityType: 'subscription',
      entityId: 'provision',
      metadata: { count: provisioned.length },
    });

    return { provisioned };
  },
});

/**
 * Every invoice on the platform.
 */
export const listInvoices = query({
  args: {
    token: v.optional(v.string()),
    /** Narrows the list to one status. */
    status: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requirePlatformPermission(user, 'platform:read');

    const invoices = await ctx.db.query('subscriptionInvoices').collect();
    const agencies = await ctx.db.query('agencies').collect();

    const agencyById = new Map(agencies.map((agency) => [agency._id as string, agency]));

    const rows = invoices
      .filter((invoice) => !args.status || args.status === 'all' || invoice.status === args.status)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((invoice) => ({
        id: invoice._id as string,
        invoiceNumber: invoice.invoiceNumber,
        agencyId: invoice.agencyId as string,
        agencyName: agencyById.get(invoice.agencyId as string)?.name ?? 'Unknown agency',
        planCode: invoice.planCode,
        planName: invoice.planName,
        billingCycle: invoice.billingCycle,
        amount: invoice.amount,
        currency: invoice.currency,
        status: invoice.status,
        periodStart: invoice.periodStart,
        periodEnd: invoice.periodEnd,
        issuedAt: invoice.issuedAt,
        dueAt: invoice.dueAt,
        paidAt: invoice.paidAt,
        createdAt: invoice.createdAt,
      }));

    return rows;
  },
});

/**
 * Every payment on the platform.
 */
export const listPayments = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requirePlatformPermission(user, 'platform:read');

    const payments = await ctx.db.query('subscriptionPayments').collect();
    const agencies = await ctx.db.query('agencies').collect();

    const agencyById = new Map(agencies.map((agency) => [agency._id as string, agency]));

    return payments
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((payment) => ({
        id: payment._id as string,
        agencyId: payment.agencyId as string,
        agencyName: agencyById.get(payment.agencyId as string)?.name ?? 'Unknown agency',
        amount: payment.amount,
        currency: payment.currency,
        provider: payment.provider,
        providerReference: payment.providerReference,
        method: payment.method,
        status: payment.status,
        verifiedAt: payment.verifiedAt,
        failureReason: payment.failureReason,
        createdAt: payment.createdAt,
      }));
  },
});
