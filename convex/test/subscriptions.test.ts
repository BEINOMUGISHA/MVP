/**
 * The subscription lifecycle.
 *
 * These tests walk a subscription through the whole of its life: a trial, a
 * paid period, an upgrade, a scheduled downgrade, a cancellation, a grace
 * period and an expiry — and through a renewal that brings it back.
 *
 * The rules being proved:
 *
 *  1. **A plan is configuration.** The price and the allowances come from the
 *     plan, and nothing about a plan is written into the code. An
 *     administrator can change a plan and the change is what the agencies get.
 *
 *  2. **A subscription is a state machine.** Its state is derived from its
 *     dates, so a subscription that has run out is not `active` even before
 *     any sweep has noticed.
 *
 *  3. **Expiry withdraws service, never data.** The last test in this file is
 *     the one that matters most: when a subscription expires, every record the
 *     agency had is still there.
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';

import { setTestClock } from '../lib/session.js';
import { buildSandboxCallback } from '../lib/payments/sandbox.js';
import { handleProviderCallback, initiatePayment } from '../payments.js';
import {
  cancel,
  changePlan,
  getSubscription,
  listEvents,
  listInvoices,
  listOptions,
  recordPayment,
  register,
  renew,
  resume,
  sweep,
} from '../subscriptions.js';
import { createPlan, updatePlan } from '../plans.js';
import { createAgency } from '../agencies.js';
import { installDefaultPlans } from '../lib/planDefaults.js';

import { invoke } from './harness.js';
import {
  SUBSCRIPTION_SUBJECTS,
  createSubscriptionWorld,
  giveSubscription,
  insertProperty,
  type SubscriptionWorld,
} from './fixtures.js';

const DAY = 24 * 60 * 60 * 1000;

/** The moment every test starts at. */
const START = 1_700_000_000_000;

let world: SubscriptionWorld;

beforeEach(() => {
  process.env.PAYMENT_SANDBOX_SECRET = 'subscription-test-sandbox-secret';
  world = createSubscriptionWorld();
  setTestClock(START);
});

afterEach(() => {
  delete process.env.PAYMENT_SANDBOX_SECRET;
  setTestClock(null);
});

/** Sign in as somebody. */
function as(subject: string): void {
  world.store.signIn(subject);
}

/** The agency's subscription, straight out of the store. */
function readSubscription(): Record<string, unknown> | null {
  const rows = world.store.all('subscriptions');
  return (rows[0] as Record<string, unknown> | undefined) ?? null;
}

/** Every invoice the platform holds for this agency. */
function readInvoices(): Record<string, unknown>[] {
  return world.store.all('subscriptionInvoices') as unknown as Record<string, unknown>[];
}

/* -------------------------------------------------------------------------- */
/* Registration                                                                 */
/* -------------------------------------------------------------------------- */

