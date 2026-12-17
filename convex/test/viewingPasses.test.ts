/**
 * The multi-property viewing pass system.
 *
 * These tests are about the promises the pass makes:
 *
 *  1. only a verified payment issues credits;
 *  2. one payment issues credits exactly once;
 *  3. one credit authorises one eligible viewing;
 *  4. booking reserves a credit;
 *  5. a completed viewing consumes it;
 *  6. an eligible cancellation releases it;
 *  7. an expired pass cannot be used for a new booking;
 *  8. the customer can see what is left;
 *  9. every movement is recorded;
 * 10. and the credits cannot be edited from the outside.
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';

import {
  cancelViewing,
  completeViewing,
  reserveViewing,
  rescheduleViewing,
} from '../passBookings.js';
import { buildSandboxCallback } from '../lib/payments/sandbox.js';
import { handleProviderCallback, initiatePayment } from '../payments.js';
import { refundPass } from '../passPayments.js';
import { listCatalogue, listPackages, createPackage, updatePackage } from '../viewingPackages.js';
import { listLedger, myWallet, verifyLedger, expireEntitlements } from '../passWallet.js';
import { registerInternalFunctions } from './fixtures.js';
import { createTestContext, createTestStore, invoke } from './harness.js';
import type { ConvexTestStore, TestContext } from './harness.js';
import { asId, type Id } from '../lib/types.js';

/* -------------------------------------------------------------------------- */
/* The world                                                                    */
/* -------------------------------------------------------------------------- */

/** The identities the tests sign in as. */
const SUBJECT = {
  /** The owner of the selling agency. */
  owner: 'auth|pass-owner',
  /** The customer who buys a pass. */
  customer: 'auth|pass-customer',
  /** An agent of an agency with nothing to do with the seller. */
  rival: 'auth|pass-rival',
  /** An administrator of the platform itself. */
  platform: 'auth|pass-platform',
};

interface PassWorld {
  store: ConvexTestStore;
  ctx: TestContext;
  /** The agency that sells the pass. */
  agencyId: Id<'agencies'>;
  /** An agency whose listings the pass may reach. */
  partnerAgencyId: Id<'agencies'>;
  /** An agency that has nothing to do with the seller. */
  rivalAgencyId: Id<'agencies'>;
  ownerId: Id<'users'>;
  customerId: Id<'users'>;
  /** A listing owned by the selling agency. */
  propertyId: Id<'properties'>;
  /** A second listing owned by the selling agency. */
  otherPropertyId: Id<'properties'>;
  /** A listing owned by the participating agency. */
  partnerPropertyId: Id<'properties'>;
  /** A listing owned by the rival agency. */
  rivalPropertyId: Id<'properties'>;
}

const TIMESTAMP = 1700000000000;
const SANDBOX_SECRET = 'viewing-pass-test-sandbox-secret';

let world: PassWorld;

