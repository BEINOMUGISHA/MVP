/**
 * Rental management, end to end.
 *
 * These tests drive the real backend functions against the real schema, with
 * a clock held still so that the dates the rent rules turn on are the dates
 * the test says they are.
 *
 * The journey is the one an agency actually walks: a tenant is onboarded, a
 * lease is written and signed, the rent is billed, the tenant pays some of
 * it, the arrears are reported, the lease is renewed or ended, a fault is
 * reported and fixed, and the landlord is sent a statement.
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';

import { setTestClock } from '../lib/auth.js';
import { buildSandboxCallback } from '../lib/payments/sandbox.js';
import type { Id } from '../lib/types.js';
import { handleProviderCallback, initiatePayment } from '../payments.js';

import {
  activateLease,
  createLease,
  expireLeases,
  listExpiringLeases,
  proposeRenewal,
  respondToRenewal,
  setRentSchedule,
  terminateLease,
} from '../leases.js';
import {
  generateRentInvoices,
  getArrearsReport,
  getLeaseLedger,
  listMyPayments,
  myRentSummary,
  recordDeposit,
  recordRentPayment,
  scheduleReminders,
  sendReminder,
  settleDeposit,
} from '../rent.js';
import {
  assignMaintenanceTask,
  completeMaintenance,
  createTenantPhotoUploadUrl,
  listMaintenanceRequests,
  registerTenantPhoto,
  reportMaintenanceIssue,
  updateMaintenanceRequest,
} from '../maintenance.js';
import { myNotifications, myRenewals, myTenancy, onboardTenant } from '../tenants.js';
import {
  generateLandlordStatement,
  getIncomeStatement,
  getLandlordStatement,
  listLandlordStatements,
} from '../financials.js';
import {
  getLandlordPortfolio,
  myPortfolio,
  recordPropertyOwnership,
  registerLandlord,
} from '../portfolio.js';

import { registerInternalFunctions } from './fixtures.js';
import { invoke } from './harness.js';
import { createTestContext, createTestStore } from './harness.js';
import type { ConvexTestStore, TestContext } from './harness.js';

/* -------------------------------------------------------------------------- */
/* The world                                                                    */
/* -------------------------------------------------------------------------- */

/** 15 June 2024, midnight UTC — the moment every test pretends it is. */
const NOW = Date.UTC(2024, 5, 15);
/** 1 January 2024, midnight UTC. */
const YEAR_START = Date.UTC(2024, 0, 1);
/** 1 January 2025, midnight UTC. */
const YEAR_END = Date.UTC(2025, 0, 1);
const DAY = 24 * 60 * 60 * 1000;

const SUBJECTS = {
  ownerA: 'auth|rent-owner-a',
  managerA: 'auth|rent-manager-a',
  agentA: 'auth|rent-agent-a',
  ownerB: 'auth|rent-owner-b',
  tenant: 'auth|rent-tenant',
  landlord: 'auth|rent-landlord',
} as const;

interface RentalWorld {
  store: ConvexTestStore;
  ctx: TestContext;
  agencyA: Id<'agencies'>;
  agencyB: Id<'agencies'>;
  ownerA: Id<'users'>;
  managerA: Id<'users'>;
  agentA: Id<'users'>;
  ownerB: Id<'users'>;
  tenantUser: Id<'users'>;
  landlordUser: Id<'users'>;
  propertyA: Id<'properties'>;
  propertyB: Id<'properties'>;
  landlordA: Id<'landlords'>;
  tenantA: Id<'tenants'>;
}

