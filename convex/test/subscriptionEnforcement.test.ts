/**
 * Subscription enforcement.
 *
 * These tests are the gate behind the plan. Every one of them tries to do
 * something the agency's plan does not pay for and asserts that the backend
 * refuses.
 *
 * The rule being proved is simple: **the plan is checked on the server**. Not
 * because the interface hid the button, and not because the agency is told it
 * cannot — because the mutation refuses, whatever the request says.
 *
 * The other rule matters just as much: **expiry withdraws service, never
 * data**. A lapsed agency keeps every listing, every lease and every landlord
 * record it had. What it loses is the right to add to them.
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';

import { setTestClock } from '../lib/session.js';
import { createProperty, updateProperty } from '../properties.js';
import { inviteMember } from '../memberships.js';
import { createLandlord } from '../crm.js';
import { updateAgencyBranding } from '../agencyAdmin.js';
import { getAccess } from '../subscriptions.js';

import { invoke } from './harness.js';
import {
  SUBSCRIPTION_SUBJECTS,
  createSubscriptionWorld,
  giveSubscription,
  listingInput,
  type SubscriptionWorld,
} from './fixtures.js';

const DAY = 24 * 60 * 60 * 1000;

/** The moment every test starts at. */
const START = 1_700_000_000_000;

/** The Starter plan's allowances. */
const STARTER_LIMITS = {
  maxProperties: 2,
  maxActiveListings: 1,
  maxTeamMembers: 2,
  maxBranches: 1,
  maxLandlords: 1,
  maxViewingsPerMonth: 5,
  maxReportExportsPerMonth: 5,
};

let world: SubscriptionWorld;

beforeEach(() => {
  world = createSubscriptionWorld();
  setTestClock(START);
});

afterEach(() => {
  setTestClock(null);
});

/** Sign in as somebody. */
function as(subject: string): void {
  world.store.signIn(subject);
}

/** A listing input the property mutation accepts. */
function propertyInput(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return listingInput(overrides);
}

/* -------------------------------------------------------------------------- */
/* A healthy subscription                                                        */
/* -------------------------------------------------------------------------- */

describe('an agency on a healthy plan', () => {
  test('may add a listing', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      limits: STARTER_LIMITS,
    });

    await invoke(createProperty, world.ctx, {
      agencyId: world.agencyId,
      input: propertyInput(),
    });

    assert.equal(world.store.all('properties').length, 2);
  });

  test('may work while it is on a trial', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      status: 'trialing',
      limits: STARTER_LIMITS,
      trialEndsAt: START + 14 * DAY,
      currentPeriodEnd: START + 14 * DAY,
    });

    await invoke(createProperty, world.ctx, {
      agencyId: world.agencyId,
      input: propertyInput(),
    });

    assert.equal(world.store.all('properties').length, 2);
  });
});

/* -------------------------------------------------------------------------- */
/* Allowances                                                                    */
/* -------------------------------------------------------------------------- */

describe('the allowances', () => {
  test('an agency at its listing limit may not add another listing', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      limits: STARTER_LIMITS,
    });

    // The fixture holds one listing and the plan allows two, so the second
    // fits and the third does not.
    await invoke(createProperty, world.ctx, {
      agencyId: world.agencyId,
      input: propertyInput({ title: 'Second apartment in Kireka' }),
    });

    await assert.rejects(
      () =>
        invoke(createProperty, world.ctx, {
          agencyId: world.agencyId,
          input: propertyInput({ title: 'Third apartment in Kireka' }),
        }),
      /allows 2 properties/i,
    );

    // The refused listing was not written.
    assert.equal(world.store.all('properties').length, 2);
  });

  test('an agency at its team limit may not hire somebody else', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      limits: STARTER_LIMITS,
    });

    // The owner and the colleague are two people, and Starter allows two.
    await assert.rejects(
      () =>
        invoke(inviteMember, world.ctx, {
          agencyId: world.agencyId,
          input: {
            email: 'newcomer@ntindapartners.test',
            fullName: 'Grace Nakimera',
            agencyRole: 'agent',
          },
        }),
      /allows 2 team members/i,
    );
  });

  test('an unlimited plan may add as many listings as it likes', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.enterprisePlanId,
      planCode: 'enterprise',
      planName: 'Enterprise',
      amount: 1_200_000,
      limits: {
        maxProperties: null,
        maxActiveListings: null,
        maxTeamMembers: null,
        maxBranches: null,
        maxLandlords: null,
        maxViewingsPerMonth: null,
        maxReportExportsPerMonth: null,
      },
    });

    for (let index = 0; index < 5; index += 1) {
      await invoke(createProperty, world.ctx, {
        agencyId: world.agencyId,
        input: propertyInput({ title: `Apartment number ${index}` }),
      });
    }

    assert.equal(world.store.all('properties').length, 6);
  });
});