describe('subscribing', () => {
  test('a new agency is provisioned with its configured 30-day trial', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    const agencyId = await invoke(createAgency, world.ctx, {
      input: {
        name: 'Second Agency Trial',
        contactEmail: 'hello@secondagency.test',
        contactPhone: '+256772000111',
      },
    });
    const subscription = world.store.all('subscriptions').find((row) => row.agencyId === agencyId) as
      | Record<string, unknown>
      | undefined;

    assert.equal(subscription?.status, 'trialing');
    assert.equal(subscription?.currentPeriodStart, START);
    assert.equal(subscription?.trialEndsAt, START + 30 * DAY);
  });

  test('an agency with no plan cannot read one', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    const overview = await invoke(getSubscription, world.ctx, { agencyId: world.agencyId });

    assert.equal(overview.subscription, null);
    assert.equal(overview.access.canWrite, false);
    assert.equal(overview.access.reason, 'no-subscription');
  });

  test('registration starts the configured trial regardless of the client flag', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    await invoke(register, world.ctx, {
      input: {
        agencyId: world.agencyId,
        planCode: 'starter',
        billingCycle: 'monthly',
        startTrial: true,
      },
    });

    const subscription = readSubscription();

    assert.equal(subscription?.status, 'trialing');
    assert.equal(subscription?.planCode, 'starter');
    assert.equal(subscription?.trialEndsAt, START + 30 * DAY);
    assert.equal(subscription?.currentPeriodEnd, START + 30 * DAY);
  });

  test('a client cannot skip the initial free trial', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    await invoke(register, world.ctx, {
      input: {
        agencyId: world.agencyId,
        planCode: 'starter',
        billingCycle: 'monthly',
        startTrial: false,
      },
    });

    assert.equal(readInvoices().length, 0);
    assert.equal(readSubscription()?.status, 'trialing');
    assert.equal(readSubscription()?.trialEndsAt, START + 30 * DAY);
  });

  test('the price comes from the plan, not from the request', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    await invoke(register, world.ctx, {
      input: {
        agencyId: world.agencyId,
        planCode: 'professional',
        billingCycle: 'annual',
        startTrial: false,
      },
    });

    const subscription = readSubscription();

    assert.equal(subscription?.amount, 4_500_000);
    assert.equal(subscription?.billingCycle, 'annual');
  });

  test('an agency cannot subscribe twice', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    const input = {
      agencyId: world.agencyId,
      planCode: 'starter',
      billingCycle: 'monthly',
      startTrial: true,
    };

    await invoke(register, world.ctx, { input });

    await assert.rejects(() => invoke(register, world.ctx, { input }), /already on a plan/i);
  });

  test('a colleague cannot change the agency’s billing', async () => {
    as(SUBSCRIPTION_SUBJECTS.colleague);

    await assert.rejects(
      () =>
        invoke(register, world.ctx, {
          input: {
            agencyId: world.agencyId,
            planCode: 'starter',
            billingCycle: 'monthly',
            startTrial: true,
          },
        }),
      /not authorised|permission|forbidden/i,
    );
  });

  test('a plan that is not on sale cannot be bought', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    world.store.patch(world.starterPlanId, { isActive: false });

    await assert.rejects(
      () =>
        invoke(register, world.ctx, {
          input: {
            agencyId: world.agencyId,
            planCode: 'starter',
            billingCycle: 'monthly',
            startTrial: true,
          },
        }),
      /not on sale/i,
    );
  });
});

describe('trial reminders', () => {
  test('reminds the billing owner on schedule and employees at expiry without duplicates', async () => {
    as(SUBSCRIPTION_SUBJECTS.platformAdmin);
    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      status: 'trialing',
      limits: {
        maxProperties: 2,
        maxActiveListings: 1,
        maxTeamMembers: 2,
        maxBranches: 1,
        maxLandlords: 1,
        maxViewingsPerMonth: 5,
        maxReportExportsPerMonth: 5,
      },
      trialEndsAt: START + 30 * DAY,
      currentPeriodEnd: START + 30 * DAY,
    });

    setTestClock(START + 23 * DAY);
    await invoke(sweep, world.ctx, {});
    await invoke(sweep, world.ctx, {});

    const beforeExpiry = world.store.all('notifications') as unknown as Array<Record<string, unknown>>;
    assert.equal(beforeExpiry.length, 1);
    assert.equal(beforeExpiry[0]?.userId, world.ownerId);
    assert.match(String(beforeExpiry[0]?.title), /7 days/);

    setTestClock(START + 30 * DAY);
    await invoke(sweep, world.ctx, {});
    await invoke(sweep, world.ctx, {});

    const afterExpiry = world.store.all('notifications') as unknown as Array<Record<string, unknown>>;
    assert.equal(afterExpiry.length, 3);
    assert.ok(afterExpiry.some((notice) => notice.userId === world.colleagueId));
    assert.equal(afterExpiry.filter((notice) => notice.userId === world.ownerId).length, 2);
  });
});

/* -------------------------------------------------------------------------- */
/* The catalogue is configuration                                                */
/* -------------------------------------------------------------------------- */