beforeEach(() => {
  process.env.PAYMENT_SANDBOX_SECRET = SANDBOX_SECRET;

  const store = createTestStore();
  registerInternalFunctions(store);
  const ctx = createTestContext(store);

  const agencyId = store.insert('agencies', {
    name: 'Nakasero Property Group',
    slug: 'nakasero-property-group',
    contactEmail: 'hello@nakaseroproperties.test',
    contactPhone: '+256772000001',
    isVerified: true,
    isActive: true,
    commissionRate: 5,
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
  });

  const partnerAgencyId = store.insert('agencies', {
    name: 'Entebbe Estates',
    slug: 'entebbe-estates',
    contactEmail: 'hello@entebbeestates.test',
    contactPhone: '+256772000002',
    isVerified: true,
    isActive: true,
    commissionRate: 5,
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
  });

  const rivalAgencyId = store.insert('agencies', {
    name: 'Jinja Landlords',
    slug: 'jinja-landlords',
    contactEmail: 'hello@jinjalandlords.test',
    contactPhone: '+256772000003',
    isVerified: true,
    isActive: true,
    commissionRate: 5,
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
  });

  const ownerId = store.insert('users', {
    email: 'owner@nakaseroproperties.test',
    phone: '+256772100001',
    fullName: 'Brian Kalyango',
    role: 'agency-owner',
    isVerified: true,
    isSuspended: false,
    kycStatus: 'verified',
    authSubject: SUBJECT.owner,
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
  });

  const customerId = store.insert('users', {
    email: 'rita.kato@example.test',
    phone: '+256772100040',
    fullName: 'Rita Kato',
    role: 'customer',
    isVerified: true,
    isSuspended: false,
    kycStatus: 'verified',
    authSubject: SUBJECT.customer,
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
  });

  const rivalId = store.insert('users', {
    email: 'agent@jinjalandlords.test',
    phone: '+256772100041',
    fullName: 'Sarah Namboo',
    role: 'agent',
    isVerified: true,
    isSuspended: false,
    kycStatus: 'verified',
    authSubject: SUBJECT.rival,
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
  });

  const platformId = store.insert('users', {
    email: 'admin@webinfo-net.test',
    phone: '+256772100042',
    fullName: 'Ada Namutebi',
    role: 'platform-admin',
    isVerified: true,
    isSuspended: false,
    kycStatus: 'verified',
    authSubject: SUBJECT.platform,
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
  });

  assert.ok(platformId);

  store.insert('agentProfiles', {
    userId: ownerId,
    agencyId,
    slug: 'brian-kalyango',
    roles: ['agency-owner'],
    canManageListings: true,
    canManageTeam: true,
    isActive: true,
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
  });

  store.insert('agentProfiles', {
    userId: rivalId,
    agencyId: rivalAgencyId,
    slug: 'sarah-namboo',
    roles: ['agent'],
    canManageListings: false,
    canManageTeam: false,
    isActive: true,
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
  });

  // The membership is the authorisation record.
  store.insert('agencyMemberships', {
    userId: ownerId,
    agencyId,
    agencyRole: 'agency-owner',
    scope: 'agency',
    canManageListings: true,
    canManageTeam: true,
    isActive: true,
    joinedAt: TIMESTAMP,
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
  });

  store.insert('agencyMemberships', {
    userId: rivalId,
    agencyId: rivalAgencyId,
    agencyRole: 'agent',
    scope: 'agency',
    canManageListings: false,
    canManageTeam: false,
    isActive: true,
    joinedAt: TIMESTAMP,
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
  });

  const makeProperty = (
    owningAgencyId: Id<'agencies'>,
    agentId: Id<'users'>,
    title: string,
  ): Id<'properties'> =>
    store.insert('properties', {
      agencyId: owningAgencyId,
      agentId,
      title,
      description: 'A well kept family home with a mature garden and secure parking.',
      propertyType: 'house',
      transactionType: 'rent',
      status: 'published',
      rentAmount: 1_500_000,
      currency: 'UGX',
      paymentPeriod: 'monthly',
      negotiability: 'negotiable',
      bedrooms: 3,
      bathrooms: 2,
      sizeSqm: 180,
      parkingSpaces: 2,
      furnishing: 'semi-furnished',
      district: 'Kampala',
      city: 'Kampala',
      area: 'Ntinda',
      availabilityStatus: 'available-now',
      amenities: ['water', 'electricity'],
      imageUrls: [],
      videoUrls: [],
      viewCount: 0,
      inquiryCount: 0,
      favoriteCount: 0,
      isFeatured: false,
      isVerified: true,
      verificationStatus: 'verified',
      isArchived: false,
      publishedAt: TIMESTAMP,
      createdAt: TIMESTAMP,
      updatedAt: TIMESTAMP,
    });

  const propertyId = makeProperty(agencyId, ownerId, 'Nakasero bungalow in Ntinda');
  const otherPropertyId = makeProperty(agencyId, ownerId, 'Nakasero bungalow in Bugolobi');
  const partnerPropertyId = makeProperty(partnerAgencyId, ownerId, 'Entebbe villa in Kajjansi');
  const rivalPropertyId = makeProperty(rivalAgencyId, rivalId, 'Jinja bungalow in Bugolobi');

  world = {
    store,
    ctx,
    agencyId,
    partnerAgencyId,
    rivalAgencyId,
    ownerId,
    customerId,
    propertyId,
    otherPropertyId,
    partnerPropertyId,
    rivalPropertyId,
  };
});

afterEach(() => {
  delete process.env.PAYMENT_SANDBOX_SECRET;
});

/** Sign in as somebody. */
function as(subject: string): void {
  world.store.signIn(subject);
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                      */
/* -------------------------------------------------------------------------- */

/** A complete package, as an administrator would configure it. */
function packageInput(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    packageType: 'three-property',
    scope: 'agency',
    name: 'Three-property pass',
    description: 'See three homes with one payment.',
    price: 150_000,
    currency: 'UGX',
    credits: 3,
    validityDays: 60,
    cancellationPolicy: 'Free cancellation up to 24 hours before the viewing.',
    reschedulingPolicy: 'You may move your viewing once, free of charge.',
    refundPolicy: 'Unused credits are refunded in full.',
    isActive: true,
    isPublished: true,
    ...overrides,
  };
}

/** Create a package as the owner of the selling agency. */
async function makePackage(
  overrides: Record<string, unknown> = {},
): Promise<Id<'viewingPackages'>> {
  as(SUBJECT.owner);

  return await invoke(createPackage, world.ctx, {
    agencyId: world.agencyId,
    input: packageInput(overrides),
  });
}

/** Buy a pass and settle it, returning the entitlement it granted. */
async function buyPass(
  packageId: Id<'viewingPackages'>,
  reference = `pay-${packageId}-001`,
  amount = 150_000,
): Promise<Id<'passEntitlements'>> {
  const prevMode = process.env.PAYMENT_GATEWAY_MODE;
  process.env.PAYMENT_GATEWAY_MODE = 'sandbox';
  as(SUBJECT.customer);

  const payment = await invoke(initiatePayment, world.ctx, {
    input: {
      purpose: 'viewing-pass',
      provider: 'mtn-momo',
      method: 'mobile-money',
      relatedId: packageId,
      amount,
      currency: 'UGX',
      idempotencyKey: reference,
    },
  });

  const callback = await buildSandboxCallback({
    provider: 'mtn-momo',
    reference: payment.reference,
    status: 'succeeded',
    amount,
    currency: 'UGX',
  });

  const verified = await invoke(handleProviderCallback, world.ctx, {
    provider: 'mtn-momo',
    rawBody: callback.rawBody,
    headers: callback.headers,
  });

  if (prevMode === undefined) delete process.env.PAYMENT_GATEWAY_MODE;
  else process.env.PAYMENT_GATEWAY_MODE = prevMode;

  return asId<'passEntitlements'>(verified.entitlementId!);
}