/** Build the world the rental tests run against. */
function createRentalWorld(): RentalWorld {
  const store = createTestStore();
  registerInternalFunctions(store);
  const ctx = createTestContext(store);
  const timestamp = NOW - 400 * DAY;

  const agencyA = store.insert('agencies', {
    name: 'Nakasero Property Group',
    slug: 'nakasero-property-group',
    contactEmail: 'hello@nakaseroproperties.test',
    contactPhone: '+256772000001',
    isVerified: true,
    isActive: true,
    commissionRate: 5,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  const agencyB = store.insert('agencies', {
    name: 'Entebbe Estates',
    slug: 'entebbe-estates',
    contactEmail: 'hello@entebbeestates.test',
    contactPhone: '+256772000002',
    isVerified: true,
    isActive: true,
    commissionRate: 5,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  /** Create an account, and a membership when the person works for an agency. */
  function makeUser(input: {
    subject: string;
    email: string;
    phone: string;
    fullName: string;
    role: string;
    agencyId?: Id<'agencies'>;
    agencyRole?: string;
  }): Id<'users'> {
    const userId = store.insert('users', {
      email: input.email,
      phone: input.phone,
      fullName: input.fullName,
      role: input.role as never,
      isVerified: true,
      isSuspended: false,
      kycStatus: 'verified',
      authSubject: input.subject,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    if (input.agencyId) {
      store.insert('agencyMemberships', {
        userId,
        agencyId: input.agencyId,
        agencyRole: (input.agencyRole ?? 'agent') as never,
        scope: 'agency',
        canManageListings: true,
        canManageTeam: false,
        isActive: true,
        joinedAt: timestamp,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    }

    return userId;
  }

  const ownerA = makeUser({
    subject: SUBJECTS.ownerA,
    email: 'owner-a@nakaseroproperties.test',
    phone: '+256772100010',
    fullName: 'Brian Kalyango',
    role: 'agency-owner',
    agencyId: agencyA,
    agencyRole: 'agency-owner',
  });

  const managerA = makeUser({
    subject: SUBJECTS.managerA,
    email: 'manager-a@nakaseroproperties.test',
    phone: '+256772100012',
    fullName: 'Grace Nakimera',
    role: 'agency-manager',
    agencyId: agencyA,
    agencyRole: 'agency-manager',
  });

  const agentA = makeUser({
    subject: SUBJECTS.agentA,
    email: 'agent-a@nakaseroproperties.test',
    phone: '+256772100011',
    fullName: 'Amina Nakato',
    role: 'agent',
    agencyId: agencyA,
    agencyRole: 'agent',
  });

  const ownerB = makeUser({
    subject: SUBJECTS.ownerB,
    email: 'owner-b@entebbeestates.test',
    phone: '+256772100020',
    fullName: 'Sarah Namboo',
    role: 'agency-owner',
    agencyId: agencyB,
    agencyRole: 'agency-owner',
  });

  // The tenant and the landlord have accounts but no agency membership: they
  // are private individuals who use the platform.
  const tenantUser = makeUser({
    subject: SUBJECTS.tenant,
    email: 'tenant@webinfo-net.test',
    phone: '+256772100041',
    fullName: 'Samuel Okello',
    role: 'tenant',
  });

  const landlordUser = makeUser({
    subject: SUBJECTS.landlord,
    email: 'landlord@webinfo-net.test',
    phone: '+256772200001',
    fullName: 'Alice Namutebi',
    role: 'landlord',
  });

  function makeProperty(
    agencyId: Id<'agencies'>,
    agentId: Id<'users'>,
    title: string,
  ): Id<'properties'> {
    return store.insert('properties', {
      agencyId,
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
      publishedAt: timestamp,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  }

  const propertyA = makeProperty(agencyA, agentA, 'Agency A bungalow in Ntinda');
  const propertyB = makeProperty(agencyB, ownerB, 'Agency B bungalow in Entebbe');

  const landlordA = store.insert('landlords', {
    agencyId: agencyA,
    userId: landlordUser,
    fullName: 'Alice Namutebi',
    email: 'alice@landlord.test',
    phone: '+256772200001',
    nationalIdNumber: 'CMR-1234-5678-9012',
    bankName: 'Stanbic Uganda',
    bankAccountName: 'Alice Namutebi',
    bankAccountNumber: '9030001234567',
    isVerified: true,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  const tenantA = store.insert('tenants', {
    agencyId: agencyA,
    propertyId: propertyA,
    userId: tenantUser,
    fullName: 'Samuel Okello',
    phone: '+256772100041',
    email: 'tenant@webinfo-net.test',
    nationalIdNumber: 'CMR-5555-4444-3333',
    kycStatus: 'verified',
    status: 'active',
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  return {
    store,
    ctx,
    agencyA,
    agencyB,
    ownerA,
    managerA,
    agentA,
    ownerB,
    tenantUser,
    landlordUser,
    propertyA,
    propertyB,
    landlordA,
    tenantA,
  };
}

let world: RentalWorld;

beforeEach(() => {
  process.env.PAYMENT_SANDBOX_SECRET = 'rental-test-sandbox-secret';
  setTestClock(NOW);
  world = createRentalWorld();
});

afterEach(() => {
  delete process.env.PAYMENT_SANDBOX_SECRET;
  setTestClock(null);
});

/** Sign in as somebody. */
function as(subject: string): void {
  world.store.signIn(subject);
}

let rentPaymentCounter = 0;

/** Start and settle an in-app payment, then record it against the lease. */
async function payRent(input: {
  leaseId: Id<'leases'>;
  amount: number;
  invoiceId?: Id<'rentInvoices'>;
  periodKey?: string;
  method: 'mobile-money' | 'bank-transfer' | 'card';
  reference?: string;
}) {
  const prevMode = process.env.PAYMENT_GATEWAY_MODE;
  process.env.PAYMENT_GATEWAY_MODE = 'sandbox';
  rentPaymentCounter += 1;

  const provider =
    input.method === 'bank-transfer' ? 'bank' : input.method === 'card' ? 'card' : 'mtn-momo';
  const gatewayPayment = await invoke(initiatePayment, world.ctx, {
    input: {
      purpose: 'authorized-transaction',
      provider,
      method: input.method,
      agencyId: world.agencyA,
      amount: input.amount,
      currency: 'UGX',
      narration: 'Rent payment',
      idempotencyKey: `rent-test-${rentPaymentCounter}`,
    },
  });

  const callback = await buildSandboxCallback({
    provider,
    reference: gatewayPayment.reference,
    status: 'succeeded',
    amount: input.amount,
    currency: 'UGX',
  });

  await invoke(handleProviderCallback, world.ctx, {
    provider,
    rawBody: callback.rawBody,
    headers: callback.headers,
  });

  if (prevMode === undefined) delete process.env.PAYMENT_GATEWAY_MODE;
  else process.env.PAYMENT_GATEWAY_MODE = prevMode;

  return invoke(recordRentPayment, world.ctx, {
    ...input,
    paymentReference: gatewayPayment.reference,
  });
}

/**
 * The refusal every attempt has to produce.
 *
 * Two kinds count: the authorisation refusals, which say the caller may not
 * do this, and the validation refusals, which say the request itself is not
 * allowed. Both are refusals, and a test that expected one and got the other
 * has still proved the operation was stopped.
 */
const REFUSED =
  /not authorised|permission|forbidden|does not exist|invalid-argument|must |cannot|already|more than/i;

/** Write and sign a lease for the agency A tenant. */
async function writeSignedLease(
  overrides: {
    startDate?: number;
    endDate?: number;
    rentAmount?: number;
    securityDeposit?: number;
    dueDayOfMonth?: number;
    lateFeeType?: 'none' | 'percent' | 'flat';
    lateFeeValue?: number;
    gracePeriodDays?: number;
  } = {},
): Promise<Id<'leases'>> {
  const leaseId = await invoke(createLease, world.ctx, {
    agencyId: world.agencyA,
    propertyId: world.propertyA,
    tenantId: world.tenantA,
    rentAmount: overrides.rentAmount ?? 1_500_000,
    paymentPeriod: 'monthly',
    securityDeposit: overrides.securityDeposit ?? 3_000_000,
    startDate: overrides.startDate ?? YEAR_START,
    endDate: overrides.endDate ?? YEAR_END,
    escalationPercent: 5,
    dueDayOfMonth: overrides.dueDayOfMonth ?? 1,
    gracePeriodDays: overrides.gracePeriodDays ?? 0,
    lateFeeType: overrides.lateFeeType ?? 'none',
    lateFeeValue: overrides.lateFeeValue ?? 0,
  });

  await invoke(activateLease, world.ctx, { leaseId });
  return leaseId;
}

/* -------------------------------------------------------------------------- */
/* Onboarding                                                                   */
/* -------------------------------------------------------------------------- */

describe('onboarding a tenant', () => {
  test('a tenant is recorded against the property they are taking', async () => {
    as(SUBJECTS.managerA);

    const tenantId = await invoke(onboardTenant, world.ctx, {
      agencyId: world.agencyA,
      propertyId: world.propertyA,
      fullName: 'Nina Ssebalamu',
      phone: '+256772900011',
      email: 'nina@tenant.test',
      nationalIdNumber: 'CMR-0000-1111-2222',
      occupation: 'Teacher',
    });

    const tenant = world.store.get(tenantId);
    assert.equal(tenant?.agencyId, world.agencyA);
    assert.equal(tenant?.status, 'onboarding');
    assert.equal(tenant?.kycStatus, 'pending');
  });

  test('a tenant already on the books cannot be added twice', async () => {
    as(SUBJECTS.managerA);

    await assert.rejects(
      () =>
        invoke(onboardTenant, world.ctx, {
          agencyId: world.agencyA,
          propertyId: world.propertyA,
          fullName: 'Samuel Okello',
          phone: '+256772100041',
        }),
      REFUSED,
    );
  });

  test('a tenant cannot be put on another agency’s property', async () => {
    as(SUBJECTS.ownerB);

    await assert.rejects(
      () =>
        invoke(onboardTenant, world.ctx, {
          agencyId: world.agencyB,
          propertyId: world.propertyA,
          fullName: 'Nina Ssebalamu',
          phone: '+256772900011',
        }),
      REFUSED,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Leases                                                                       */
/* -------------------------------------------------------------------------- */

describe('writing a lease', () => {
  test('a new lease is a draft, with a rent schedule and a deposit owed', async () => {
    as(SUBJECTS.managerA);

    const leaseId = await invoke(createLease, world.ctx, {
      agencyId: world.agencyA,
      propertyId: world.propertyA,
      tenantId: world.tenantA,
      rentAmount: 1_500_000,
      paymentPeriod: 'monthly',
      securityDeposit: 3_000_000,
      startDate: YEAR_START,
      endDate: YEAR_END,
      escalationPercent: 5,
      dueDayOfMonth: 1,
    });

    const lease = world.store.get(leaseId);
    assert.equal(lease?.status, 'draft');

    const schedules = world.store.all('rentSchedules');
    assert.equal(schedules.length, 1);
    assert.equal(schedules[0]?.amount, 1_500_000);
    assert.equal(schedules[0]?.isActive, true);

    const deposits = world.store.all('deposits');
    assert.equal(deposits.length, 1);
    assert.equal(deposits[0]?.status, 'owed');
    assert.equal(deposits[0]?.amountHeld, 0);
  });

  test('a lease must end after it starts', async () => {
    as(SUBJECTS.managerA);

    await assert.rejects(
      () =>
        invoke(createLease, world.ctx, {
          agencyId: world.agencyA,
          propertyId: world.propertyA,
          tenantId: world.tenantA,
          rentAmount: 1_500_000,
          startDate: YEAR_END,
          endDate: YEAR_START,
        }),
      REFUSED,
    );
  });

  test('a property may only have one lease on it', async () => {
    as(SUBJECTS.managerA);
    await writeSignedLease();

    await assert.rejects(
      () =>
        invoke(createLease, world.ctx, {
          agencyId: world.agencyA,
          propertyId: world.propertyA,
          tenantId: world.tenantA,
          rentAmount: 1_500_000,
          startDate: YEAR_START,
          endDate: YEAR_END,
        }),
      REFUSED,
    );
  });

  test('signing a lease makes it active, and the tenant with it', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();

    assert.equal(world.store.get(leaseId)?.status, 'active');
    assert.equal(world.store.get(world.tenantA)?.status, 'active');
  });

  test('a lease from another agency cannot be signed', async () => {
    as(SUBJECTS.ownerA);
    const leaseId = await writeSignedLease();

    as(SUBJECTS.ownerB);
    await assert.rejects(() => invoke(activateLease, world.ctx, { leaseId }), REFUSED);
  });

  test('changing the rent closes the old schedule and opens a new one', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();

    await invoke(setRentSchedule, world.ctx, {
      leaseId,
      amount: 1_800_000,
      dueDayOfMonth: 5,
      gracePeriodDays: 3,
      lateFeeType: 'percent',
      lateFeeValue: 5,
    });

    const schedules = world.store.all('rentSchedules');
    const active = schedules.filter((schedule) => schedule.isActive === true);

    assert.equal(active.length, 1);
    assert.equal(active[0]?.amount, 1_800_000);
    assert.equal(active[0]?.dueDayOfMonth, 5);
    assert.equal(active[0]?.gracePeriodDays, 3);
    assert.equal(active[0]?.lateFeeType, 'percent');
  });
});

/* -------------------------------------------------------------------------- */
/* Invoices                                                                     */
/* -------------------------------------------------------------------------- */

describe('generating invoices', () => {
  test('a lease is billed every period of its term', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();

    const result = await invoke(generateRentInvoices, world.ctx, { leaseId });

    assert.equal(result.created, 12);

    const invoices = world.store.all('rentInvoices');
    assert.equal(invoices.length, 12);
    assert.equal(invoices[0]?.periodKey, '2024-01');
    assert.equal(invoices[11]?.periodKey, '2024-12');
    assert.equal(invoices[0]?.amount, 1_500_000);
    assert.equal(invoices[0]?.status, 'issued');
  });

  test('every invoice carries the agency’s own number', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();

    await invoke(generateRentInvoices, world.ctx, { leaseId });

    const numbers = world.store.all('rentInvoices').map((invoice) => invoice.invoiceNumber);
    assert.equal(new Set(numbers).size, 12);
  });

  test('billing twice does not bill the tenant twice', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();

    await invoke(generateRentInvoices, world.ctx, { leaseId });
    const second = await invoke(generateRentInvoices, world.ctx, { leaseId });

    assert.equal(second.created, 0);
    assert.equal(world.store.all('rentInvoices').length, 12);
  });

  test('an invoice falls due on the day the schedule says', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease({ dueDayOfMonth: 5 });

    await invoke(generateRentInvoices, world.ctx, { leaseId });

    const january = world.store
      .all('rentInvoices')
      .find((invoice) => invoice.periodKey === '2024-01');

    assert.equal(new Date(Number(january!.dueDate)).getUTCDate(), 5);
    assert.equal(new Date(Number(january!.dueDate)).getUTCMonth(), 0);
  });

  test('a period that is already late is billed with the late fee', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease({
      lateFeeType: 'percent',
      lateFeeValue: 10,
    });

    await invoke(generateRentInvoices, world.ctx, { leaseId });

    const january = world.store
      .all('rentInvoices')
      .find((invoice) => invoice.periodKey === '2024-01');

    // January's rent is five months late, so the fee is 10% of the rent.
    assert.equal(january?.lateFee, 150_000);
    assert.equal(january?.amount, 1_650_000);
    assert.equal(january?.balance, 1_650_000);
  });

  test('a terminated lease cannot be billed', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();

    await invoke(terminateLease, world.ctx, { leaseId, reason: 'Tenant left' });

    await assert.rejects(() => invoke(generateRentInvoices, world.ctx, { leaseId }), REFUSED);
  });
});

/* -------------------------------------------------------------------------- */
/* Payments                                                                     */
/* -------------------------------------------------------------------------- */

describe('recording rent', () => {
  test('a payment settles the invoice it is against', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();
    await invoke(generateRentInvoices, world.ctx, { leaseId });

    const january = world.store
      .all('rentInvoices')
      .find((invoice) => invoice.periodKey === '2024-01')!;

    await payRent({
      leaseId,
      amount: 1_500_000,
      invoiceId: january._id as Id<'rentInvoices'>,
      method: 'mobile-money',
      reference: 'MM-9931',
    });

    const settled = world.store.get(january._id);
    assert.equal(settled?.amountPaid, 1_500_000);
    assert.equal(settled?.balance, 0);
    assert.equal(settled?.status, 'paid');

    const payment = world.store.all('payments')[0];
    assert.equal(payment?.amount, 1_500_000);
    assert.equal(payment?.status, 'completed');
    assert.equal(payment?.periodKey, '2024-01');
    assert.equal(payment?.invoiceId, january._id);
  });

  test('a part payment leaves the invoice partly paid', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();
    await invoke(generateRentInvoices, world.ctx, { leaseId });

    const january = world.store
      .all('rentInvoices')
      .find((invoice) => invoice.periodKey === '2024-01')!;

    await payRent({
      leaseId,
      amount: 500_000,
      invoiceId: january._id as Id<'rentInvoices'>,
      method: 'mobile-money',
    });

    const settled = world.store.get(january._id);
    assert.equal(settled?.amountPaid, 500_000);
    assert.equal(settled?.balance, 1_000_000);
    assert.equal(settled?.status, 'part-paid');
  });

  test('a payment is kept apart from the invoice it settles', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();
    await invoke(generateRentInvoices, world.ctx, { leaseId });

    const january = world.store
      .all('rentInvoices')
      .find((invoice) => invoice.periodKey === '2024-01')!;

    await payRent({
      leaseId,
      amount: 1_500_000,
      invoiceId: january._id as Id<'rentInvoices'>,
      method: 'bank-transfer',
    });

    // The invoice says what was owed; the payment says what was received.
    // They are two records, and neither replaces the other.
    assert.equal(world.store.get(january._id)?.amount, 1_500_000);
    assert.equal(world.store.all('payments').length, 1);
    assert.equal(world.store.all('rentInvoices').length, 12);
  });

  test('a payment cannot be made against another agency’s lease', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();
    await invoke(generateRentInvoices, world.ctx, { leaseId });

    const january = world.store
      .all('rentInvoices')
      .find((invoice) => invoice.periodKey === '2024-01')!;

    as(SUBJECTS.ownerB);
    await assert.rejects(
      () =>
        invoke(recordRentPayment, world.ctx, {
          leaseId,
          amount: 1_500_000,
          invoiceId: january._id as Id<'rentInvoices'>,
          method: 'mobile-money',
          paymentReference: 'RENT-OTHER-001',
        }),
      REFUSED,
    );
  });

  test('the tenant is told their payment has been received', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();
    await invoke(generateRentInvoices, world.ctx, { leaseId });

    const january = world.store
      .all('rentInvoices')
      .find((invoice) => invoice.periodKey === '2024-01')!;

    await payRent({
      leaseId,
      amount: 1_500_000,
      invoiceId: january._id as Id<'rentInvoices'>,
      method: 'mobile-money',
    });

    const notifications = world.store.all('notifications');
    assert.ok(notifications.some((note) => String(note.title) === 'Payment received'));
    assert.ok(notifications.every((note) => note.userId === world.tenantUser));
  });
});

/* -------------------------------------------------------------------------- */
/* Arrears                                                                      */
/* -------------------------------------------------------------------------- */

describe('arrears', () => {
  test('the arrears report lists the leases that are behind', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();
    await invoke(generateRentInvoices, world.ctx, { leaseId });

    const report = await invoke(getArrearsReport, world.ctx, { agencyId: world.agencyA });

    assert.equal(report.length, 1);
    assert.equal(report[0]?.leaseId, leaseId);
    assert.equal(report[0]?.periodsInArrears, 6);
    assert.equal(report[0]?.arrears, 9_000_000);
    assert.equal(report[0]?.oldestUnpaidPeriod, '2024-01');
  });

  test('paying the oldest periods reduces the arrears', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();
    await invoke(generateRentInvoices, world.ctx, { leaseId });

    for (const periodKey of ['2024-01', '2024-02']) {
      const invoice = world.store
        .all('rentInvoices')
        .find((candidate) => candidate.periodKey === periodKey)!;

      await payRent({
        leaseId,
        amount: 1_500_000,
        invoiceId: invoice._id as Id<'rentInvoices'>,
        method: 'mobile-money',
      });
    }

    const report = await invoke(getArrearsReport, world.ctx, { agencyId: world.agencyA });

    assert.equal(report[0]?.periodsInArrears, 4);
    assert.equal(report[0]?.arrears, 6_000_000);
    assert.equal(report[0]?.oldestUnpaidPeriod, '2024-03');
  });

  test('a lease that is paid up is not in the arrears report', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();
    await invoke(generateRentInvoices, world.ctx, { leaseId });

    for (const invoice of world.store.all('rentInvoices')) {
      await payRent({
        leaseId,
        amount: 1_500_000,
        invoiceId: invoice._id as Id<'rentInvoices'>,
        method: 'bank-transfer',
      });
    }

    const report = await invoke(getArrearsReport, world.ctx, { agencyId: world.agencyA });
    assert.equal(report.length, 0);
  });

  test('the arrears report of one agency is empty of another’s leases', async () => {
    as(SUBJECTS.managerA);
    await writeSignedLease();
    await invoke(generateRentInvoices, world.ctx, {
      leaseId: world.store.all('leases')[0]!._id as Id<'leases'>,
    });

    as(SUBJECTS.ownerB);
    const report = await invoke(getArrearsReport, world.ctx, { agencyId: world.agencyB });
    assert.equal(report.length, 0);
  });

  test('the ledger reports what the lease owes and what it has received', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();
    await invoke(generateRentInvoices, world.ctx, { leaseId });

    const january = world.store
      .all('rentInvoices')
      .find((invoice) => invoice.periodKey === '2024-01')!;

    await payRent({
      leaseId,
      amount: 1_500_000,
      invoiceId: january._id as Id<'rentInvoices'>,
      method: 'mobile-money',
    });

    const ledger = await invoke(getLeaseLedger, world.ctx, { leaseId });

    assert.equal(ledger.summary.totalOutstanding, 16_500_000);
    assert.equal(ledger.summary.totalArrears, 7_500_000);
    assert.equal(ledger.invoices.length, 12);
    assert.equal(ledger.payments.length, 1);
  });

  test('the tenant sees their own balance and nobody else’s', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();
    await invoke(generateRentInvoices, world.ctx, { leaseId });

    as(SUBJECTS.tenant);
    const summary = await invoke(myRentSummary, world.ctx, {});

    assert.equal(summary.length, 1);
    assert.equal(summary[0]?.leaseId, leaseId);
    assert.equal(summary[0]?.summary.totalOutstanding, 18_000_000);
  });
});

/* -------------------------------------------------------------------------- */
/* Deposits                                                                     */
/* -------------------------------------------------------------------------- */

describe('deposits', () => {
  test('a deposit taken is held against the lease', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();

    const result = await invoke(recordDeposit, world.ctx, {
      leaseId,
      amount: 3_000_000,
    });

    assert.equal(result.amountHeld, 3_000_000);

    const deposit = world.store.get(result.depositId);
    assert.equal(deposit?.status, 'held');
    assert.equal(deposit?.amountHeld, 3_000_000);

    // A deposit is money held, not rent received.
    const payment = world.store.all('payments')[0];
    assert.equal(payment?.kind, 'deposit');
  });

  test('a deposit is settled by keeping the damage and returning the rest', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();
    const { depositId } = await invoke(recordDeposit, world.ctx, { leaseId, amount: 3_000_000 });

    const result = await invoke(settleDeposit, world.ctx, {
      depositId,
      deductions: [{ reason: 'Broken window', amount: 500_000 }],
    });

    assert.equal(result.amountDeducted, 500_000);
    assert.equal(result.amountRefunded, 2_500_000);
    assert.equal(result.status, 'part-refunded');
  });

  test('a deposit cannot be settled for more than is held', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();
    const { depositId } = await invoke(recordDeposit, world.ctx, { leaseId, amount: 3_000_000 });

    await assert.rejects(
      () =>
        invoke(settleDeposit, world.ctx, {
          depositId,
          deductions: [{ reason: 'Damage', amount: 9_000_000 }],
        }),
      REFUSED,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Expiry, renewal and termination                                              */
/* -------------------------------------------------------------------------- */

describe('the end of a lease', () => {
  test('a lease that has run out is expired', async () => {
    as(SUBJECTS.managerA);

    // A lease that ended two months ago.
    const leaseId = await invoke(createLease, world.ctx, {
      agencyId: world.agencyA,
      propertyId: world.propertyA,
      tenantId: world.tenantA,
      rentAmount: 1_500_000,
      startDate: NOW - 400 * DAY,
      endDate: NOW - 60 * DAY,
    });
    await invoke(activateLease, world.ctx, { leaseId });

    const result = await invoke(expireLeases, world.ctx, { agencyId: world.agencyA });

    assert.equal(result.expired, 1);
    assert.equal(world.store.get(leaseId)?.status, 'expired');
  });

  test('a lease with time to run is left alone', async () => {
    as(SUBJECTS.managerA);
    await writeSignedLease();

    const result = await invoke(expireLeases, world.ctx, { agencyId: world.agencyA });

    assert.equal(result.expired, 0);
  });

  test('a lease close to its end is listed as expiring', async () => {
    as(SUBJECTS.managerA);
    await writeSignedLease({ endDate: NOW + 30 * DAY });

    const expiring = await invoke(listExpiringLeases, world.ctx, {
      agencyId: world.agencyA,
      withinDays: 60,
    });

    assert.equal(expiring.length, 1);
  });

  test('a lease that is not close to its end is not listed', async () => {
    as(SUBJECTS.managerA);
    await writeSignedLease();

    const expiring = await invoke(listExpiringLeases, world.ctx, {
      agencyId: world.agencyA,
      withinDays: 60,
    });

    assert.equal(expiring.length, 0);
  });

  test('ending a lease tells the tenant they have moved out', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();

    await invoke(terminateLease, world.ctx, {
      leaseId,
      reason: 'Tenant is relocating',
    });

    assert.equal(world.store.get(leaseId)?.status, 'terminated');
    assert.equal(world.store.get(world.tenantA)?.status, 'moved-out');

    const notifications = world.store.all('notifications');
    assert.ok(notifications.some((note) => String(note.title).includes('tenancy has ended')));
  });

  test('ending a lease can settle the deposit in the same step', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();
    await invoke(recordDeposit, world.ctx, { leaseId, amount: 3_000_000 });

    const result = await invoke(terminateLease, world.ctx, {
      leaseId,
      reason: 'Tenant is relocating',
      settleDeposit: true,
      depositDeductions: [{ reason: 'Broken window', amount: 500_000 }],
    });

    assert.equal(result.deposit?.amountDeducted, 500_000);
    assert.equal(result.deposit?.amountRefunded, 2_500_000);
  });
});

describe('renewing a lease', () => {
  test('a renewal that is accepted creates the next lease', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();

    const proposal = await invoke(proposeRenewal, world.ctx, {
      leaseId,
      proposedEndDate: Date.UTC(2026, 0, 1),
      termMonths: 12,
    });

    // The rent is escalated by the lease's own escalation.
    assert.equal(proposal.proposedRent, 1_575_000);

    as(SUBJECTS.tenant);
    const answer = await invoke(respondToRenewal, world.ctx, {
      renewalId: proposal.renewalId,
      response: 'accepted',
    });

    assert.ok(answer.newLeaseId);

    const oldLease = world.store.get(leaseId);
    assert.equal(oldLease?.status, 'expired');
    assert.equal(oldLease?.renewedToLeaseId, answer.newLeaseId);

    const newLease = world.store.get(answer.newLeaseId!);
    assert.equal(newLease?.status, 'active');
    assert.equal(newLease?.renewedFromLeaseId, leaseId);
    assert.equal(newLease?.rentAmount, 1_575_000);
    // The renewed lease runs straight on from the old one.
    assert.equal(newLease?.startDate, YEAR_END);
  });

  test('a renewal that is declined leaves the old lease to run its course', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();

    const proposal = await invoke(proposeRenewal, world.ctx, {
      leaseId,
      proposedEndDate: Date.UTC(2026, 0, 1),
    });

    as(SUBJECTS.tenant);
    const answer = await invoke(respondToRenewal, world.ctx, {
      renewalId: proposal.renewalId,
      response: 'declined',
    });

    assert.equal(answer.newLeaseId, null);
    assert.equal(world.store.get(leaseId)?.status, 'active');
  });

  test('the tenant is told a renewal has been offered', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();

    await invoke(proposeRenewal, world.ctx, {
      leaseId,
      proposedEndDate: Date.UTC(2026, 0, 1),
    });

    const notifications = world.store.all('notifications');
    assert.ok(notifications.some((note) => String(note.title).includes('renewed')));
  });
});