describe('the plan catalogue', () => {
  test('migrates untouched built-in plans to 30 days and preserves admin-edited trial lengths', async () => {
    const starter = world.store.get(world.starterPlanId) as {
      createdAt: number;
      updatedAt: number;
    };
    world.store.patch(world.starterPlanId, {
      trialDays: 14,
      updatedAt: starter.createdAt,
    });

    await installDefaultPlans(world.ctx as never);

    assert.equal(
      (world.store.get(world.starterPlanId) as { trialDays: number }).trialDays,
      30,
    );

    world.store.patch(world.professionalPlanId, {
      trialDays: 14,
      updatedAt: START + 1,
    });
    await installDefaultPlans(world.ctx as never);
    assert.equal(
      (world.store.get(world.professionalPlanId) as { trialDays: number }).trialDays,
      14,
    );
  });

  test('an administrator can change what a plan costs and allows', async () => {
    as(SUBSCRIPTION_SUBJECTS.platformAdmin);

    await invoke(createPlan, world.ctx, {
      input: {
        code: 'growth',
        name: 'Growth',
        description: 'A plan between Starter and Professional.',
        features: ['More listings'],
        rank: 15,
        isActive: true,
        isPublic: true,
        monthlyPrice: 300_000,
        annualPrice: 3_000_000,
        currency: 'UGX',
        trialDays: 7,
        gracePeriodDays: 5,
        limits: {
          maxProperties: 40,
          maxActiveListings: 20,
          maxTeamMembers: 5,
          maxBranches: 1,
          maxLandlords: 60,
          maxViewingsPerMonth: 40,
          maxReportExportsPerMonth: 20,
        },
        capabilities: ['landlord-management'],
      },
    });

    const growth = world.store.all('plans').find((plan) => plan.code === 'growth') as Record<
      string,
      unknown
    >;

    assert.equal(growth.monthlyPrice, 300_000);
    assert.deepEqual(growth.capabilities, ['landlord-management']);
  });

  test('an agency cannot change the price of its own plan', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    await assert.rejects(
      () =>
        invoke(updatePlan, world.ctx, {
          planId: world.starterPlanId,
          input: { monthlyPrice: 1 },
        }),
      /not authorised|permission|forbidden/i,
    );
  });

  test('a plan’s code cannot be changed once it exists', async () => {
    as(SUBSCRIPTION_SUBJECTS.platformAdmin);

    await assert.rejects(
      () =>
        invoke(updatePlan, world.ctx, {
          planId: world.starterPlanId,
          input: { code: 'renamed' },
        }),
      /cannot be changed/i,
    );
  });

  test('the options an agency sees carry the plan’s own allowances', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      limits: {
        maxProperties: 2,
        maxActiveListings: 1,
        maxTeamMembers: 2,
        maxBranches: 1,
        maxLandlords: 1,
        maxViewingsPerMonth: 5,
        maxReportExportsPerMonth: 5,
      },
    });

    const options = await invoke(listOptions, world.ctx, { agencyId: world.agencyId });

    const professional = options.options.find((option) => option.code === 'professional');

    assert.ok(professional);
    assert.equal(professional.kind, 'upgrade');
    assert.equal(professional.limits.maxProperties, 50);
  });
});

/* -------------------------------------------------------------------------- */
/* Moving between plans                                                         */
/* -------------------------------------------------------------------------- */