/* -------------------------------------------------------------------------- */
/* Capabilities                                                                  */
/* -------------------------------------------------------------------------- */

describe('the capabilities', () => {
  test('an agency without landlord management may not record a landlord', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      limits: STARTER_LIMITS,
      capabilities: [],
    });

    await assert.rejects(
      () =>
        invoke(createLandlord, world.ctx, {
          agencyId: world.agencyId,
          input: {
            fullName: 'Josephine Kizito',
            phone: '+256772000111',
          },
        }),
      /not part of your plan/i,
    );

    assert.equal(world.store.all('landlords').length, 0);
  });

  test('an agency with landlord management may record one', async () => {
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
      capabilities: ['landlord-management'],
    });

    await invoke(createLandlord, world.ctx, {
      agencyId: world.agencyId,
      input: {
        fullName: 'Josephine Kizito',
        phone: '+256772000111',
      },
    });

    assert.equal(world.store.all('landlords').length, 1);
  });

  test('an agency without branding may not change its branding', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      limits: STARTER_LIMITS,
      capabilities: [],
    });

    await assert.rejects(
      () =>
        invoke(updateAgencyBranding, world.ctx, {
          agencyId: world.agencyId,
          input: { primaryColour: '#1F6F5C' },
        }),
      /not part of your plan/i,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* A lapsed subscription                                                          */
/* -------------------------------------------------------------------------- */

describe('an agency whose subscription has lapsed', () => {
  test('may not add a listing', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      status: 'expired',
      limits: STARTER_LIMITS,
      currentPeriodStart: START - 60 * DAY,
      currentPeriodEnd: START - 30 * DAY,
    });

    await assert.rejects(
      () =>
        invoke(createProperty, world.ctx, {
          agencyId: world.agencyId,
          input: propertyInput(),
        }),
      /renew to keep working|read-only/i,
    );

    assert.equal(world.store.all('properties').length, 1);
  });

  test('may not hire somebody', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      status: 'expired',
      limits: STARTER_LIMITS,
      currentPeriodStart: START - 60 * DAY,
      currentPeriodEnd: START - 30 * DAY,
    });

    await assert.rejects(
      () =>
        invoke(inviteMember, world.ctx, {
          agencyId: world.agencyId,
          input: {
            email: 'newcomer@ntindapartners.test',
            fullName: 'Grace Nakimera',
            agencyRole: 'agent',
          },
        }),
      /renew to keep working|read-only/i,
    );
  });

  test('may not edit a commercial listing by calling the backend directly', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      status: 'expired',
      limits: STARTER_LIMITS,
      currentPeriodStart: START - 60 * DAY,
      currentPeriodEnd: START - 30 * DAY,
    });

    await assert.rejects(
      () => invoke(updateProperty, world.ctx, {
        propertyId: world.propertyId,
        input: { title: 'Changed after expiry' },
      }),
      /renew to keep working|read-only/i,
    );

    assert.equal((world.store.get(world.propertyId) as { title: string }).title, 'Three bedroom bungalow in Ntinda');
  });

  test('may not record a landlord', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.professionalPlanId,
      planCode: 'professional',
      planName: 'Professional',
      amount: 450_000,
      status: 'expired',
      limits: {
        maxProperties: 50,
        maxActiveListings: 25,
        maxTeamMembers: 10,
        maxBranches: 1,
        maxLandlords: 100,
        maxViewingsPerMonth: 100,
        maxReportExportsPerMonth: 50,
      },
      capabilities: ['landlord-management'],
      currentPeriodStart: START - 60 * DAY,
      currentPeriodEnd: START - 30 * DAY,
    });

    await assert.rejects(
      () =>
        invoke(createLandlord, world.ctx, {
          agencyId: world.agencyId,
          input: {
            fullName: 'Josephine Kizito',
            phone: '+256772000111',
          },
        }),
      /renew to keep working|read-only/i,
    );
  });

  test('may not change its branding', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.professionalPlanId,
      planCode: 'professional',
      planName: 'Professional',
      amount: 450_000,
      status: 'expired',
      limits: {
        maxProperties: 50,
        maxActiveListings: 25,
        maxTeamMembers: 10,
        maxBranches: 1,
        maxLandlords: 100,
        maxViewingsPerMonth: 100,
        maxReportExportsPerMonth: 50,
      },
      capabilities: ['branding'],
      currentPeriodStart: START - 60 * DAY,
      currentPeriodEnd: START - 30 * DAY,
    });

    await assert.rejects(
      () =>
        invoke(updateAgencyBranding, world.ctx, {
          agencyId: world.agencyId,
          input: { primaryColour: '#1F6F5C' },
        }),
      /renew to keep working|read-only/i,
    );
  });

  test('keeps every record it had', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      status: 'expired',
      limits: STARTER_LIMITS,
      currentPeriodStart: START - 60 * DAY,
      currentPeriodEnd: START - 30 * DAY,
    });

    // The listing the fixture created is still there, with all its details.
    const property = world.store.get(world.propertyId) as unknown as Record<string, unknown>;

    assert.ok(property);
    assert.equal(property.title, 'Three bedroom bungalow in Ntinda');
    assert.equal(property.agencyId, world.agencyId);

    // And the membership that the agency had is still there too.
    assert.equal(world.store.all('agencyMemberships').length, 2);
  });

  test('may renew and carry on', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      status: 'expired',
      limits: STARTER_LIMITS,
      currentPeriodStart: START - 60 * DAY,
      currentPeriodEnd: START - 30 * DAY,
    });

    await invoke(createProperty, world.ctx, {
      agencyId: world.agencyId,
      input: propertyInput(),
    }).catch(() => undefined);

    // The renewal is a bill, not a favour: it produces an invoice that has to
    // be paid before the agency is working again.
    const { renew } = await import('../subscriptions.js');

    const invoiceId = await invoke(renew, world.ctx, { agencyId: world.agencyId });

    const invoice = world.store.get(invoiceId) as unknown as Record<string, unknown>;

    assert.equal(invoice.status, 'issued');
    assert.equal(invoice.amount, 150_000);
  });
});