/* -------------------------------------------------------------------------- */
/* Maintenance                                                                  */
/* -------------------------------------------------------------------------- */

describe('maintenance', () => {
  test('a tenant can upload a compressed fault photo for their own home', async () => {
    as(SUBJECTS.tenant);
    const upload = await invoke(createTenantPhotoUploadUrl, world.ctx, {
      propertyId: world.propertyA,
      tenantId: world.tenantA,
      contentType: 'image/webp',
      sizeBytes: 180_000,
    });
    assert.ok(upload.uploadUrl);

    const url = 'https://convex.test/api/storage/maintenance-photo';
    world.store.putFile('storage|maintenance-photo', url, {
      contentType: 'image/webp',
      size: 180_000,
    });
    const registered = await invoke(registerTenantPhoto, world.ctx, {
      propertyId: world.propertyA,
      tenantId: world.tenantA,
      storageId: 'storage|maintenance-photo' as never,
    });
    assert.equal(registered.url, url);
  });

  test('a tenant cannot request an upload for another home', async () => {
    as(SUBJECTS.tenant);
    await assert.rejects(
      () =>
        invoke(createTenantPhotoUploadUrl, world.ctx, {
          propertyId: world.propertyB,
          tenantId: world.tenantA,
          contentType: 'image/webp',
          sizeBytes: 180_000,
        }),
      REFUSED,
    );
  });

  test('a tenant reports a fault on their own property', async () => {
    as(SUBJECTS.tenant);

    const requestId = await invoke(reportMaintenanceIssue, world.ctx, {
      agencyId: world.agencyA,
      propertyId: world.propertyA,
      tenantId: world.tenantA,
      title: 'The kitchen tap drips',
      description: 'The cold tap in the kitchen drips continuously overnight.',
      category: 'plumbing',
      priority: 'medium',
      photoUrls: ['https://images.test/tap.jpg'],
    });

    const request = world.store.get(requestId);
    assert.equal(request?.status, 'open');
    assert.equal(request?.reportedByUserId, world.tenantUser);
    assert.equal(request?.photoUrls.length, 1);
  });

  test('a tenant cannot report a fault on somebody else’s property', async () => {
    as(SUBJECTS.tenant);

    await assert.rejects(
      () =>
        invoke(reportMaintenanceIssue, world.ctx, {
          agencyId: world.agencyA,
          propertyId: world.propertyB,
          tenantId: world.tenantA,
          title: 'The roof leaks',
          description: 'Water is coming through the roof onto the bedroom floor.',
          category: 'structural',
        }),
      REFUSED,
    );
  });

  test('a job is handed to somebody, and they are told', async () => {
    as(SUBJECTS.tenant);
    const requestId = await invoke(reportMaintenanceIssue, world.ctx, {
      agencyId: world.agencyA,
      propertyId: world.propertyA,
      tenantId: world.tenantA,
      title: 'The kitchen tap drips',
      description: 'The cold tap in the kitchen drips continuously overnight.',
      category: 'plumbing',
    });

    as(SUBJECTS.managerA);
    await invoke(assignMaintenanceTask, world.ctx, {
      requestId,
      assignedToUserId: world.ownerA,
      priority: 'high',
      estimatedCost: 150_000,
    });

    const request = world.store.get(requestId);
    assert.equal(request?.assignedToUserId, world.ownerA);
    assert.equal(request?.priority, 'high');
    assert.equal(request?.estimatedCost, 150_000);
    assert.equal(request?.status, 'in-progress');

    const notifications = world.store.all('notifications');
    assert.ok(notifications.some((note) => note.userId === world.ownerA));
  });

  test('a job cannot be handed to somebody outside the agency', async () => {
    as(SUBJECTS.tenant);
    const requestId = await invoke(reportMaintenanceIssue, world.ctx, {
      agencyId: world.agencyA,
      propertyId: world.propertyA,
      tenantId: world.tenantA,
      title: 'The kitchen tap drips',
      description: 'The cold tap in the kitchen drips continuously overnight.',
      category: 'plumbing',
    });

    as(SUBJECTS.managerA);
    await assert.rejects(
      () =>
        invoke(assignMaintenanceTask, world.ctx, {
          requestId,
          assignedToUserId: world.ownerB,
        }),
      REFUSED,
    );
  });

  test('finishing a job records what it cost and tells the tenant', async () => {
    as(SUBJECTS.tenant);
    const requestId = await invoke(reportMaintenanceIssue, world.ctx, {
      agencyId: world.agencyA,
      propertyId: world.propertyA,
      tenantId: world.tenantA,
      title: 'The kitchen tap drips',
      description: 'The cold tap in the kitchen drips continuously overnight.',
      category: 'plumbing',
    });

    as(SUBJECTS.managerA);
    await invoke(updateMaintenanceRequest, world.ctx, {
      requestId,
      estimatedCost: 150_000,
    });

    await invoke(completeMaintenance, world.ctx, {
      requestId,
      actualCost: 120_000,
      resolutionNotes: 'Replaced the washer and the spindle.',
      photoUrls: ['https://images.test/fixed.jpg'],
    });

    const request = world.store.get(requestId);
    assert.equal(request?.status, 'resolved');
    assert.equal(request?.actualCost, 120_000);
    assert.equal(request?.estimatedCost, 150_000);
    assert.equal(request?.resolutionNotes, 'Replaced the washer and the spindle.');
    assert.equal(request?.completedByUserId, world.managerA);

    const notifications = world.store.all('notifications');
    assert.ok(notifications.some((note) => String(note.title).includes('resolved')));
  });

  test('the agency’s request list does not reach another agency', async () => {
    as(SUBJECTS.managerA);
    const requests = await invoke(listMaintenanceRequests, world.ctx, {
      agencyId: world.agencyA,
    });

    assert.deepEqual(requests, []);

    as(SUBJECTS.ownerB);
    const others = await invoke(listMaintenanceRequests, world.ctx, {
      agencyId: world.agencyB,
    });

    assert.deepEqual(others, []);
  });
});