describe('moving between plans', () => {
  test('an upgrade applies at once and takes the new allowances', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      limits: {
        maxProperties: 2,
        maxActiveListings: 1,
        maxTeamMembers: 2,
        maxBranches: 1,
        maxLandlords: 1,
        maxViewingsPerMonth: 5,
        maxReportExportsPerMonth: 5,
      },
      currentPeriodStart: START,
      currentPeriodEnd: START + 30 * DAY,
    });

    const result = await invoke(changePlan, world.ctx, {
      input: { agencyId: world.agencyId, planCode: 'professional' },
    });

    assert.equal(result.effective, 'immediately');

    const subscription = readSubscription();

    assert.equal(subscription?.planCode, 'professional');
    assert.equal(subscription?.status, 'active');
    assert.equal((subscription?.limits as Record<string, number | null>).maxProperties, 50);
  });

  test('an upgrade during a trial starts the first paid period in full', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      status: 'trialing',
      limits: {
        maxProperties: 2,
        maxActiveListings: 1,
        maxTeamMembers: 2,
        maxBranches: 1,
        maxLandlords: 1,
        maxViewingsPerMonth: 5,
        maxReportExportsPerMonth: 5,
      },
      trialEndsAt: START + 14 * DAY,
      currentPeriodStart: START,
      currentPeriodEnd: START + 14 * DAY,
    });

    await invoke(changePlan, world.ctx, {
      input: { agencyId: world.agencyId, planCode: 'professional' },
    });

    const subscription = readSubscription();

    assert.equal(subscription?.status, 'active');
    assert.equal(subscription?.trialEndsAt, undefined);
    assert.equal(subscription?.amount, 450_000);
  });

  test('a downgrade waits for the end of the period already paid for', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.professionalPlanId,
      planCode: 'professional',
      planName: 'Professional',
      amount: 450_000,
      limits: {
        maxProperties: 50,
        maxActiveListings: 25,
        maxTeamMembers: 10,
        maxBranches: 1,
        maxLandlords: 100,
        maxViewingsPerMonth: 100,
        maxReportExportsPerMonth: 50,
      },
      currentPeriodStart: START,
      currentPeriodEnd: START + 30 * DAY,
    });

    const result = await invoke(changePlan, world.ctx, {
      input: { agencyId: world.agencyId, planCode: 'starter' },
    });

    assert.equal(result.effective, 'period-end');

    const subscription = readSubscription();

    // The agency keeps what it bought until the period ends.
    assert.equal(subscription?.planCode, 'professional');
    assert.equal((subscription?.scheduledChange as Record<string, unknown>).planCode, 'starter');
    assert.equal(
      (subscription?.scheduledChange as Record<string, unknown>).effectiveAt,
      START + 30 * DAY,
    );
  });

  test('a downgrade that would break an allowance is refused', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.professionalPlanId,
      planCode: 'professional',
      planName: 'Professional',
      amount: 450_000,
      limits: {
        maxProperties: 50,
        maxActiveListings: 25,
        maxTeamMembers: 10,
        maxBranches: 1,
        maxLandlords: 100,
        maxViewingsPerMonth: 100,
        maxReportExportsPerMonth: 50,
      },
      currentPeriodStart: START,
      currentPeriodEnd: START + 30 * DAY,
    });

    // The agency already holds three properties; Starter allows two.
    insertProperty(world, 'Second bungalow');
    insertProperty(world, 'Third bungalow');

    await assert.rejects(
      () =>
        invoke(changePlan, world.ctx, {
          input: { agencyId: world.agencyId, planCode: 'starter' },
        }),
      /using more than the new plan allows/i,
    );
  });

  test('the sweep applies a downgrade that was waiting for the period end', async () => {
    as(SUBSCRIPTION_SUBJECTS.platformAdmin);

    giveSubscription(world, {
      planId: world.professionalPlanId,
      planCode: 'professional',
      planName: 'Professional',
      amount: 450_000,
      limits: {
        maxProperties: 50,
        maxActiveListings: 25,
        maxTeamMembers: 10,
        maxBranches: 1,
        maxLandlords: 100,
        maxViewingsPerMonth: 100,
        maxReportExportsPerMonth: 50,
      },
      currentPeriodStart: START,
      currentPeriodEnd: START + 30 * DAY,
    });

    as(SUBSCRIPTION_SUBJECTS.owner);
    await invoke(changePlan, world.ctx, {
      input: { agencyId: world.agencyId, planCode: 'starter' },
    });

    // The period ends.
    setTestClock(START + 31 * DAY);

    as(SUBSCRIPTION_SUBJECTS.platformAdmin);
    await invoke(sweep, world.ctx, {});

    const subscription = readSubscription();

    assert.equal(subscription?.planCode, 'starter');
    assert.equal(subscription?.scheduledChange, undefined);
  });
});

/* -------------------------------------------------------------------------- */
/* Cancelling                                                                   */
/* -------------------------------------------------------------------------- */