/** Book a viewing with a credit. */
async function book(
  entitlementId: Id<'passEntitlements'>,
  propertyId: Id<'properties'>,
  requestId: string,
): Promise<{ id: Id<'viewingBookings'>; creditState: string; status: string }> {
  as(SUBJECT.customer);

  const booking = await invoke(reserveViewing, world.ctx, {
    input: {
      propertyId,
      entitlementId,
      scheduledFor: Date.now() + 86_400_000,
      slot: 'morning',
      requestId,
    },
  });

  return { ...booking, id: asId<'viewingBookings'>(booking.id) };
}

/** The entitlement document, read straight from the store. */
function entitlement(id: Id<'passEntitlements'>) {
  const document = world.store.get(id);

  assert.ok(document, 'the entitlement should exist');

  return {
    creditsTotal: document.creditsTotal as number,
    creditsReserved: document.creditsReserved as number,
    creditsConsumed: document.creditsConsumed as number,
    status: document.status as string,
    expiresAt: document.expiresAt as number,
  };
}

/* -------------------------------------------------------------------------- */
/* Configuring the catalogue                                                    */
/* -------------------------------------------------------------------------- */

describe('configuring a package', () => {
  test('an administrator configures every part of the offer', async () => {
    as(SUBJECT.owner);

    const packageId = await invoke(createPackage, world.ctx, {
      agencyId: world.agencyId,
      input: packageInput({
        packageType: 'promotional',
        scope: 'participating',
        name: 'Launch offer',
        promoLabel: 'Launch week',
        participatingAgencyIds: [world.partnerAgencyId],
        eligiblePropertyIds: [world.propertyId],
      }),
    });

    const packages = await invoke(listPackages, world.ctx, { agencyId: world.agencyId });
    const created = packages.find((item) => item.id === packageId);

    assert.ok(created, 'the package should be listed for its agency');
    assert.equal(created.name, 'Launch offer');
    assert.equal(created.packageType, 'promotional');
    assert.equal(created.price, 150_000);
    assert.equal(created.credits, 3);
    assert.equal(created.validityDays, 60);
    assert.equal(
      created.cancellationPolicy,
      'Free cancellation up to 24 hours before the viewing.',
    );
    assert.equal(created.reschedulingPolicy, 'You may move your viewing once, free of charge.');
    assert.equal(created.refundPolicy, 'Unused credits are refunded in full.');
    assert.deepEqual(created.participatingAgencyIds, [world.partnerAgencyId]);
    assert.deepEqual(created.eligiblePropertyIds, [world.propertyId]);
    assert.equal(created.promoLabel, 'Launch week');
  });

  test('the price and the number of credits come from the configuration', async () => {
    // A package whose kind says "five-property" but which grants seven
    // credits at a price nobody hard-coded.
    const packageId = await makePackage({
      packageType: 'five-property',
      name: 'Seven-viewing pass',
      credits: 7,
      price: 875_000,
    });

    const entitlementId = await buyPass(packageId, 'pay-seven-001', 875_000);
    const pass = entitlement(entitlementId);

    assert.equal(pass.creditsTotal, 7);

    as(SUBJECT.customer);
    const wallet = await invoke(myWallet, world.ctx, {});

    assert.equal(wallet.totalCredits, 7);
    assert.equal(wallet.availableCredits, 7);
  });

  test('an administrator changes a package', async () => {
    const packageId = await makePackage();

    as(SUBJECT.owner);
    await invoke(updatePackage, world.ctx, {
      packageId,
      input: { credits: 5, price: 200_000, validityDays: 90 },
    });

    const packages = await invoke(listPackages, world.ctx, { agencyId: world.agencyId });
    const updated = packages.find((item) => item.id === packageId);

    assert.equal(updated?.credits, 5);
    assert.equal(updated?.price, 200_000);
    assert.equal(updated?.validityDays, 90);
  });

  test('an agent of another agency cannot configure a package', async () => {
    as(SUBJECT.rival);

    await assert.rejects(
      () =>
        invoke(createPackage, world.ctx, {
          agencyId: world.agencyId,
          input: packageInput(),
        }),
      /not authorised|permission|forbidden/i,
    );
  });

  test('a participating package has to name the agencies it reaches', async () => {
    as(SUBJECT.owner);

    await assert.rejects(
      () =>
        invoke(createPackage, world.ctx, {
          agencyId: world.agencyId,
          input: packageInput({ scope: 'participating', participatingAgencyIds: [] }),
        }),
      /participating agency/i,
    );
  });

  test('platform staff need an agency membership to create a platform-wide package', async () => {
    as(SUBJECT.owner);

    await assert.rejects(
      () =>
        invoke(createPackage, world.ctx, {
          agencyId: world.agencyId,
          input: packageInput({ scope: 'platform-wide' }),
        }),
      /permission|forbidden/i,
    );

    // Platform staff still need an active membership for agency-scoped writes.
    as(SUBJECT.platform);
    await assert.rejects(
      () =>
        invoke(createPackage, world.ctx, {
          agencyId: world.agencyId,
          input: packageInput({ scope: 'platform-wide', packageType: 'platform-wide' }),
        }),
      /permission|forbidden/i,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Paying for a pass                                                            */
/* -------------------------------------------------------------------------- */

describe('paying for a pass', () => {
  test('a purchase on its own issues no credits', async () => {
    const packageId = await makePackage();

    const prevMode = process.env.PAYMENT_GATEWAY_MODE;
    process.env.PAYMENT_GATEWAY_MODE = 'sandbox';
    as(SUBJECT.customer);
    const payment = await invoke(initiatePayment, world.ctx, {
      input: {
        purpose: 'viewing-pass',
        provider: 'mtn-momo',
        method: 'mobile-money',
        relatedId: packageId,
        amount: 150_000,
        currency: 'UGX',
        idempotencyKey: 'pay-pending-001',
      },
    });
    if (prevMode === undefined) delete process.env.PAYMENT_GATEWAY_MODE;
    else process.env.PAYMENT_GATEWAY_MODE = prevMode;

    assert.equal(payment.status, 'processing');

    const wallet = await invoke(myWallet, world.ctx, {});
    assert.equal(wallet.totalCredits, 0);
    assert.equal(wallet.passCount, 0);
  });

  test('a verified payment issues the credits', async () => {
    const packageId = await makePackage();
    const entitlementId = await buyPass(packageId, 'pay-verified-001');

    const pass = entitlement(entitlementId);
    assert.equal(pass.creditsTotal, 3);
    assert.equal(pass.creditsReserved, 0);
    assert.equal(pass.creditsConsumed, 0);

    as(SUBJECT.customer);
    const wallet = await invoke(myWallet, world.ctx, {});
    assert.equal(wallet.availableCredits, 3);
    assert.equal(wallet.status, 'active');
  });

  test('a failed payment issues no credits', async () => {
    const packageId = await makePackage();

    const prevMode = process.env.PAYMENT_GATEWAY_MODE;
    process.env.PAYMENT_GATEWAY_MODE = 'sandbox';
    as(SUBJECT.customer);
    const payment = await invoke(initiatePayment, world.ctx, {
      input: {
        purpose: 'viewing-pass',
        provider: 'mtn-momo',
        method: 'mobile-money',
        relatedId: packageId,
        amount: 150_000,
        currency: 'UGX',
        idempotencyKey: 'pay-failed-001',
      },
    });

    const failedCb = await buildSandboxCallback({
      provider: 'mtn-momo',
      reference: payment.reference,
      status: 'failed',
      amount: 150_000,
      currency: 'UGX',
    });
    await invoke(handleProviderCallback, world.ctx, {
      provider: 'mtn-momo',
      rawBody: failedCb.rawBody,
      headers: failedCb.headers,
    });

    // A failed payment stays failed, and settling it afterwards changes nothing.
    const lateCb = await buildSandboxCallback({
      provider: 'mtn-momo',
      reference: payment.reference,
      status: 'succeeded',
      amount: 150_000,
      currency: 'UGX',
    });
    const lateOutcome = await invoke(handleProviderCallback, world.ctx, {
      provider: 'mtn-momo',
      rawBody: lateCb.rawBody,
      headers: lateCb.headers,
    });
    assert.equal(lateOutcome.accepted, false);

    if (prevMode === undefined) delete process.env.PAYMENT_GATEWAY_MODE;
    else process.env.PAYMENT_GATEWAY_MODE = prevMode;

    as(SUBJECT.customer);
    const wallet = await invoke(myWallet, world.ctx, {});
    assert.equal(wallet.totalCredits, 0);
    assert.equal(wallet.passCount, 0);
  });

  test('one payment issues credits exactly once', async () => {
    const packageId = await makePackage();

    const prevMode = process.env.PAYMENT_GATEWAY_MODE;
    process.env.PAYMENT_GATEWAY_MODE = 'sandbox';
    as(SUBJECT.customer);
    const payment = await invoke(initiatePayment, world.ctx, {
      input: {
        purpose: 'viewing-pass',
        provider: 'mtn-momo',
        method: 'mobile-money',
        relatedId: packageId,
        amount: 150_000,
        currency: 'UGX',
        idempotencyKey: 'pay-once-001',
      },
    });

    const cb = await buildSandboxCallback({
      provider: 'mtn-momo',
      reference: payment.reference,
      status: 'succeeded',
      amount: 150_000,
      currency: 'UGX',
    });

    const first = await invoke(handleProviderCallback, world.ctx, {
      provider: 'mtn-momo',
      rawBody: cb.rawBody,
      headers: cb.headers,
    });
    const second = await invoke(handleProviderCallback, world.ctx, {
      provider: 'mtn-momo',
      rawBody: cb.rawBody,
      headers: cb.headers,
    });

    if (prevMode === undefined) delete process.env.PAYMENT_GATEWAY_MODE;
    else process.env.PAYMENT_GATEWAY_MODE = prevMode;

    assert.equal(first.accepted, true);
    assert.equal(second.duplicate, true);

    // One pass, not two.
    as(SUBJECT.customer);
    const wallet = await invoke(myWallet, world.ctx, {});
    assert.equal(wallet.passCount, 1);
    assert.equal(wallet.totalCredits, 3);
  });

  test('the same reference bought twice is one payment', async () => {
    const packageId = await makePackage();

    const prevMode = process.env.PAYMENT_GATEWAY_MODE;
    process.env.PAYMENT_GATEWAY_MODE = 'sandbox';
    as(SUBJECT.customer);

    const input = {
      purpose: 'viewing-pass',
      provider: 'mtn-momo',
      method: 'mobile-money',
      relatedId: packageId,
      amount: 150_000,
      currency: 'UGX',
      idempotencyKey: 'pay-twice-001',
    };

    const first = await invoke(initiatePayment, world.ctx, { input });
    const second = await invoke(initiatePayment, world.ctx, { input });

    if (prevMode === undefined) delete process.env.PAYMENT_GATEWAY_MODE;
    else process.env.PAYMENT_GATEWAY_MODE = prevMode;

    assert.equal(second.id, first.id);
    assert.equal(second.reference, first.reference);
  });

  test('a payment for the wrong amount issues no credits', async () => {
    const packageId = await makePackage();

    const prevMode = process.env.PAYMENT_GATEWAY_MODE;
    process.env.PAYMENT_GATEWAY_MODE = 'sandbox';
    as(SUBJECT.customer);
    const payment = await invoke(initiatePayment, world.ctx, {
      input: {
        purpose: 'viewing-pass',
        provider: 'mtn-momo',
        method: 'mobile-money',
        relatedId: packageId,
        amount: 150_000,
        currency: 'UGX',
        idempotencyKey: 'pay-short-001',
      },
    });

    const cb = await buildSandboxCallback({
      provider: 'mtn-momo',
      reference: payment.reference,
      status: 'succeeded',
      amount: 20_000,
      currency: 'UGX',
    });

    const outcome = await invoke(handleProviderCallback, world.ctx, {
      provider: 'mtn-momo',
      rawBody: cb.rawBody,
      headers: cb.headers,
    });
    assert.equal(outcome.accepted, false);

    if (prevMode === undefined) delete process.env.PAYMENT_GATEWAY_MODE;
    else process.env.PAYMENT_GATEWAY_MODE = prevMode;

    as(SUBJECT.customer);
    const wallet = await invoke(myWallet, world.ctx, {});
    assert.equal(wallet.totalCredits, 0);
  });
});

/* -------------------------------------------------------------------------- */
/* Booking a viewing                                                            */
/* -------------------------------------------------------------------------- */

describe('booking a viewing', () => {
  test('booking reserves a credit', async () => {
    const packageId = await makePackage();
    const entitlementId = await buyPass(packageId, 'pay-book-001');

    await book(entitlementId, world.propertyId, 'request-book-001');

    const pass = entitlement(entitlementId);
    assert.equal(pass.creditsTotal, 3);
    assert.equal(pass.creditsReserved, 1);
    assert.equal(pass.creditsConsumed, 0);

    as(SUBJECT.customer);
    const wallet = await invoke(myWallet, world.ctx, {});
    assert.equal(wallet.availableCredits, 2);
    assert.equal(wallet.reservedCredits, 1);
    assert.equal(wallet.consumedCredits, 0);
  });

  test('a completed viewing consumes the credit', async () => {
    const packageId = await makePackage();
    const entitlementId = await buyPass(packageId, 'pay-complete-001');

    const booking = await book(entitlementId, world.propertyId, 'request-complete-001');

    as(SUBJECT.owner);
    const completed = await invoke(completeViewing, world.ctx, { bookingId: booking.id });

    assert.equal(completed.creditState, 'consumed');
    assert.equal(completed.status, 'completed');

    const pass = entitlement(entitlementId);
    assert.equal(pass.creditsReserved, 0);
    assert.equal(pass.creditsConsumed, 1);

    as(SUBJECT.customer);
    const wallet = await invoke(myWallet, world.ctx, {});
    assert.equal(wallet.availableCredits, 2);
    assert.equal(wallet.reservedCredits, 0);
    assert.equal(wallet.consumedCredits, 1);
  });

  test('cancelling a booking gives the credit back', async () => {
    const packageId = await makePackage();
    const entitlementId = await buyPass(packageId, 'pay-cancel-001');

    const booking = await book(entitlementId, world.propertyId, 'request-cancel-001');

    as(SUBJECT.customer);
    const cancelled = await invoke(cancelViewing, world.ctx, {
      input: { bookingId: booking.id, reason: 'Something came up.' },
    });

    assert.equal(cancelled.creditState, 'released');
    assert.equal(cancelled.status, 'cancelled');

    const pass = entitlement(entitlementId);
    assert.equal(pass.creditsReserved, 0);
    assert.equal(pass.creditsConsumed, 0);

    as(SUBJECT.customer);
    const wallet = await invoke(myWallet, world.ctx, {});
    assert.equal(wallet.availableCredits, 3);
    assert.equal(wallet.reservedCredits, 0);
  });

  test('a viewing that has happened cannot be cancelled', async () => {
    const packageId = await makePackage();
    const entitlementId = await buyPass(packageId, 'pay-late-cancel-001');

    const booking = await book(entitlementId, world.propertyId, 'request-late-cancel-001');

    as(SUBJECT.owner);
    await invoke(completeViewing, world.ctx, { bookingId: booking.id });

    as(SUBJECT.customer);
    await assert.rejects(
      () => invoke(cancelViewing, world.ctx, { input: { bookingId: booking.id } }),
      /already happened|cannot be cancelled/i,
    );
  });

  test('rescheduling keeps the credit reserved', async () => {
    const packageId = await makePackage();
    const entitlementId = await buyPass(packageId, 'pay-reschedule-001');

    const booking = await book(entitlementId, world.propertyId, 'request-reschedule-001');

    as(SUBJECT.customer);
    const moved = await invoke(rescheduleViewing, world.ctx, {
      input: {
        bookingId: booking.id,
        scheduledFor: Date.now() + 172_800_000,
        slot: 'afternoon',
      },
    });

    assert.equal(moved.slot, 'afternoon');
    assert.equal(moved.creditState, 'reserved');

    const pass = entitlement(entitlementId);
    assert.equal(pass.creditsReserved, 1);
    assert.equal(pass.creditsConsumed, 0);
  });

  test('the same request twice is one booking and one credit', async () => {
    const packageId = await makePackage();
    const entitlementId = await buyPass(packageId, 'pay-duplicate-001');

    const first = await book(entitlementId, world.propertyId, 'request-duplicate-001');
    const second = await book(entitlementId, world.propertyId, 'request-duplicate-001');

    assert.equal(second.id, first.id);

    const pass = entitlement(entitlementId);
    assert.equal(pass.creditsReserved, 1);
    assert.equal(pass.creditsConsumed, 0);
    assert.equal(pass.creditsTotal, 3);
  });

  test('two bookings at once cannot take the last credit twice', async () => {
    const packageId = await makePackage({ credits: 1 });
    const entitlementId = await buyPass(packageId, 'pay-race-001', 150_000);

    const attempts = await Promise.allSettled([
      book(entitlementId, world.propertyId, 'request-race-001'),
      book(entitlementId, world.propertyId, 'request-race-002'),
    ]);

    const fulfilled = attempts.filter((attempt) => attempt.status === 'fulfilled');
    const rejected = attempts.filter((attempt) => attempt.status === 'rejected');

    assert.equal(fulfilled.length, 1, 'exactly one booking may take the last credit');
    assert.equal(rejected.length, 1, 'the other booking must be refused');

    const pass = entitlement(entitlementId);
    assert.equal(pass.creditsReserved, 1, 'the credit is reserved once');
    assert.equal(pass.creditsConsumed, 0);
    assert.equal(pass.creditsTotal, 1, 'the pass is not over-allocated');
  });

  test('a booking beyond the credits is refused', async () => {
    const packageId = await makePackage({ credits: 1 });
    const entitlementId = await buyPass(packageId, 'pay-no-credits-001');

    await book(entitlementId, world.propertyId, 'request-no-credits-001');

    await assert.rejects(
      () => book(entitlementId, world.propertyId, 'request-no-credits-002'),
      /no viewing credits|credits/i,
    );
  });

  test('a pass cannot be used for another customer’s booking', async () => {
    const packageId = await makePackage();
    const entitlementId = await buyPass(packageId, 'pay-owner-001');

    // The rival signs in and tries to spend somebody else's pass.
    as(SUBJECT.rival);

    await assert.rejects(
      () =>
        invoke(reserveViewing, world.ctx, {
          input: {
            propertyId: world.propertyId,
            entitlementId,
            scheduledFor: Date.now() + 86_400_000,
            slot: 'morning',
            requestId: 'request-not-mine-001',
          },
        }),
      /belongs to another account/i,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Which listings a pass reaches                                                 */
/* -------------------------------------------------------------------------- */

describe('which listings a pass reaches', () => {
  test('an agency-only pass does not reach another agency’s listing', async () => {
    const packageId = await makePackage({ scope: 'agency' });
    const entitlementId = await buyPass(packageId, 'pay-scope-001');

    await assert.rejects(
      () => book(entitlementId, world.rivalPropertyId, 'request-scope-001'),
      /outside the agencies|not included/i,
    );
  });

  test('a participating pass reaches the agencies it names', async () => {
    const packageId = await makePackage({
      scope: 'participating',
      participatingAgencyIds: [world.partnerAgencyId],
    });
    const entitlementId = await buyPass(packageId, 'pay-partner-001');

    const booking = await book(entitlementId, world.partnerPropertyId, 'request-partner-001');
    assert.equal(booking.creditState, 'reserved');
  });

  test('a pass that lists its properties reaches only those', async () => {
    const packageId = await makePackage({
      scope: 'agency',
      eligiblePropertyIds: [world.propertyId],
    });
    const entitlementId = await buyPass(packageId, 'pay-eligible-001');

    // The listed listing is fine.
    await book(entitlementId, world.propertyId, 'request-eligible-001');

    // Another listing of the same agency is not.
    await assert.rejects(
      () => book(entitlementId, world.otherPropertyId, 'request-not-eligible-001'),
      /not included/i,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Expiry                                                                       */
/* -------------------------------------------------------------------------- */

describe('expiry', () => {
  test('an expired pass cannot be used for a new booking', async () => {
    const packageId = await makePackage();
    const entitlementId = await buyPass(packageId, 'pay-expiry-001');

    // Move the pass into the past.
    world.store.patch(entitlementId, { expiresAt: Date.now() - 1000 });

    await assert.rejects(
      () => book(entitlementId, world.propertyId, 'request-expired-001'),
      /expired/i,
    );
  });

  test('the unused credits of an expired pass are recorded as expired', async () => {
    const packageId = await makePackage();
    const entitlementId = await buyPass(packageId, 'pay-expiry-002');

    world.store.patch(entitlementId, { expiresAt: Date.now() - 1000 });

    // Settling the expiry is its own successful operation: a booking that is
    // refused because the pass has expired cannot settle it, because a
    // mutation that throws loses everything it wrote.
    as(SUBJECT.customer);
    const settled = await invoke(expireEntitlements, world.ctx, { entitlementId });

    assert.equal(settled.expired, 1);

    const pass = entitlement(entitlementId);
    assert.equal(pass.status, 'expired');
    assert.equal(pass.creditsTotal, 0, 'the unused credits are gone');

    as(SUBJECT.owner);
    const ledger = await invoke(listLedger, world.ctx, { entitlementId });

    const expiry = ledger.find((entry) => entry.reason === 'expire');
    assert.ok(expiry, 'the expiry is recorded on the ledger');
    assert.equal(expiry.availableDelta, -3);
    assert.equal(expiry.availableAfter, 0);
  });

  test('a credit returned after the pass expired is written off too', async () => {
    const packageId = await makePackage({ credits: 2 });
    const entitlementId = await buyPass(packageId, 'pay-expiry-004');

    const booking = await book(entitlementId, world.propertyId, 'request-expiry-004');

    // The pass runs out of time while a viewing is still booked.
    world.store.patch(entitlementId, { expiresAt: Date.now() - 1000 });

    // Cancelling gives the reserved credit back — but the pass has expired,
    // so that credit is no longer usable either.
    as(SUBJECT.customer);
    await invoke(cancelViewing, world.ctx, { input: { bookingId: booking.id } });

    as(SUBJECT.customer);
    const settled = await invoke(expireEntitlements, world.ctx, { entitlementId });

    assert.equal(settled.expired, 1);

    const pass = entitlement(entitlementId);
    assert.equal(pass.creditsTotal, 0, 'the returned credit is written off as well');
    assert.equal(pass.creditsReserved, 0);
    assert.equal(pass.status, 'expired');
  });

  test('the wallet shows an expired pass as expired', async () => {
    const packageId = await makePackage();
    const entitlementId = await buyPass(packageId, 'pay-expiry-003');

    world.store.patch(entitlementId, { expiresAt: Date.now() - 1000 });

    as(SUBJECT.customer);
    const wallet = await invoke(myWallet, world.ctx, {});

    const pass = wallet.passes.find((item) => item.id === entitlementId);
    assert.equal(pass?.effectiveStatus, 'expired');
    assert.equal(pass?.daysRemaining, 0);
  });
});

/* -------------------------------------------------------------------------- */
/* The ledger                                                                   */
/* -------------------------------------------------------------------------- */

describe('the credit ledger', () => {
  test('every movement is recorded', async () => {
    const packageId = await makePackage();
    const entitlementId = await buyPass(packageId, 'pay-ledger-001');

    const booking = await book(entitlementId, world.propertyId, 'request-ledger-001');

    as(SUBJECT.owner);
    await invoke(completeViewing, world.ctx, { bookingId: booking.id });

    as(SUBJECT.customer);
    const ledger = await invoke(listLedger, world.ctx, { entitlementId });

    assert.deepEqual(
      ledger.map((entry) => entry.reason),
      ['issue', 'reserve', 'consume'],
    );

    // The ledger re-derives the balance.
    as(SUBJECT.owner);
    const audit = await invoke(verifyLedger, world.ctx, { entitlementId });

    assert.equal(audit.matches, true);
    assert.equal(audit.derived.total, 3);
    assert.equal(audit.derived.reserved, 0);
    assert.equal(audit.derived.consumed, 1);
    assert.equal(audit.available, 2);
  });

  test('a cancellation is recorded as a release', async () => {
    const packageId = await makePackage();
    const entitlementId = await buyPass(packageId, 'pay-ledger-002');

    const booking = await book(entitlementId, world.propertyId, 'request-ledger-002');

    as(SUBJECT.customer);
    await invoke(cancelViewing, world.ctx, { input: { bookingId: booking.id } });

    as(SUBJECT.customer);
    const ledger = await invoke(listLedger, world.ctx, { entitlementId });

    assert.deepEqual(
      ledger.map((entry) => entry.reason),
      ['issue', 'reserve', 'release'],
    );
  });

  test('a customer may read their own ledger and nobody else may', async () => {
    const packageId = await makePackage();
    const entitlementId = await buyPass(packageId, 'pay-ledger-003');

    as(SUBJECT.customer);
    const own = await invoke(listLedger, world.ctx, { entitlementId });
    assert.equal(own.length, 1);

    as(SUBJECT.rival);
    await assert.rejects(
      () => invoke(listLedger, world.ctx, { entitlementId }),
      /not authorised|permission|forbidden/i,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* The wallet                                                                   */
/* -------------------------------------------------------------------------- */

describe('the wallet', () => {
  test('it shows the four numbers, the expiry and the pass status', async () => {
    const packageId = await makePackage();
    const entitlementId = await buyPass(packageId, 'pay-wallet-001');

    const booking = await book(entitlementId, world.propertyId, 'request-wallet-001');

    as(SUBJECT.owner);
    await invoke(completeViewing, world.ctx, { bookingId: booking.id });

    as(SUBJECT.customer);
    const wallet = await invoke(myWallet, world.ctx, {});

    assert.equal(wallet.totalCredits, 3);
    assert.equal(wallet.availableCredits, 2);
    assert.equal(wallet.reservedCredits, 0);
    assert.equal(wallet.consumedCredits, 1);
    assert.equal(wallet.passCount, 1);
    assert.equal(wallet.activePassCount, 1);
    assert.equal(wallet.status, 'active');
    assert.ok(wallet.expiresAt && wallet.expiresAt > Date.now());

    const pass = wallet.passes[0]!;
    assert.equal(pass.id, entitlementId);
    assert.equal(pass.packageName, 'Three-property pass');
    assert.equal(pass.creditsAvailable, 2);
    assert.equal(pass.creditsConsumed, 1);
    assert.ok(pass.daysRemaining > 0);
    assert.equal(pass.cancellationPolicy, 'Free cancellation up to 24 hours before the viewing.');
  });

  test('it shows the transaction history, newest first', async () => {
    const packageId = await makePackage();
    const entitlementId = await buyPass(packageId, 'pay-wallet-002');

    await book(entitlementId, world.propertyId, 'request-wallet-002');

    as(SUBJECT.customer);
    const wallet = await invoke(myWallet, world.ctx, {});

    assert.equal(wallet.transactions.length, 2);
    assert.equal(wallet.transactions[0]?.reason, 'reserve');
    assert.equal(wallet.transactions[1]?.reason, 'issue');
  });

  test('it shows the payments that bought the passes', async () => {
    const packageId = await makePackage();
    await buyPass(packageId, 'pay-wallet-003');

    as(SUBJECT.customer);
    const wallet = await invoke(myWallet, world.ctx, {});

    assert.equal(wallet.payments.length, 1);
    assert.equal(wallet.payments[0]?.status, 'verified');
    assert.match(wallet.payments[0]?.paymentReference ?? '', /^WIN-VP-/);
  });

  test('one wallet covers every pass the customer holds', async () => {
    const first = await makePackage({ name: 'First pass' });
    const second = await makePackage({ name: 'Second pass', credits: 5, price: 250_000 });

    const firstPass = await buyPass(first, 'pay-wallet-004');
    await buyPass(second, 'pay-wallet-005', 250_000);

    const booking = await book(firstPass, world.propertyId, 'request-wallet-004');
    as(SUBJECT.owner);
    await invoke(completeViewing, world.ctx, { bookingId: booking.id });

    as(SUBJECT.customer);
    const wallet = await invoke(myWallet, world.ctx, {});

    assert.equal(wallet.passCount, 2);
    assert.equal(wallet.totalCredits, 8);
    assert.equal(wallet.consumedCredits, 1);
    assert.equal(wallet.availableCredits, 7);
  });
});

/* -------------------------------------------------------------------------- */
/* Refunding                                                                    */
/* -------------------------------------------------------------------------- */

describe('refunding', () => {
  test('a refund revokes the credits that were not used', async () => {
    const packageId = await makePackage();
    const entitlementId = await buyPass(packageId, 'pay-refund-001');

    const booking = await book(entitlementId, world.propertyId, 'request-refund-001');
    as(SUBJECT.owner);
    await invoke(completeViewing, world.ctx, { bookingId: booking.id });

    as(SUBJECT.owner);
    const refunded = await invoke(refundPass, world.ctx, {
      entitlementId,
      reason: 'The customer asked for their money back.',
    });

    // The credit that was spent on the viewing is not given back; the two
    // that were not are.
    assert.equal(refunded.creditsRevoked, 2);

    const pass = entitlement(entitlementId);
    assert.equal(pass.status, 'revoked');
    assert.equal(pass.creditsTotal, 1);
    assert.equal(pass.creditsConsumed, 1);

    as(SUBJECT.customer);
    const ledger = await invoke(listLedger, world.ctx, { entitlementId });
    const refund = ledger.find((entry) => entry.reason === 'refund');
    assert.equal(refund?.availableDelta, -2);
  });

  test('a refunded pass cannot be used for a booking', async () => {
    const packageId = await makePackage();
    const entitlementId = await buyPass(packageId, 'pay-refund-002');

    as(SUBJECT.owner);
    await invoke(refundPass, world.ctx, { entitlementId });

    await assert.rejects(
      () => book(entitlementId, world.propertyId, 'request-refund-002'),
      /cannot be used|credits/i,
    );
  });

  test('a pass with an active booking is not refunded', async () => {
    const packageId = await makePackage();
    const entitlementId = await buyPass(packageId, 'pay-refund-003');

    await book(entitlementId, world.propertyId, 'request-refund-003');

    as(SUBJECT.owner);
    await assert.rejects(() => invoke(refundPass, world.ctx, { entitlementId }), /active booking/i);
  });

  test('a refunded pass cannot be refunded twice', async () => {
    const packageId = await makePackage();
    const entitlementId = await buyPass(packageId, 'pay-refund-004');

    as(SUBJECT.owner);
    await invoke(refundPass, world.ctx, { entitlementId });

    await assert.rejects(
      () => invoke(refundPass, world.ctx, { entitlementId }),
      /already been refunded/i,
    );
  });

  test('an agent of another agency cannot refund a pass', async () => {
    const packageId = await makePackage();
    const entitlementId = await buyPass(packageId, 'pay-refund-005');

    as(SUBJECT.rival);
    await assert.rejects(
      () => invoke(refundPass, world.ctx, { entitlementId }),
      /not authorised|permission|forbidden/i,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* The catalogue                                                                 */
/* -------------------------------------------------------------------------- */

describe('the catalogue', () => {
  test('it shows the packages that are on sale', async () => {
    const packageId = await makePackage({ name: 'On sale' });
    await makePackage({ name: 'Draft', isPublished: false });
    await makePackage({ name: 'Retired', isActive: false });

    const catalogue = await invoke(listCatalogue, world.ctx, {});
    const names = catalogue.map((item) => item.name);

    assert.ok(names.includes('On sale'));
    assert.equal(names.includes('Draft'), false);
    assert.equal(names.includes('Retired'), false);
    assert.ok(catalogue.some((item) => item.id === packageId));
  });

  test('it carries the policies and the scope the customer needs', async () => {
    await makePackage({
      scope: 'participating',
      participatingAgencyIds: [world.partnerAgencyId],
    });

    const catalogue = await invoke(listCatalogue, world.ctx, {});
    const published = catalogue[0]!;

    assert.equal(published.scope, 'participating');
    assert.deepEqual(published.participatingAgencyIds, [world.partnerAgencyId]);
    assert.equal(published.credits, 3);
    assert.equal(published.price, 150_000);
    assert.ok(published.refundPolicy);
  });
});