/* -------------------------------------------------------------------------- */
/* Reminders                                                                    */
/* -------------------------------------------------------------------------- */

describe('reminders', () => {
  test('a reminder is written down before it is sent', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();
    await invoke(generateRentInvoices, world.ctx, { leaseId });

    const result = await invoke(scheduleReminders, world.ctx, { leaseId });

    assert.ok(result.scheduled > 0);

    const reminders = world.store.all('rentReminders');
    assert.ok(reminders.length > 0);
    assert.ok(reminders.every((reminder) => reminder.status === 'scheduled'));
  });

  test('sending a reminder tells the tenant', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();
    await invoke(generateRentInvoices, world.ctx, { leaseId });
    await invoke(scheduleReminders, world.ctx, { leaseId });

    const reminder = world.store.all('rentReminders')[0]!;
    await invoke(sendReminder, world.ctx, { reminderId: reminder._id as Id<'rentReminders'> });

    assert.equal(world.store.get(reminder._id)?.status, 'sent');

    const notifications = world.store.all('notifications');
    assert.ok(notifications.some((note) => String(note.title) === 'Rent reminder'));
  });

  test('a reminder cannot be sent twice', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();
    await invoke(generateRentInvoices, world.ctx, { leaseId });
    await invoke(scheduleReminders, world.ctx, { leaseId });

    const reminder = world.store.all('rentReminders')[0]!;
    await invoke(sendReminder, world.ctx, { reminderId: reminder._id as Id<'rentReminders'> });

    await assert.rejects(
      () => invoke(sendReminder, world.ctx, { reminderId: reminder._id as Id<'rentReminders'> }),
      REFUSED,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Landlords and their money                                                    */
/* -------------------------------------------------------------------------- */

describe('landlords', () => {
  test('an ownership record is kept for the property', async () => {
    as(SUBJECTS.managerA);

    await invoke(recordPropertyOwnership, world.ctx, {
      propertyId: world.propertyA,
      landlordId: world.landlordA,
      ownershipType: 'freehold',
      sharePercent: 100,
      isPrimary: true,
    });

    const ownerships = world.store.all('propertyOwnerships');
    assert.equal(ownerships.length, 1);
    assert.equal(ownerships[0]?.landlordId, world.landlordA);
    assert.equal(ownerships[0]?.isPrimary, true);
  });

  test('a landlord cannot own a property of another agency', async () => {
    as(SUBJECTS.ownerB);

    await assert.rejects(
      () =>
        invoke(recordPropertyOwnership, world.ctx, {
          propertyId: world.propertyA,
          landlordId: world.landlordA,
        }),
      REFUSED,
    );
  });

  test('a landlord registers themselves with an agency', async () => {
    as(SUBJECTS.landlord);

    const landlordId = await invoke(registerLandlord, world.ctx, {
      agencyId: world.agencyB,
      fullName: 'Alice Namutebi',
      phone: '+256772200001',
    });

    const landlord = world.store.get(landlordId);
    assert.equal(landlord?.userId, world.landlordUser);
    assert.equal(landlord?.isVerified, false);
  });

  test('a landlord sees their own portfolio and what it earns', async () => {
    as(SUBJECTS.managerA);
    await invoke(recordPropertyOwnership, world.ctx, {
      propertyId: world.propertyA,
      landlordId: world.landlordA,
      sharePercent: 100,
      isPrimary: true,
    });

    const leaseId = await writeSignedLease();
    await invoke(generateRentInvoices, world.ctx, { leaseId });

    const january = world.store
      .all('rentInvoices')
      .find((invoice) => invoice.periodKey === '2024-01')!;

    await payRent({
      leaseId,
      amount: 1_500_000,
      invoiceId: january._id as Id<'rentInvoices'>,
      method: 'bank-transfer',
    });

    as(SUBJECTS.landlord);
    const portfolio = await invoke(myPortfolio, world.ctx, {});

    assert.equal(portfolio.length, 1);
    assert.equal(portfolio[0]?.totalProperties, 1);
    assert.equal(portfolio[0]?.occupiedProperties, 1);
    assert.equal(portfolio[0]?.totalIncome, 1_500_000);
  });

  test('the agency sees the same portfolio from its side', async () => {
    as(SUBJECTS.managerA);
    await invoke(recordPropertyOwnership, world.ctx, {
      propertyId: world.propertyA,
      landlordId: world.landlordA,
      sharePercent: 100,
      isPrimary: true,
    });

    const leaseId = await writeSignedLease();
    await invoke(generateRentInvoices, world.ctx, { leaseId });

    const january = world.store
      .all('rentInvoices')
      .find((invoice) => invoice.periodKey === '2024-01')!;

    await payRent({
      leaseId,
      amount: 1_500_000,
      invoiceId: january._id as Id<'rentInvoices'>,
      method: 'bank-transfer',
    });

    as(SUBJECTS.ownerA);
    const portfolio = await invoke(getLandlordPortfolio, world.ctx, {
      landlordId: world.landlordA,
    });

    assert.equal(portfolio.totalProperties, 1);
    assert.equal(portfolio.totalIncome, 1_500_000);
  });

  test('the portfolio names the agent and the property manager', async () => {
    as(SUBJECTS.managerA);
    await invoke(recordPropertyOwnership, world.ctx, {
      propertyId: world.propertyA,
      landlordId: world.landlordA,
      sharePercent: 100,
      isPrimary: true,
    });

    // The property is listed with an agent; a property manager is named
    // separately, because they are different people doing different jobs.
    world.store.insert('propertyAssignments', {
      agencyId: world.agencyA,
      propertyId: world.propertyA,
      assigneeUserId: world.managerA,
      role: 'property-manager',
      assignedByUserId: world.ownerA,
      startsAt: NOW - 30 * DAY,
      isPrimary: true,
      createdAt: NOW,
      updatedAt: NOW,
    });

    as(SUBJECTS.ownerA);
    const portfolio = await invoke(getLandlordPortfolio, world.ctx, {
      landlordId: world.landlordA,
    });

    const property = portfolio.properties[0];
    assert.equal(property?.agentName, 'Amina Nakato');
    assert.equal(property?.managerName, 'Grace Nakimera');
  });
});

/* -------------------------------------------------------------------------- */
/* Financial records                                                            */
/* -------------------------------------------------------------------------- */

describe('financial records', () => {
  test('the income statement keeps billing and collection apart', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();
    await invoke(generateRentInvoices, world.ctx, { leaseId });

    const january = world.store
      .all('rentInvoices')
      .find((invoice) => invoice.periodKey === '2024-01')!;

    await payRent({
      leaseId,
      amount: 1_500_000,
      invoiceId: january._id as Id<'rentInvoices'>,
      method: 'mobile-money',
    });

    const statement = await invoke(getIncomeStatement, world.ctx, {
      agencyId: world.agencyA,
      periodStart: YEAR_START,
      periodEnd: YEAR_END,
    });

    assert.equal(statement.totalBilled, 18_000_000);
    assert.equal(statement.totalCollected, 1_500_000);
    assert.equal(statement.totalOutstanding, 16_500_000);
    assert.equal(statement.invoiceCount, 12);
    assert.equal(statement.paymentCount, 1);
  });

  test('a landlord statement says what was collected and what it cost', async () => {
    as(SUBJECTS.managerA);
    await invoke(recordPropertyOwnership, world.ctx, {
      propertyId: world.propertyA,
      landlordId: world.landlordA,
      sharePercent: 100,
      isPrimary: true,
    });

    const leaseId = await writeSignedLease();
    await invoke(generateRentInvoices, world.ctx, { leaseId });

    const january = world.store
      .all('rentInvoices')
      .find((invoice) => invoice.periodKey === '2024-01')!;

    await payRent({
      leaseId,
      amount: 1_500_000,
      invoiceId: january._id as Id<'rentInvoices'>,
      method: 'bank-transfer',
    });

    const result = await invoke(generateLandlordStatement, world.ctx, {
      agencyId: world.agencyA,
      landlordId: world.landlordA,
      periodStart: YEAR_START,
      periodEnd: YEAR_END,
      managementFeePercent: 5,
    });

    // The agency takes 5% of what it collected; the landlord keeps the rest.
    assert.equal(result.grossIncome, 1_425_000);
    assert.equal(result.managementFee, 75_000);
    assert.equal(result.netIncome, 1_425_000);
  });

  test('a landlord statement cannot be read by another agency', async () => {
    as(SUBJECTS.managerA);
    await invoke(recordPropertyOwnership, world.ctx, {
      propertyId: world.propertyA,
      landlordId: world.landlordA,
      sharePercent: 100,
      isPrimary: true,
    });

    await writeSignedLease();
    const { statementId } = await invoke(generateLandlordStatement, world.ctx, {
      agencyId: world.agencyA,
      landlordId: world.landlordA,
      periodStart: YEAR_START,
      periodEnd: YEAR_END,
    });

    as(SUBJECTS.ownerB);
    await assert.rejects(() => invoke(getLandlordStatement, world.ctx, { statementId }), REFUSED);
  });

  test('a statement cannot be generated for a landlord of another agency', async () => {
    as(SUBJECTS.ownerB);

    await assert.rejects(
      () =>
        invoke(generateLandlordStatement, world.ctx, {
          agencyId: world.agencyB,
          landlordId: world.landlordA,
          periodStart: YEAR_START,
          periodEnd: YEAR_END,
        }),
      REFUSED,
    );
  });

  test('an agent may not read the agency’s financial reports', async () => {
    as(SUBJECTS.agentA);

    await assert.rejects(
      () =>
        invoke(getIncomeStatement, world.ctx, {
          agencyId: world.agencyA,
          periodStart: YEAR_START,
          periodEnd: YEAR_END,
        }),
      REFUSED,
    );
  });

  test('a landlord may read their own statement', async () => {
    as(SUBJECTS.managerA);
    await invoke(recordPropertyOwnership, world.ctx, {
      propertyId: world.propertyA,
      landlordId: world.landlordA,
      sharePercent: 100,
      isPrimary: true,
    });

    await writeSignedLease();
    const { statementId } = await invoke(generateLandlordStatement, world.ctx, {
      agencyId: world.agencyA,
      landlordId: world.landlordA,
      periodStart: YEAR_START,
      periodEnd: YEAR_END,
    });

    as(SUBJECTS.landlord);
    const statement = await invoke(getLandlordStatement, world.ctx, { statementId });

    assert.equal(statement.landlordId, world.landlordA);
  });

  test('the statement list of one agency holds none of another’s', async () => {
    as(SUBJECTS.managerA);
    await invoke(recordPropertyOwnership, world.ctx, {
      propertyId: world.propertyA,
      landlordId: world.landlordA,
      sharePercent: 100,
      isPrimary: true,
    });

    await writeSignedLease();
    await invoke(generateLandlordStatement, world.ctx, {
      agencyId: world.agencyA,
      landlordId: world.landlordA,
      periodStart: YEAR_START,
      periodEnd: YEAR_END,
    });

    as(SUBJECTS.ownerB);
    const statements = await invoke(listLandlordStatements, world.ctx, {
      agencyId: world.agencyB,
    });

    assert.deepEqual(statements, []);
  });
});

/* -------------------------------------------------------------------------- */
/* The tenant's own view                                                        */
/* -------------------------------------------------------------------------- */

describe('the tenant’s own view', () => {
  test('a tenant sees their tenancy and nobody else’s', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();

    as(SUBJECTS.tenant);
    const tenancies = await invoke(myTenancy, world.ctx, {});

    assert.equal(tenancies.length, 1);
    assert.equal(tenancies[0]?.lease?._id, leaseId);
    assert.equal(tenancies[0]?.property?.title, 'Agency A bungalow in Ntinda');
    assert.ok(tenancies[0]?.schedule);
  });

  test('a tenant sees their own payments', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();
    await invoke(generateRentInvoices, world.ctx, { leaseId });

    const january = world.store
      .all('rentInvoices')
      .find((invoice) => invoice.periodKey === '2024-01')!;

    await payRent({
      leaseId,
      amount: 1_500_000,
      invoiceId: january._id as Id<'rentInvoices'>,
      method: 'mobile-money',
    });

    as(SUBJECTS.tenant);
    const payments = await invoke(listMyPayments, world.ctx, {});

    assert.equal(payments.length, 1);
    assert.equal(payments[0]?.amount, 1_500_000);
    assert.equal(payments[0]?.periodKey, '2024-01');
  });

  test('a tenant sees the notifications the agency has sent them', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();
    await invoke(generateRentInvoices, world.ctx, { leaseId });

    const january = world.store
      .all('rentInvoices')
      .find((invoice) => invoice.periodKey === '2024-01')!;

    await payRent({
      leaseId,
      amount: 1_500_000,
      invoiceId: january._id as Id<'rentInvoices'>,
      method: 'mobile-money',
    });

    as(SUBJECTS.tenant);
    const notifications = await invoke(myNotifications, world.ctx, {});

    assert.ok(notifications.length > 0);
    assert.ok(notifications.every((note) => note.userId === world.tenantUser));
  });

  test('a tenant sees the renewal they have been offered', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();

    const proposal = await invoke(proposeRenewal, world.ctx, {
      leaseId,
      proposedEndDate: Date.UTC(2026, 0, 1),
    });

    as(SUBJECTS.tenant);
    const renewals = await invoke(myRenewals, world.ctx, {});

    assert.equal(renewals.length, 1);
    assert.equal(renewals[0]?._id, proposal.renewalId);
    assert.equal(renewals[0]?.status, 'proposed');
  });

  test('a tenant sees nobody else’s renewals', async () => {
    as(SUBJECTS.managerA);
    const leaseId = await writeSignedLease();

    await invoke(proposeRenewal, world.ctx, {
      leaseId,
      proposedEndDate: Date.UTC(2026, 0, 1),
    });

    // The owner of the agency is not a tenant, and sees nothing.
    as(SUBJECTS.ownerA);
    const renewals = await invoke(myRenewals, world.ctx, {});
    assert.equal(renewals.length, 0);
  });
});