describe('cancelling', () => {
  test('cancelling at the end of the period keeps the agency working until then', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      limits: {
        maxProperties: 2,
        maxActiveListings: 1,
        maxTeamMembers: 2,
        maxBranches: 1,
        maxLandlords: 1,
        maxViewingsPerMonth: 5,
        maxReportExportsPerMonth: 5,
      },
      currentPeriodStart: START,
      currentPeriodEnd: START + 30 * DAY,
    });

    await invoke(cancel, world.ctx, {
      input: { agencyId: world.agencyId, atPeriodEnd: true },
    });

    const overview = await invoke(getSubscription, world.ctx, { agencyId: world.agencyId });

    assert.equal(overview.access.status, 'cancelled');
    assert.equal(overview.access.canWrite, true);
  });

  test('cancelling at once ends the period there and then', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      limits: {
        maxProperties: 2,
        maxActiveListings: 1,
        maxTeamMembers: 2,
        maxBranches: 1,
        maxLandlords: 1,
        maxViewingsPerMonth: 5,
        maxReportExportsPerMonth: 5,
      },
      currentPeriodStart: START,
      currentPeriodEnd: START + 30 * DAY,
    });

    await invoke(cancel, world.ctx, {
      input: { agencyId: world.agencyId, atPeriodEnd: false },
    });

    setTestClock(START + 31 * DAY);

    const overview = await invoke(getSubscription, world.ctx, { agencyId: world.agencyId });

    assert.equal(overview.access.status, 'expired');
    assert.equal(overview.access.canWrite, false);
  });

  test('a cancellation can be undone while the period is still running', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      limits: {
        maxProperties: 2,
        maxActiveListings: 1,
        maxTeamMembers: 2,
        maxBranches: 1,
        maxLandlords: 1,
        maxViewingsPerMonth: 5,
        maxReportExportsPerMonth: 5,
      },
      currentPeriodStart: START,
      currentPeriodEnd: START + 30 * DAY,
    });

    await invoke(cancel, world.ctx, {
      input: { agencyId: world.agencyId, atPeriodEnd: true },
    });

    await invoke(resume, world.ctx, { agencyId: world.agencyId });

    const overview = await invoke(getSubscription, world.ctx, { agencyId: world.agencyId });

    assert.equal(overview.access.status, 'active');
    assert.equal(overview.access.canWrite, true);
  });

  test('a cancellation cannot be undone once the period has ended', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      limits: {
        maxProperties: 2,
        maxActiveListings: 1,
        maxTeamMembers: 2,
        maxBranches: 1,
        maxLandlords: 1,
        maxViewingsPerMonth: 5,
        maxReportExportsPerMonth: 5,
      },
      currentPeriodStart: START,
      currentPeriodEnd: START + 30 * DAY,
    });

    await invoke(cancel, world.ctx, {
      input: { agencyId: world.agencyId, atPeriodEnd: true },
    });

    setTestClock(START + 31 * DAY);

    await assert.rejects(
      () => invoke(resume, world.ctx, { agencyId: world.agencyId }),
      /renew it instead/i,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Paying                                                                        */
/* -------------------------------------------------------------------------- */

describe('paying', () => {
  test('renewing issues an invoice for the next period', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      limits: {
        maxProperties: 2,
        maxActiveListings: 1,
        maxTeamMembers: 2,
        maxBranches: 1,
        maxLandlords: 1,
        maxViewingsPerMonth: 5,
        maxReportExportsPerMonth: 5,
      },
      currentPeriodStart: START,
      currentPeriodEnd: START + 30 * DAY,
    });

    const invoiceId = await invoke(renew, world.ctx, { agencyId: world.agencyId });

    const invoice = world.store.get(invoiceId) as unknown as Record<string, unknown>;

    assert.equal(invoice.status, 'issued');
    assert.equal(invoice.amount, 150_000);
    assert.equal(invoice.periodStart, START + 30 * DAY);
  });

  test('a recorded payment does not settle anything until it is confirmed', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      limits: {
        maxProperties: 2,
        maxActiveListings: 1,
        maxTeamMembers: 2,
        maxBranches: 1,
        maxLandlords: 1,
        maxViewingsPerMonth: 5,
        maxReportExportsPerMonth: 5,
      },
      currentPeriodStart: START,
      currentPeriodEnd: START + 30 * DAY,
    });

    const invoiceId = await invoke(renew, world.ctx, { agencyId: world.agencyId });

    const prevMode = process.env.PAYMENT_GATEWAY_MODE;
    process.env.PAYMENT_GATEWAY_MODE = 'sandbox';
    const subId = readSubscription()!._id as string;
    const gatewayPayment = await invoke(initiatePayment, world.ctx, {
      input: {
        purpose: 'agency-subscription',
        provider: 'mtn-momo',
        method: 'mobile-money',
        relatedId: subId,
        amount: 150_000,
        currency: 'UGX',
        idempotencyKey: 'sub-unconfirmed-001',
      },
    });
    if (prevMode === undefined) delete process.env.PAYMENT_GATEWAY_MODE;
    else process.env.PAYMENT_GATEWAY_MODE = prevMode;

    await assert.rejects(
      () =>
        invoke(recordPayment, world.ctx, {
          input: {
            agencyId: world.agencyId,
            invoiceId,
            amount: 150_000,
            currency: 'UGX',
            provider: 'mtn-momo',
            providerReference: 'MP260512.12345.A00001',
            method: 'mobile-money',
            paymentReference: gatewayPayment.reference,
          },
        }),
      /has not been confirmed/i,
    );

    const invoice = world.store.get(invoiceId) as unknown as Record<string, unknown>;

    assert.equal(invoice.status, 'issued');
  });

  test('a confirmed payment settles the invoice and extends the period', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      limits: {
        maxProperties: 2,
        maxActiveListings: 1,
        maxTeamMembers: 2,
        maxBranches: 1,
        maxLandlords: 1,
        maxViewingsPerMonth: 5,
        maxReportExportsPerMonth: 5,
      },
      currentPeriodStart: START,
      currentPeriodEnd: START + 30 * DAY,
    });

    const invoiceId = await invoke(renew, world.ctx, { agencyId: world.agencyId });

    const prevMode = process.env.PAYMENT_GATEWAY_MODE;
    process.env.PAYMENT_GATEWAY_MODE = 'sandbox';
    const subId = readSubscription()!._id as string;
    const gatewayPayment = await invoke(initiatePayment, world.ctx, {
      input: {
        purpose: 'agency-subscription',
        provider: 'mtn-momo',
        method: 'mobile-money',
        relatedId: subId,
        amount: 150_000,
        currency: 'UGX',
        idempotencyKey: 'sub-renew-001',
      },
    });
    const callback = await buildSandboxCallback({
      provider: 'mtn-momo',
      reference: gatewayPayment.reference,
      status: 'succeeded',
      amount: 150_000,
      currency: 'UGX',
    });
    const result = await invoke(handleProviderCallback, world.ctx, {
      provider: 'mtn-momo',
      rawBody: callback.rawBody,
      headers: callback.headers,
    });
    if (prevMode === undefined) delete process.env.PAYMENT_GATEWAY_MODE;
    else process.env.PAYMENT_GATEWAY_MODE = prevMode;

    assert.equal(result.status, 'succeeded');

    const invoice = world.store.get(invoiceId) as unknown as Record<string, unknown>;
    const subscription = readSubscription();

    assert.equal(invoice.status, 'paid');
    assert.equal(subscription?.status, 'active');
    assert.equal(subscription?.currentPeriodEnd, invoice.periodEnd);
    assert.equal(subscription?.renewalCount, 1);
  });

  test('the same confirmation arriving twice settles nothing twice', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      limits: {
        maxProperties: 2,
        maxActiveListings: 1,
        maxTeamMembers: 2,
        maxBranches: 1,
        maxLandlords: 1,
        maxViewingsPerMonth: 5,
        maxReportExportsPerMonth: 5,
      },
      currentPeriodStart: START,
      currentPeriodEnd: START + 30 * DAY,
    });

    await invoke(renew, world.ctx, { agencyId: world.agencyId });

    const prevMode = process.env.PAYMENT_GATEWAY_MODE;
    process.env.PAYMENT_GATEWAY_MODE = 'sandbox';
    const subId = readSubscription()!._id as string;
    const gatewayPayment = await invoke(initiatePayment, world.ctx, {
      input: {
        purpose: 'agency-subscription',
        provider: 'mtn-momo',
        method: 'mobile-money',
        relatedId: subId,
        amount: 150_000,
        currency: 'UGX',
        idempotencyKey: 'sub-renew-002',
      },
    });
    const callback = await buildSandboxCallback({
      provider: 'mtn-momo',
      reference: gatewayPayment.reference,
      status: 'succeeded',
      amount: 150_000,
      currency: 'UGX',
    });
    await invoke(handleProviderCallback, world.ctx, {
      provider: 'mtn-momo',
      rawBody: callback.rawBody,
      headers: callback.headers,
    });

    const second = await invoke(handleProviderCallback, world.ctx, {
      provider: 'mtn-momo',
      rawBody: callback.rawBody,
      headers: callback.headers,
    });
    if (prevMode === undefined) delete process.env.PAYMENT_GATEWAY_MODE;
    else process.env.PAYMENT_GATEWAY_MODE = prevMode;

    assert.equal(second.duplicate, true);

    const subscription = readSubscription();

    assert.equal(subscription?.renewalCount, 1);
  });

  test('a confirmation that was not signed by the provider is refused', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      limits: {
        maxProperties: 2,
        maxActiveListings: 1,
        maxTeamMembers: 2,
        maxBranches: 1,
        maxLandlords: 1,
        maxViewingsPerMonth: 5,
        maxReportExportsPerMonth: 5,
      },
      currentPeriodStart: START,
      currentPeriodEnd: START + 30 * DAY,
    });

    await invoke(renew, world.ctx, { agencyId: world.agencyId });

    const prevMode = process.env.PAYMENT_GATEWAY_MODE;
    process.env.PAYMENT_GATEWAY_MODE = 'sandbox';
    const subId = readSubscription()!._id as string;
    const gatewayPayment = await invoke(initiatePayment, world.ctx, {
      input: {
        purpose: 'agency-subscription',
        provider: 'mtn-momo',
        method: 'mobile-money',
        relatedId: subId,
        amount: 150_000,
        currency: 'UGX',
        idempotencyKey: 'sub-renew-003',
      },
    });
    const callback = await buildSandboxCallback({
      provider: 'mtn-momo',
      reference: gatewayPayment.reference,
      status: 'succeeded',
      amount: 150_000,
      currency: 'UGX',
    });

    await assert.rejects(
      () =>
        invoke(handleProviderCallback, world.ctx, {
          provider: 'mtn-momo',
          rawBody: callback.rawBody,
          headers: { 'x-signature': 'tampered-signature' },
        }),
      /signature/i,
    );
    if (prevMode === undefined) delete process.env.PAYMENT_GATEWAY_MODE;
    else process.env.PAYMENT_GATEWAY_MODE = prevMode;
  });

  test('the same payment reference cannot be recorded twice', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      limits: {
        maxProperties: 2,
        maxActiveListings: 1,
        maxTeamMembers: 2,
        maxBranches: 1,
        maxLandlords: 1,
        maxViewingsPerMonth: 5,
        maxReportExportsPerMonth: 5,
      },
      currentPeriodStart: START,
      currentPeriodEnd: START + 30 * DAY,
    });

    const prevMode = process.env.PAYMENT_GATEWAY_MODE;
    process.env.PAYMENT_GATEWAY_MODE = 'sandbox';
    const subId = readSubscription()!._id as string;
    const gatewayPayment = await invoke(initiatePayment, world.ctx, {
      input: {
        purpose: 'agency-subscription',
        provider: 'mtn-momo',
        method: 'mobile-money',
        relatedId: subId,
        amount: 150_000,
        currency: 'UGX',
        idempotencyKey: 'sub-renew-004',
      },
    });
    const callback = await buildSandboxCallback({
      provider: 'mtn-momo',
      reference: gatewayPayment.reference,
      status: 'succeeded',
      amount: 150_000,
      currency: 'UGX',
    });
    await invoke(handleProviderCallback, world.ctx, {
      provider: 'mtn-momo',
      rawBody: callback.rawBody,
      headers: callback.headers,
    });
    if (prevMode === undefined) delete process.env.PAYMENT_GATEWAY_MODE;
    else process.env.PAYMENT_GATEWAY_MODE = prevMode;

    const txDoc = world.store.get(gatewayPayment.id) as unknown as {
      providerReference?: string;
    };

    const input = {
      agencyId: world.agencyId,
      amount: 150_000,
      currency: 'UGX',
      provider: 'mtn-momo',
      providerReference: txDoc?.providerReference ?? gatewayPayment.reference,
      method: 'mobile-money' as const,
      paymentReference: gatewayPayment.reference,
    };

    await assert.rejects(
      () => invoke(recordPayment, world.ctx, { input }),
      /already been recorded/i,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Grace and expiry                                                             */
/* -------------------------------------------------------------------------- */

describe('grace and expiry', () => {
  test('a period that has run out puts the agency into its grace period', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      limits: {
        maxProperties: 2,
        maxActiveListings: 1,
        maxTeamMembers: 2,
        maxBranches: 1,
        maxLandlords: 1,
        maxViewingsPerMonth: 5,
        maxReportExportsPerMonth: 5,
      },
      currentPeriodStart: START,
      currentPeriodEnd: START + 30 * DAY,
    });

    setTestClock(START + 31 * DAY);

    const overview = await invoke(getSubscription, world.ctx, { agencyId: world.agencyId });

    assert.equal(overview.access.status, 'grace');
    assert.equal(overview.access.canWrite, false);
    assert.equal(overview.access.canRead, true);
    assert.equal(overview.access.gracePeriodEndsAt, START + 37 * DAY);
  });

  test('the grace period runs out and the subscription expires', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      limits: {
        maxProperties: 2,
        maxActiveListings: 1,
        maxTeamMembers: 2,
        maxBranches: 1,
        maxLandlords: 1,
        maxViewingsPerMonth: 5,
        maxReportExportsPerMonth: 5,
      },
      currentPeriodStart: START,
      currentPeriodEnd: START + 30 * DAY,
    });

    setTestClock(START + 38 * DAY);

    const overview = await invoke(getSubscription, world.ctx, { agencyId: world.agencyId });

    assert.equal(overview.access.status, 'expired');
    assert.equal(overview.access.canWrite, false);
    assert.equal(overview.access.canRead, true);
  });

  test('the sweep expires a lapsed subscription and records it', async () => {
    as(SUBSCRIPTION_SUBJECTS.platformAdmin);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      limits: {
        maxProperties: 2,
        maxActiveListings: 1,
        maxTeamMembers: 2,
        maxBranches: 1,
        maxLandlords: 1,
        maxViewingsPerMonth: 5,
        maxReportExportsPerMonth: 5,
      },
      currentPeriodStart: START,
      currentPeriodEnd: START + 30 * DAY,
    });

    setTestClock(START + 38 * DAY);

    const result = await invoke(sweep, world.ctx, {});

    assert.equal(result.expired, 1);

    const subscription = readSubscription();

    assert.equal(subscription?.status, 'expired');
  });

  test('an expired subscription keeps every record the agency had', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      status: 'expired',
      limits: {
        maxProperties: 2,
        maxActiveListings: 1,
        maxTeamMembers: 2,
        maxBranches: 1,
        maxLandlords: 1,
        maxViewingsPerMonth: 5,
        maxReportExportsPerMonth: 5,
      },
      currentPeriodStart: START - 60 * DAY,
      currentPeriodEnd: START - 30 * DAY,
    });

    setTestClock(START);

    const overview = await invoke(getSubscription, world.ctx, { agencyId: world.agencyId });

    assert.equal(overview.access.status, 'expired');

    // The listing is still there. Nothing was deleted.
    const properties = world.store.all('properties');
    assert.equal(properties.length, 1);
    assert.equal(properties[0]?.agencyId, world.agencyId);

    // And the agency can still see what it is using.
    assert.equal(overview.usage?.properties, 1);
    assert.equal(overview.usage?.activeListings, 1);
  });

  test('the history records what happened to the subscription', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      limits: {
        maxProperties: 2,
        maxActiveListings: 1,
        maxTeamMembers: 2,
        maxBranches: 1,
        maxLandlords: 1,
        maxViewingsPerMonth: 5,
        maxReportExportsPerMonth: 5,
      },
      currentPeriodStart: START,
      currentPeriodEnd: START + 30 * DAY,
    });

    await invoke(changePlan, world.ctx, {
      input: { agencyId: world.agencyId, planCode: 'professional' },
    });

    const events = await invoke(listEvents, world.ctx, { agencyId: world.agencyId });

    assert.ok(events.some((event) => event.type === 'upgraded'));
    assert.ok(
      events.some((event) => event.type === 'upgraded' && event.fromPlanCode === 'starter'),
    );
  });

  test('the invoices the agency can see are its own', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      limits: {
        maxProperties: 2,
        maxActiveListings: 1,
        maxTeamMembers: 2,
        maxBranches: 1,
        maxLandlords: 1,
        maxViewingsPerMonth: 5,
        maxReportExportsPerMonth: 5,
      },
      currentPeriodStart: START,
      currentPeriodEnd: START + 30 * DAY,
    });

    await invoke(renew, world.ctx, { agencyId: world.agencyId });

    const invoices = await invoke(listInvoices, world.ctx, { agencyId: world.agencyId });

    assert.equal(invoices.length, 1);
    assert.equal(invoices[0]?.status, 'issued');
  });
});