/* -------------------------------------------------------------------------- */
/* The grace period                                                               */
/* -------------------------------------------------------------------------- */

describe('an agency inside its grace period', () => {
  test('may not add a listing, but keeps everything it has', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      status: 'active',
      limits: STARTER_LIMITS,
      currentPeriodStart: START - 30 * DAY,
      currentPeriodEnd: START - DAY,
    });

    // The period ran out yesterday; the grace period runs for seven days.
    setTestClock(START);

    await assert.rejects(
      () =>
        invoke(createProperty, world.ctx, {
          agencyId: world.agencyId,
          input: propertyInput(),
        }),
      /grace period|renew to keep working/i,
    );

    assert.equal(world.store.all('properties').length, 1);
  });
});

/* -------------------------------------------------------------------------- */
/* An agency with no plan at all                                                  */
/* -------------------------------------------------------------------------- */

describe('an agency with no plan', () => {
  test('may not add a listing', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    await assert.rejects(
      () =>
        invoke(createProperty, world.ctx, {
          agencyId: world.agencyId,
          input: propertyInput(),
        }),
      /choose a plan/i,
    );
  });

  test('keeps every record it had', async () => {
    as(SUBSCRIPTION_SUBJECTS.owner);

    assert.equal(world.store.all('properties').length, 1);
  });
});

/* -------------------------------------------------------------------------- */
/* Telling the agency that it is read-only                                       */
/* -------------------------------------------------------------------------- */

describe('asking what the agency may do', () => {
  test('an ordinary member may read it, not only the owner', async () => {
    // The colleague is an agent. They cannot change the billing, but they can
    // see that the agency has stopped accepting changes — otherwise a screen
    // that refuses a save reads as a broken screen.
    as(SUBSCRIPTION_SUBJECTS.colleague);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      limits: STARTER_LIMITS,
    });

    const access = await invoke(getAccess, world.ctx, { agencyId: world.agencyId });

    assert.equal(access.canWrite, true);
    assert.equal(access.status, 'active');
    assert.equal(access.planCode, 'starter');
  });

  test('an expired agency is told it is read-only, and keeps its records', async () => {
    as(SUBSCRIPTION_SUBJECTS.colleague);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      limits: STARTER_LIMITS,
      currentPeriodStart: START - 60 * DAY,
      currentPeriodEnd: START - 30 * DAY,
    });

    setTestClock(START);

    const access = await invoke(getAccess, world.ctx, { agencyId: world.agencyId });

    assert.equal(access.canWrite, false);
    assert.equal(access.canRead, true);
    assert.equal(access.status, 'expired');

    // Nothing was deleted to get here.
    assert.equal(world.store.all('properties').length, 1);
  });

  test('an agency with no plan is told why it cannot write', async () => {
    as(SUBSCRIPTION_SUBJECTS.colleague);

    const access = await invoke(getAccess, world.ctx, { agencyId: world.agencyId });

    assert.equal(access.canWrite, false);
    assert.equal(access.canRead, true);
    assert.equal(access.reason, 'no-subscription');
  });

  test('it does not expose what the subscription costs', async () => {
    as(SUBSCRIPTION_SUBJECTS.colleague);

    giveSubscription(world, {
      planId: world.starterPlanId,
      planCode: 'starter',
      planName: 'Starter',
      limits: STARTER_LIMITS,
    });

    const access = await invoke(getAccess, world.ctx, { agencyId: world.agencyId });

    // The money is the owner's business. The access answer says what the
    // agency may do, never what it is paying.
    assert.equal('amount' in access, false);
    assert.equal('currency' in access, false);
    assert.equal('invoices' in access, false);
  });
});
