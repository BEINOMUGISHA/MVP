/**
 * Fixtures for the backend tests.
 *
 * Every test needs a signed-in agent, an agency and — for the permission
 * tests — a second agency the agent has nothing to do with.
 *
 * The membership is the authorisation record, so every person in a fixture
 * who belongs to an agency gets one. The agent profile beside it is
 * presentation only, and is inserted to keep the two in step the way the
 * backend does.
 */
import type { Doc, Id } from '../lib/types.js';
import {
  issueOtp,
  issuePasswordResetCode,
  issuePasswordResetLink,
  recordDeliveryFailure,
} from '../auth.js';
import { authorizeModelCall, recordModelUsage } from '../ai/internal.js';
import { resolveDirectionsContext } from '../maps.js';
import {
  applyPaymentStatusSync,
  applyProviderCallback,
  commitPaymentRefund,
  completePaymentInitiation,
  failPaymentInitiation,
  preparePaymentInitiation,
  preparePaymentRefund,
  preparePaymentStatusSync,
} from '../payments.js';
import {
  completeViewingPaymentStart,
  failViewingPaymentStart,
  prepareViewingStart,
} from '../viewingPayments.js';
import type { ConvexTestStore, TestContext } from './harness.js';
import { createTestContext, createTestStore } from './harness.js';

/**
 * Make the assistant's internal functions available to the actions that call
 * them.
 *
 * An action reaches the database through an internal function, and the
 * harness has to know those functions by name to be able to run them.
 */
export function registerInternalFunctions(store: ConvexTestStore): void {
  store.registerInternal(
    'payments:applyProviderCallback',
    applyProviderCallback as unknown as Parameters<typeof store.registerInternal>[1],
  );
  store.registerInternal(
    'auth:issueOtp',
    issueOtp as unknown as Parameters<typeof store.registerInternal>[1],
  );
  store.registerInternal(
    'auth:issuePasswordResetCode',
    issuePasswordResetCode as unknown as Parameters<typeof store.registerInternal>[1],
  );
  store.registerInternal(
    'auth:issuePasswordResetLink',
    issuePasswordResetLink as unknown as Parameters<typeof store.registerInternal>[1],
  );
  store.registerInternal(
    'auth:recordDeliveryFailure',
    recordDeliveryFailure as unknown as Parameters<typeof store.registerInternal>[1],
  );
  store.registerInternal(
    'ai/internal:authorizeModelCall',
    authorizeModelCall as unknown as Parameters<typeof store.registerInternal>[1],
  );
  store.registerInternal(
    'ai/internal:recordModelUsage',
    recordModelUsage as unknown as Parameters<typeof store.registerInternal>[1],
  );
  store.registerInternal(
    'maps:resolveDirectionsContext',
    resolveDirectionsContext as unknown as Parameters<typeof store.registerInternal>[1],
  );
  store.registerInternal(
    'payments:preparePaymentInitiation',
    preparePaymentInitiation as unknown as Parameters<typeof store.registerInternal>[1],
  );
  store.registerInternal(
    'payments:failPaymentInitiation',
    failPaymentInitiation as unknown as Parameters<typeof store.registerInternal>[1],
  );
  store.registerInternal(
    'payments:completePaymentInitiation',
    completePaymentInitiation as unknown as Parameters<typeof store.registerInternal>[1],
  );
  store.registerInternal(
    'payments:preparePaymentStatusSync',
    preparePaymentStatusSync as unknown as Parameters<typeof store.registerInternal>[1],
  );
  store.registerInternal(
    'payments:applyPaymentStatusSync',
    applyPaymentStatusSync as unknown as Parameters<typeof store.registerInternal>[1],
  );
  store.registerInternal(
    'payments:preparePaymentRefund',
    preparePaymentRefund as unknown as Parameters<typeof store.registerInternal>[1],
  );
  store.registerInternal(
    'payments:commitPaymentRefund',
    commitPaymentRefund as unknown as Parameters<typeof store.registerInternal>[1],
  );
  store.registerInternal(
    'viewingPayments:prepareViewingStart',
    prepareViewingStart as unknown as Parameters<typeof store.registerInternal>[1],
  );
  store.registerInternal(
    'viewingPayments:failViewingPaymentStart',
    failViewingPaymentStart as unknown as Parameters<typeof store.registerInternal>[1],
  );
  store.registerInternal(
    'viewingPayments:completeViewingPaymentStart',
    completeViewingPaymentStart as unknown as Parameters<typeof store.registerInternal>[1],
  );
}

/** The identity a signed-in user is resolved by. */
export const AGENT_SUBJECT = 'auth|agent-1';
export const OTHER_AGENT_SUBJECT = 'auth|agent-2';
export const OWNER_SUBJECT = 'auth|owner-1';

/** A world with one agency, one agent and one owner. */
export interface World {
  store: ConvexTestStore;
  ctx: TestContext;
  agencyId: Id<'agencies'>;
  agentId: Id<'users'>;
  ownerId: Id<'users'>;
  rivalAgencyId: Id<'agencies'>;
  rivalAgentId: Id<'users'>;
}

/**
 * Build a test world.
 *
 * The documents are written straight into the store rather than through a
 * mutation, because the tests are about the listing lifecycle and not about
 * how an agency or an agent is created.
 */
export function createWorld(): World {
  const store = createTestStore();
  registerInternalFunctions(store);
  const ctx = createTestContext(store);

  const timestamp = 1700000000000;

  const agencyId = store.insert('agencies', {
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

  const rivalAgencyId = store.insert('agencies', {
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

  // Every agency in the platform is on a plan; these worlds need one so that
  // the tests are about listings and tenancy rather than about billing.
  giveTestSubscription(store, [agencyId, rivalAgencyId]);

  const agentId = store.insert('users', {
    email: 'agent@nakaseroproperties.test',
    phone: '+256772100001',
    fullName: 'Amina Nakato',
    role: 'agent',
    isVerified: true,
    isSuspended: false,
    kycStatus: 'verified',
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  const ownerId = store.insert('users', {
    email: 'owner@nakaseroproperties.test',
    phone: '+256772100002',
    fullName: 'Brian Kalyango',
    role: 'agency-owner',
    isVerified: true,
    isSuspended: false,
    kycStatus: 'verified',
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  const rivalAgentId = store.insert('users', {
    email: 'agent@entebbeestates.test',
    phone: '+256772100003',
    fullName: 'Sarah Namboo',
    role: 'agent',
    isVerified: true,
    isSuspended: false,
    kycStatus: 'verified',
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  store.insert('agentProfiles', {
    userId: agentId,
    agencyId,
    slug: 'amina-nakato',
    roles: ['agent'],
    canManageListings: false,
    canManageTeam: false,
    isActive: true,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  store.insert('agentProfiles', {
    userId: ownerId,
    agencyId,
    slug: 'brian-kalyango',
    roles: ['agency-owner'],
    canManageListings: true,
    canManageTeam: true,
    isActive: true,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  store.insert('agentProfiles', {
    userId: rivalAgentId,
    agencyId: rivalAgencyId,
    slug: 'sarah-namboo',
    roles: ['agent'],
    canManageListings: false,
    canManageTeam: false,
    isActive: true,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  // The membership is what actually grants authority inside the agency.
  store.insert('agencyMemberships', {
    userId: agentId,
    agencyId,
    agencyRole: 'agent',
    scope: 'agency',
    canManageListings: false,
    canManageTeam: false,
    isActive: true,
    joinedAt: timestamp,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  store.insert('agencyMemberships', {
    userId: ownerId,
    agencyId,
    agencyRole: 'agency-owner',
    scope: 'agency',
    canManageListings: true,
    canManageTeam: true,
    isActive: true,
    joinedAt: timestamp,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  store.insert('agencyMemberships', {
    userId: rivalAgentId,
    agencyId: rivalAgencyId,
    agencyRole: 'agent',
    scope: 'agency',
    canManageListings: false,
    canManageTeam: false,
    isActive: true,
    joinedAt: timestamp,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  // The user documents are linked to the auth subject the runtime resolves.
  store.patch(agentId, { authSubject: AGENT_SUBJECT });
  store.patch(ownerId, { authSubject: OWNER_SUBJECT });
  store.patch(rivalAgentId, { authSubject: OTHER_AGENT_SUBJECT });

  return {
    store,
    ctx,
    agencyId,
    agentId,
    ownerId,
    rivalAgencyId,
    rivalAgentId,
  };
}

/**
 * Read a listing out of the store.
 *
 * The store holds every table, so the table has to be named for the document
 * to come back typed.
 */
export function readProperty(world: World, id: Id<'properties'>): Doc<'properties'> | null {
  return world.store.get(id) as Doc<'properties'> | null;
}

/** A complete, valid listing input. */
export function listingInput(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    title: 'Three bedroom bungalow in Ntinda',
    description:
      'A well kept bungalow on a quiet road in Ntinda, with a mature garden and secure parking.',
    propertyType: 'house',
    transactionType: 'rent',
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
    address: 'Plot 14, Ntinda Road',
    latitude: 0.3531,
    longitude: 32.6025,
    availabilityStatus: 'available-now',
    amenities: ['water', 'electricity', 'parking'],
    imageUrls: ['https://images.test/ntinda-1.jpg'],
    videoUrls: [],
    ...overrides,
  };
}

/* -------------------------------------------------------------------------- */
/* The security world                                                          */
/* -------------------------------------------------------------------------- */

/**
 * The identities used by the security tests.
 *
 * Two agencies, one of them with every role in it, plus the platform staff
 * and the people who use the platform without working for an agency.
 */
export const SUBJECTS = {
  /** Owner of agency A. */
  agencyAOwner: 'auth|sec-a-owner',
  /** Ordinary agent of agency A. */
  agencyAAgent: 'auth|sec-a-agent',
  /** Manager of agency A. */
  agencyAManager: 'auth|sec-a-manager',
  /** Property manager of agency A, scoped to one property. */
  agencyAPropertyManager: 'auth|sec-a-property-manager',
  /** Owner of agency B. */
  agencyBOwner: 'auth|sec-b-owner',
  /** Ordinary agent of agency B. */
  agencyBAgent: 'auth|sec-b-agent',
  /** A second agent of agency A. */
  agencyAPeerAgent: 'auth|sec-a-peer-agent',
  /** Platform super administrator. */
  superAdmin: 'auth|sec-super-admin',
  /** Platform support administrator. */
  supportAdmin: 'auth|sec-support-admin',
  /** A buyer with an account and no agency membership. */
  buyer: 'auth|sec-buyer',
  /** A tenant with an account and no agency membership. */
  tenantUser: 'auth|sec-tenant',
} as const;

/** Everything the security tests need, across two agencies. */
export interface SecurityWorld {
  store: ConvexTestStore;
  ctx: TestContext;

  /** The first agency — the one the tests treat as "home". */
  agencyA: Id<'agencies'>;
  agencyB: Id<'agencies'>;

  ownerA: Id<'users'>;
  agentA: Id<'users'>;
  /** A second agent of agency A — a colleague of `agentA`, not a tenant. */
  peerAgentA: Id<'users'>;
  managerA: Id<'users'>;
  propertyManagerA: Id<'users'>;

  ownerB: Id<'users'>;
  agentB: Id<'users'>;

  superAdmin: Id<'users'>;
  supportAdmin: Id<'users'>;
  buyer: Id<'users'>;
  tenantUser: Id<'users'>;

  /** A listing owned by agency A. */
  propertyA: Id<'properties'>;
  /** A listing owned by agency B. */
  propertyB: Id<'properties'>;
  /** A second listing owned by agency A, not assigned to the property manager. */
  propertyA2: Id<'properties'>;

  landlordA: Id<'landlords'>;
  landlordB: Id<'landlords'>;
  customerA: Id<'customers'>;
  customerB: Id<'customers'>;

  leaseA: Id<'leases'>;
  leaseB: Id<'leases'>;
  tenantARecord: Id<'tenants'>;
  tenantBRecord: Id<'tenants'>;

  invoiceA: Id<'rentInvoices'>;
  invoiceB: Id<'rentInvoices'>;

  expenseA: Id<'expenses'>;
  expenseB: Id<'expenses'>;

  agreementA: Id<'agreements'>;
  agreementB: Id<'agreements'>;

  offerA: Id<'offers'>;
  offerB: Id<'offers'>;

  commissionA: Id<'commissions'>;
  commissionB: Id<'commissions'>;

  subscriptionA: Id<'subscriptions'>;
  subscriptionB: Id<'subscriptions'>;

  packageA: Id<'viewingPackages'>;
  entitlementA: Id<'passEntitlements'>;
  bookingA: Id<'viewingBookings'>;

  assignmentA: Id<'propertyAssignments'>;
}

/**
 * Build the two-agency world the security tests run against.
 *
 * Every agency-owned record is created twice — once in each agency — so that
 * a test can prove that the copy in the other agency is out of reach.
 */
export function createSecurityWorld(): SecurityWorld {
  const store = createTestStore();
  registerInternalFunctions(store);
  const ctx = createTestContext(store);

  const timestamp = 1700000000000;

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
    commissionRate: 4,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  // Every agency in the platform is on a plan; these worlds need one so that
  // the tests are about tenancy rather than about billing.
  const testPlanId = insertTestPlan(store);

  /** Create an account and, optionally, a membership for it. */
  function makeUser(input: {
    subject: string;
    email: string;
    phone: string;
    fullName: string;
    role: string;
    agencyId?: Id<'agencies'>;
    agencyRole?: string;
    scope?: 'agency' | 'assigned';
    canManageListings?: boolean;
    canManageTeam?: boolean;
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
        scope: input.scope ?? 'agency',
        canManageListings: input.canManageListings ?? false,
        canManageTeam: input.canManageTeam ?? false,
        isActive: true,
        joinedAt: timestamp,
        createdAt: timestamp,
        updatedAt: timestamp,
      });

      store.insert('agentProfiles', {
        userId,
        agencyId: input.agencyId,
        roles: [(input.agencyRole ?? 'agent') as never],
        canManageListings: input.canManageListings ?? false,
        canManageTeam: input.canManageTeam ?? false,
        isActive: true,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    }

    return userId;
  }

  const ownerA = makeUser({
    subject: SUBJECTS.agencyAOwner,
    email: 'owner-a@nakaseroproperties.test',
    phone: '+256772100010',
    fullName: 'Brian Kalyango',
    role: 'agency-owner',
    agencyId: agencyA,
    agencyRole: 'agency-owner',
    canManageListings: true,
    canManageTeam: true,
  });

  const agentA = makeUser({
    subject: SUBJECTS.agencyAAgent,
    email: 'agent-a@nakaseroproperties.test',
    phone: '+256772100011',
    fullName: 'Amina Nakato',
    role: 'agent',
    agencyId: agencyA,
    agencyRole: 'agent',
  });

  const managerA = makeUser({
    subject: SUBJECTS.agencyAManager,
    email: 'manager-a@nakaseroproperties.test',
    phone: '+256772100012',
    fullName: 'Grace Nakimera',
    role: 'agency-manager',
    agencyId: agencyA,
    agencyRole: 'agency-manager',
    canManageListings: true,
  });

  const peerAgentA = makeUser({
    subject: SUBJECTS.agencyAPeerAgent,
    email: 'peer-agent-a@nakaseroproperties.test',
    phone: '+256772100014',
    fullName: 'Isaac Mugisha',
    role: 'agent',
    agencyId: agencyA,
    agencyRole: 'agent',
  });

  const propertyManagerA = makeUser({
    subject: SUBJECTS.agencyAPropertyManager,
    email: 'pm-a@nakaseroproperties.test',
    phone: '+256772100013',
    fullName: 'Peter Ouma',
    role: 'property-manager',
    agencyId: agencyA,
    agencyRole: 'property-manager',
    scope: 'assigned',
  });

  const ownerB = makeUser({
    subject: SUBJECTS.agencyBOwner,
    email: 'owner-b@entebbeestates.test',
    phone: '+256772100020',
    fullName: 'Sarah Namboo',
    role: 'agency-owner',
    agencyId: agencyB,
    agencyRole: 'agency-owner',
    canManageListings: true,
    canManageTeam: true,
  });

  const agentB = makeUser({
    subject: SUBJECTS.agencyBAgent,
    email: 'agent-b@entebbeestates.test',
    phone: '+256772100021',
    fullName: 'Joseph Byaruhanga',
    role: 'agent',
    agencyId: agencyB,
    agencyRole: 'agent',
  });

  const superAdmin = makeUser({
    subject: SUBJECTS.superAdmin,
    email: 'super@webinfo-net.test',
    phone: '+256772100030',
    fullName: 'Ada Namutebi',
    role: 'platform-super-admin',
  });

  const supportAdmin = makeUser({
    subject: SUBJECTS.supportAdmin,
    email: 'support@webinfo-net.test',
    phone: '+256772100031',
    fullName: 'Tom Wasswa',
    role: 'platform-support-admin',
  });

  const buyer = makeUser({
    subject: SUBJECTS.buyer,
    email: 'buyer@webinfo-net.test',
    phone: '+256772100040',
    fullName: 'Rita Kato',
    role: 'buyer',
  });

  const tenantUser = makeUser({
    subject: SUBJECTS.tenantUser,
    email: 'tenant@webinfo-net.test',
    phone: '+256772100041',
    fullName: 'Samuel Okello',
    role: 'tenant',
  });

  /* ---------------------------------------------------------------------- */
  /* Listings                                                               */
  /* ---------------------------------------------------------------------- */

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
  const propertyA2 = makeProperty(agencyA, agentA, 'Agency A bungalow in Bugolobi');
  const propertyB = makeProperty(agencyB, agentB, 'Agency B bungalow in Entebbe');

  const assignmentA = store.insert('propertyAssignments', {
    agencyId: agencyA,
    propertyId: propertyA,
    assigneeUserId: propertyManagerA,
    role: 'property-manager',
    assignedByUserId: ownerA,
    startsAt: timestamp,
    isPrimary: true,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  /* ---------------------------------------------------------------------- */
  /* CRM                                                                    */
  /* ---------------------------------------------------------------------- */

  function makeLandlord(agencyId: Id<'agencies'>, fullName: string): Id<'landlords'> {
    return store.insert('landlords', {
      agencyId,
      fullName,
      email: `${fullName.split(' ')[0]?.toLowerCase()}@landlord.test`,
      phone: '+256772200001',
      nationalIdNumber: 'CMR-1234-5678-9012',
      tinNumber: 'TIN-001122',
      bankName: 'Stanbic Uganda',
      bankAccountName: fullName,
      bankAccountNumber: '9030001234567',
      isVerified: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  }

  const landlordA = makeLandlord(agencyA, 'Alice Namutebi');
  const landlordB = makeLandlord(agencyB, 'Bob Kiwanuka');

  function makeCustomer(
    agencyId: Id<'agencies'>,
    fullName: string,
    userId?: Id<'users'>,
  ): Id<'customers'> {
    return store.insert('customers', {
      agencyId,
      userId,
      fullName,
      email: `${fullName.split(' ')[0]?.toLowerCase()}@customer.test`,
      phone: '+256772300001',
      type: 'buyer',
      budgetMin: 500_000_000,
      budgetMax: 900_000_000,
      currency: 'UGX',
      nationalIdNumber: 'CMR-9999-8888-7777',
      kycStatus: 'verified',
      isArchived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  }

  const customerA = makeCustomer(agencyA, 'Carol Namukasa', buyer);
  const customerB = makeCustomer(agencyB, 'David Ssempebwa');

  /* ---------------------------------------------------------------------- */
  /* Tenancy                                                                */
  /* ---------------------------------------------------------------------- */

  const tenantARecord = store.insert('tenants', {
    agencyId: agencyA,
    propertyId: propertyA,
    userId: tenantUser,
    fullName: 'Samuel Okello',
    phone: '+256772100041',
    nationalIdNumber: 'CMR-5555-4444-3333',
    kycStatus: 'verified',
    status: 'active',
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  const tenantBRecord = store.insert('tenants', {
    agencyId: agencyB,
    propertyId: propertyB,
    fullName: 'Eve Nakato',
    phone: '+256772400001',
    nationalIdNumber: 'CMR-6666-5555-4444',
    kycStatus: 'verified',
    status: 'active',
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  function makeLease(
    agencyId: Id<'agencies'>,
    propertyId: Id<'properties'>,
    tenantId: Id<'tenants'>,
  ): Id<'leases'> {
    return store.insert('leases', {
      agencyId,
      propertyId,
      tenantId,
      rentAmount: 1_500_000,
      paymentPeriod: 'monthly',
      securityDeposit: 3_000_000,
      startDate: timestamp,
      endDate: timestamp + 365 * 24 * 60 * 60 * 1000,
      escalationPercent: 5,
      status: 'active',
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  }

  const leaseA = makeLease(agencyA, propertyA, tenantARecord);
  const leaseB = makeLease(agencyB, propertyB, tenantBRecord);

  function makeInvoice(
    agencyId: Id<'agencies'>,
    leaseId: Id<'leases'>,
    tenantId: Id<'tenants'>,
  ): Id<'rentInvoices'> {
    return store.insert('rentInvoices', {
      agencyId,
      leaseId,
      tenantId,
      invoiceNumber: 'INV-00001',
      periodStart: timestamp,
      periodEnd: timestamp + 30 * 24 * 60 * 60 * 1000,
      amount: 1_500_000,
      amountPaid: 0,
      balance: 1_500_000,
      currency: 'UGX',
      status: 'issued',
      dueDate: timestamp + 7 * 24 * 60 * 60 * 1000,
      issuedAt: timestamp,
      periodKey: '2023-11',
      lateFee: 0,
      daysLate: 0,
      lineItems: [{ label: 'Rent 2023-11', amount: 1_500_000 }],
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  }

  const invoiceA = makeInvoice(agencyA, leaseA, tenantARecord);
  const invoiceB = makeInvoice(agencyB, leaseB, tenantBRecord);

  /* ---------------------------------------------------------------------- */
  /* Money                                                                  */
  /* ---------------------------------------------------------------------- */

  function makeExpense(agencyId: Id<'agencies'>, propertyId: Id<'properties'>): Id<'expenses'> {
    return store.insert('expenses', {
      agencyId,
      propertyId,
      category: 'maintenance',
      description: 'Replaced the borehole pump',
      amount: 450_000,
      currency: 'UGX',
      incurredOn: timestamp,
      recordedByUserId: ownerA,
      status: 'pending',
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  }

  const expenseA = makeExpense(agencyA, propertyA);
  const expenseB = makeExpense(agencyB, propertyB);

  function makeAgreement(agencyId: Id<'agencies'>, propertyId: Id<'properties'>): Id<'agreements'> {
    return store.insert('agreements', {
      agencyId,
      propertyId,
      type: 'management',
      title: 'Management agreement',
      status: 'draft',
      documentUrl: 'https://documents.test/agreement.pdf',
      currency: 'UGX',
      createdByUserId: ownerA,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  }

  const agreementA = makeAgreement(agencyA, propertyA);
  const agreementB = makeAgreement(agencyB, propertyB);

  function makeOffer(agencyId: Id<'agencies'>, propertyId: Id<'properties'>): Id<'offers'> {
    return store.insert('offers', {
      agencyId,
      propertyId,
      amount: 850_000_000,
      currency: 'UGX',
      offeredBy: 'buyer',
      status: 'submitted',
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  }

  const offerA = makeOffer(agencyA, propertyA);
  const offerB = makeOffer(agencyB, propertyB);

  function makeCommission(
    agencyId: Id<'agencies'>,
    propertyId: Id<'properties'>,
  ): Id<'commissions'> {
    return store.insert('commissions', {
      agencyId,
      propertyId,
      type: 'agency',
      basis: 'sale',
      amount: 42_500_000,
      rate: 5,
      currency: 'UGX',
      status: 'projected',
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  }

  const commissionA = makeCommission(agencyA, propertyA);
  const commissionB = makeCommission(agencyB, propertyB);

  function makeSubscription(agencyId: Id<'agencies'>): Id<'subscriptions'> {
    return store.insert('subscriptions', {
      agencyId,
      planId: testPlanId,
      planCode: 'test',
      planName: 'Test plan',
      status: 'active',
      billingCycle: 'monthly',
      amount: 450_000,
      currency: 'UGX',
      limits: TEST_LIMITS,
      capabilities: TEST_CAPABILITIES,
      currentPeriodStart: Date.now(),
      currentPeriodEnd: Date.now() + 100 * 365 * 24 * 60 * 60 * 1000,
      cancelAtPeriodEnd: false,
      renewalCount: 0,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  }

  const subscriptionA = makeSubscription(agencyA);
  const subscriptionB = makeSubscription(agencyB);

  /* ---------------------------------------------------------------------- */
  /* Viewings                                                               */
  /* ---------------------------------------------------------------------- */

  const packageA = store.insert('viewingPackages', {
    agencyId: agencyA,
    packageType: 'three-property',
    scope: 'agency',
    name: 'Three viewings',
    price: 50_000,
    currency: 'UGX',
    credits: 3,
    validityDays: 60,
    isActive: true,
    isPublished: true,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  const entitlementA = store.insert('passEntitlements', {
    agencyId: agencyA,
    packageId: packageA,
    userId: buyer,
    creditsTotal: 3,
    creditsReserved: 1,
    creditsConsumed: 0,
    status: 'active',
    issuedAt: timestamp,
    expiresAt: timestamp + 60 * 24 * 60 * 60 * 1000,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  const bookingA = store.insert('viewingBookings', {
    agencyId: agencyA,
    propertyId: propertyA,
    entitlementId: entitlementA,
    creditState: 'reserved',
    userId: buyer,
    guestName: 'Rita Kato',
    guestPhone: '+256772100040',
    scheduledFor: timestamp + 86_400_000,
    slot: 'morning',
    status: 'confirmed',
    reservedAt: timestamp,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  store.insert('viewingCreditLedger', {
    agencyId: agencyA,
    entitlementId: entitlementA,
    userId: buyer,
    bookingId: bookingA,
    availableDelta: -1,
    reservedDelta: 1,
    consumedDelta: 0,
    availableAfter: 2,
    reservedAfter: 1,
    consumedAfter: 0,
    reason: 'reserve',
    performedByUserId: agentA,
    createdAt: timestamp,
  });

  return {
    store,
    ctx,
    agencyA,
    agencyB,
    ownerA,
    agentA,
    peerAgentA,
    managerA,
    propertyManagerA,
    ownerB,
    agentB,
    superAdmin,
    supportAdmin,
    buyer,
    tenantUser,
    propertyA,
    propertyA2,
    propertyB,
    landlordA,
    landlordB,
    customerA,
    customerB,
    leaseA,
    leaseB,
    tenantARecord,
    tenantBRecord,
    invoiceA,
    invoiceB,
    expenseA,
    expenseB,
    agreementA,
    agreementB,
    offerA,
    offerB,
    commissionA,
    commissionB,
    subscriptionA,
    subscriptionB,
    packageA,
    entitlementA,
    bookingA,
    assignmentA,
  };
}

/* -------------------------------------------------------------------------- */
/* The viewing world                                                           */
/* -------------------------------------------------------------------------- */

/**
 * The identities the viewing tests sign in as.
 */
export const VIEWING_SUBJECTS = {
  /** The agent who hosts the viewings. */
  agent: 'auth|viewing-agent',
  /** The customer who books the viewings. */
  customer: 'auth|viewing-customer',
  /** A second customer, with a pass of their own. */
  otherCustomer: 'auth|viewing-other-customer',
} as const;

/**
 * The world the viewing tests run against.
 *
 * It has one agency, one agent, two customers and two listings that sit on a
 * map, so that the gate between an exact address and an approximate point can
 * be exercised for real.
 */
export interface ViewingWorld {
  store: ConvexTestStore;
  ctx: TestContext;
  agencyId: Id<'agencies'>;
  agentId: Id<'users'>;
  customerId: Id<'users'>;
  otherCustomerId: Id<'users'>;
  /** The listing the customer books. */
  propertyId: Id<'properties'>;
  /** A second listing of the same agent, for the multi-property booking. */
  secondPropertyId: Id<'properties'>;
  packageId: Id<'viewingPackages'>;
  /** The pass the customer books with. */
  entitlementId: Id<'passEntitlements'>;
  /** The pass of the second customer. */
  otherEntitlementId: Id<'passEntitlements'>;
}

/**
 * Build the viewing world.
 *
 * The pass is issued with a real expiry — a year out — so that the tests that
 * need an expired pass can move it into the past themselves, and the tests
 * that need a live pass are not fighting the wall clock.
 */
export function createViewingWorld(): ViewingWorld {
  const store = createTestStore();
  registerInternalFunctions(store);
  const ctx = createTestContext(store);

  const timestamp = 1700000000000;
  const year = 365 * 24 * 60 * 60 * 1000;

  const agencyId = store.insert('agencies', {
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

  // Every agency in the platform is on a plan.
  giveTestSubscription(store, [agencyId]);

  const agentId = store.insert('users', {
    email: 'agent@nakaseroproperties.test',
    phone: '+256772000010',
    fullName: 'Grace Nakato',
    role: 'agent',
    authSubject: VIEWING_SUBJECTS.agent,
    isVerified: true,
    isSuspended: false,
    kycStatus: 'verified',
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  store.insert('agencyMemberships', {
    userId: agentId,
    agencyId,
    agencyRole: 'agent',
    scope: 'agency',
    canManageListings: true,
    canManageTeam: false,
    isActive: true,
    joinedAt: timestamp,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  const customerId = store.insert('users', {
    email: 'customer@example.test',
    phone: '+256772000020',
    fullName: 'Rita Kato',
    role: 'buyer',
    authSubject: VIEWING_SUBJECTS.customer,
    isVerified: true,
    isSuspended: false,
    kycStatus: 'verified',
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  const otherCustomerId = store.insert('users', {
    email: 'other@example.test',
    phone: '+256772000021',
    fullName: 'Peter Mwangi',
    role: 'buyer',
    authSubject: VIEWING_SUBJECTS.otherCustomer,
    isVerified: true,
    isSuspended: false,
    kycStatus: 'verified',
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  function makeProperty(title: string, latitude: number, longitude: number): Id<'properties'> {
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
      address: '12 Acacia Road, Ntinda',
      latitude,
      longitude,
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

  const propertyId = makeProperty('Bungalow in Ntinda', 0.3476, 32.5825);
  const secondPropertyId = makeProperty('Bungalow in Bugolobi', 0.3156, 32.5756);

  const packageId = store.insert('viewingPackages', {
    agencyId,
    packageType: 'three-property',
    scope: 'agency',
    name: 'Three viewings',
    description: 'Three property viewings with one agency.',
    price: 50_000,
    currency: 'UGX',
    credits: 5,
    validityDays: 365,
    isActive: true,
    isPublished: true,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  function issuePass(userId: Id<'users'>): Id<'passEntitlements'> {
    return store.insert('passEntitlements', {
      agencyId,
      packageId,
      userId,
      creditsTotal: 5,
      creditsReserved: 0,
      creditsConsumed: 0,
      status: 'active',
      issuedAt: timestamp,
      expiresAt: Date.now() + year,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  }

  const entitlementId = issuePass(customerId);
  const otherEntitlementId = issuePass(otherCustomerId);

  return {
    store,
    ctx,
    agencyId,
    agentId,
    customerId,
    otherCustomerId,
    propertyId,
    secondPropertyId,
    packageId,
    entitlementId,
    otherEntitlementId,
  };
}

/* -------------------------------------------------------------------------- */
/* The subscription world                                                      */
/* -------------------------------------------------------------------------- */

/**
 * The allowances of the test plan.
 *
 * Deliberately generous: these worlds exist to test listings, tenancy and
 * payments, so the allowances must not get in the way.
 */
const TEST_LIMITS = {
  maxProperties: 1000,
  maxActiveListings: 1000,
  maxTeamMembers: 1000,
  maxBranches: 1000,
  maxLandlords: 1000,
  maxViewingsPerMonth: 100_000,
  maxReportExportsPerMonth: 100_000,
};

/** Every capability, so that the tests are not gated by the plan. */
const TEST_CAPABILITIES = [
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
];

/**
 * Put an agency on a plan.
 *
 * Every agency in the platform has one — the platform provisions a trial when
 * an agency is created — so the test worlds have to have one too. Without it
 * the agency would be read-only, and every test that writes would be testing
 * the subscription rather than what it means to test.
 *
 * The plan here is deliberately generous. These worlds exist to test
 * listings, tenancy and payments; the allowances must not get in the way. The
 * subscription tests build their own world with tight limits, where the
 * allowances *are* the subject.
 */
export function insertTestPlan(store: ConvexTestStore): Id<'plans'> {
  const timestamp = 1700000000000;

  return store.insert('plans', {
    code: 'test',
    name: 'Test plan',
    description: 'A generous plan, used only by the test suite.',
    features: [],
    rank: 1,
    isActive: true,
    isPublic: false,
    monthlyPrice: 0,
    annualPrice: 0,
    currency: 'UGX',
    trialDays: 0,
    gracePeriodDays: 0,
    limits: TEST_LIMITS,
    capabilities: TEST_CAPABILITIES,
    createdAt: timestamp,
    updatedAt: timestamp,
  });
}

/**
 * Put an agency on a plan.
 *
 * Every agency in the platform has one — the platform provisions a trial when
 * an agency is created — so the test worlds have to have one too. Without it
 * the agency would be read-only, and every test that writes would be testing
 * the subscription rather than what it means to test.
 *
 * The plan here is deliberately generous. These worlds exist to test
 * listings, tenancy and payments; the allowances must not get in the way. The
 * subscription tests build their own world with tight limits, where the
 * allowances *are* the subject.
 */
export function giveTestSubscription(
  store: ConvexTestStore,
  agencyIds: Id<'agencies'>[],
): { planId: Id<'plans'>; subscriptionIds: Id<'subscriptions'>[] } {
  const timestamp = 1700000000000;

  const planId = insertTestPlan(store);

  // The period is measured against the real clock, not the fixture's fixed
  // timestamp: a subscription whose period has already ended would make the
  // agency read-only, which is the opposite of what these worlds are for.
  const periodStart = Date.now();
  const periodEnd = periodStart + 100 * 365 * 24 * 60 * 60 * 1000;

  const subscriptionIds: Id<'subscriptions'>[] = [];

  for (const agencyId of agencyIds) {
    subscriptionIds.push(
      store.insert('subscriptions', {
        agencyId,
        planId,
        planCode: 'test',
        planName: 'Test plan',
        status: 'active',
        billingCycle: 'monthly',
        amount: 0,
        currency: 'UGX',
        limits: TEST_LIMITS,
        capabilities: TEST_CAPABILITIES,
        currentPeriodStart: periodStart,
        currentPeriodEnd: periodEnd,
        cancelAtPeriodEnd: false,
        renewalCount: 0,
        createdAt: timestamp,
        updatedAt: timestamp,
      }),
    );
  }

  return { planId, subscriptionIds };
}

/**
 * The identities used by the subscription tests.
 *
 * An agency owner, a colleague who cannot change the billing, and the
 * platform's own administrator — who configures the catalogue but has no
 * authority over an individual agency's plan.
 */
export const SUBSCRIPTION_SUBJECTS = {
  /** The owner of the agency, who holds `subscription:manage`. */
  owner: 'auth|sub-owner',
  /** A colleague of the owner, who does not. */
  colleague: 'auth|sub-colleague',
  /** The platform's administrator. */
  platformAdmin: 'auth|sub-platform-admin',
} as const;

/** Everything the subscription tests need. */
export interface SubscriptionWorld {
  store: ConvexTestStore;
  ctx: TestContext;

  agencyId: Id<'agencies'>;
  ownerId: Id<'users'>;
  colleagueId: Id<'users'>;
  platformAdminId: Id<'users'>;

  /** The three plans the platform ships with. */
  starterPlanId: Id<'plans'>;
  professionalPlanId: Id<'plans'>;
  enterprisePlanId: Id<'plans'>;

  /** A listing the agency already owns, so that expiry can be shown not to delete it. */
  propertyId: Id<'properties'>;
}

/**
 * The allowances of the Starter plan.
 *
 * They are small on purpose: a test that wants to hit a limit should hit it
 * after one or two records, not after a hundred.
 */
const STARTER_LIMITS = {
  maxProperties: 2,
  maxActiveListings: 1,
  maxTeamMembers: 2,
  maxBranches: 1,
  maxLandlords: 1,
  maxViewingsPerMonth: 5,
  maxReportExportsPerMonth: 5,
};

/** The allowances of the Professional plan. */
const PROFESSIONAL_LIMITS = {
  maxProperties: 50,
  maxActiveListings: 25,
  maxTeamMembers: 10,
  maxBranches: 1,
  maxLandlords: 100,
  maxViewingsPerMonth: 100,
  maxReportExportsPerMonth: 50,
};

/** The allowances of the Enterprise plan — none of them. */
const ENTERPRISE_LIMITS = {
  maxProperties: null,
  maxActiveListings: null,
  maxTeamMembers: null,
  maxBranches: null,
  maxLandlords: null,
  maxViewingsPerMonth: null,
  maxReportExportsPerMonth: null,
};

/**
 * Build a world with an agency, its people and the three plans.
 *
 * The agency has no subscription yet — the tests subscribe it themselves, so
 * that each one starts from the same place.
 */
export function createSubscriptionWorld(): SubscriptionWorld {
  const store = createTestStore();
  registerInternalFunctions(store);
  const ctx = createTestContext(store);

  const timestamp = 1700000000000;

  const agencyId = store.insert('agencies', {
    name: 'Ntinda Property Partners',
    slug: 'ntinda-property-partners',
    contactEmail: 'hello@ntindapartners.test',
    contactPhone: '+256772000009',
    isVerified: true,
    isActive: true,
    commissionRate: 5,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  const ownerId = store.insert('users', {
    email: 'owner@ntindapartners.test',
    phone: '+256772100009',
    fullName: 'Sarah Namukasa',
    role: 'agency-owner',
    isVerified: true,
    isSuspended: false,
    kycStatus: 'verified',
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  const colleagueId = store.insert('users', {
    email: 'colleague@ntindapartners.test',
    phone: '+256772100010',
    fullName: 'Daniel Okello',
    role: 'agent',
    isVerified: true,
    isSuspended: false,
    kycStatus: 'verified',
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  const platformAdminId = store.insert('users', {
    email: 'admin@webinfo-net.test',
    phone: '+256772100011',
    fullName: 'Platform Administrator',
    role: 'platform-super-admin',
    isVerified: true,
    isSuspended: false,
    kycStatus: 'verified',
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  store.insert('agencyMemberships', {
    userId: ownerId,
    agencyId,
    agencyRole: 'agency-owner',
    scope: 'agency',
    canManageListings: true,
    canManageTeam: true,
    isActive: true,
    joinedAt: timestamp,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  store.insert('agencyMemberships', {
    userId: colleagueId,
    agencyId,
    agencyRole: 'agent',
    scope: 'agency',
    canManageListings: false,
    canManageTeam: false,
    isActive: true,
    joinedAt: timestamp,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  store.patch(ownerId, { authSubject: SUBSCRIPTION_SUBJECTS.owner });
  store.patch(colleagueId, { authSubject: SUBSCRIPTION_SUBJECTS.colleague });
  store.patch(platformAdminId, { authSubject: SUBSCRIPTION_SUBJECTS.platformAdmin });

  const starterPlanId = store.insert('plans', {
    code: 'starter',
    name: 'Starter',
    description: 'For a small agency taking on its first landlords.',
    features: ['Basic property management', 'Standard listings', 'Basic reports'],
    rank: 10,
    isActive: true,
    isPublic: true,
    monthlyPrice: 150_000,
    annualPrice: 1_500_000,
    currency: 'UGX',
    trialDays: 14,
    gracePeriodDays: 7,
    limits: STARTER_LIMITS,
    capabilities: [],
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  const professionalPlanId = store.insert('plans', {
    code: 'professional',
    name: 'Professional',
    description: 'For a growing agency running viewings and landlords.',
    features: ['Viewing management', 'Landlord management', 'Advanced reports'],
    rank: 20,
    isActive: true,
    isPublic: true,
    monthlyPrice: 450_000,
    annualPrice: 4_500_000,
    currency: 'UGX',
    trialDays: 14,
    gracePeriodDays: 14,
    limits: PROFESSIONAL_LIMITS,
    capabilities: ['viewing-management', 'landlord-management', 'advanced-reports'],
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  const enterprisePlanId = store.insert('plans', {
    code: 'enterprise',
    name: 'Enterprise',
    description: 'For an established agency with several branches.',
    features: ['Custom limits', 'Multiple branches', 'Priority support'],
    rank: 30,
    isActive: true,
    isPublic: true,
    monthlyPrice: 1_200_000,
    annualPrice: 12_000_000,
    currency: 'UGX',
    trialDays: 30,
    gracePeriodDays: 30,
    limits: ENTERPRISE_LIMITS,
    capabilities: [
      'viewing-management',
      'landlord-management',
      'advanced-reports',
      'multiple-branches',
      'advanced-permissions',
      'advanced-analytics',
      'priority-support',
      'advanced-integrations',
      'custom-limits',
    ],
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  const propertyId = store.insert('properties', {
    agencyId,
    agentId: ownerId,
    title: 'Three bedroom bungalow in Ntinda',
    description:
      'A well kept bungalow on a quiet road in Ntinda, with a mature garden and secure parking.',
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
    imageUrls: ['https://images.test/ntinda-1.jpg'],
    videoUrls: [],
    viewCount: 0,
    inquiryCount: 0,
    favoriteCount: 0,
    isFeatured: false,
    isVerified: true,
    verificationStatus: 'verified',
    isArchived: false,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  return {
    store,
    ctx,
    agencyId,
    ownerId,
    colleagueId,
    platformAdminId,
    starterPlanId,
    professionalPlanId,
    enterprisePlanId,
    propertyId,
  };
}

/**
 * Give the agency another listing.
 *
 * The subscription tests need an agency that is using more than a plan allows
 * — a downgrade is refused when the agency is over its new allowance — so
 * they need to be able to add listings without going through the mutation.
 */
export function insertProperty(world: SubscriptionWorld, title: string): Id<'properties'> {
  const timestamp = 1700000000000;

  return world.store.insert('properties', {
    agencyId: world.agencyId,
    agentId: world.ownerId,
    title,
    description: 'A neat property with water, electricity and a secure compound.',
    propertyType: 'house',
    transactionType: 'rent',
    status: 'draft',
    rentAmount: 1_000_000,
    currency: 'UGX',
    paymentPeriod: 'monthly',
    negotiability: 'negotiable',
    bedrooms: 3,
    bathrooms: 2,
    sizeSqm: 150,
    parkingSpaces: 1,
    furnishing: 'semi-furnished',
    district: 'Kampala',
    city: 'Kampala',
    area: 'Ntinda',
    availabilityStatus: 'available-now',
    amenities: ['water'],
    imageUrls: [],
    videoUrls: [],
    viewCount: 0,
    inquiryCount: 0,
    favoriteCount: 0,
    isFeatured: false,
    isVerified: false,
    verificationStatus: 'unverified',
    isArchived: false,
    createdAt: timestamp,
    updatedAt: timestamp,
  });
}

/**
 * Put the agency on a plan, directly in the store.
 *
 * The tests that care about how a subscription is *made* use the mutation;
 * the ones that care about what happens afterwards start from here, so that
 * they are not all testing the same thing.
 */
export function giveSubscription(
  world: SubscriptionWorld,
  options: {
    planId: Id<'plans'>;
    planCode: string;
    planName: string;
    limits: Record<string, number | null>;
    capabilities?: string[];
    status?: 'trialing' | 'active' | 'past-due' | 'grace' | 'cancelled' | 'expired';
    amount?: number;
    currentPeriodStart?: number;
    currentPeriodEnd?: number;
    trialEndsAt?: number;
  },
): Id<'subscriptions'> {
  const timestamp = 1700000000000;

  return world.store.insert('subscriptions', {
    agencyId: world.agencyId,
    planId: options.planId,
    planCode: options.planCode,
    planName: options.planName,
    status: options.status ?? 'active',
    billingCycle: 'monthly',
    amount: options.amount ?? 150_000,
    currency: 'UGX',
    limits: options.limits,
    capabilities: options.capabilities ?? [],
    currentPeriodStart: options.currentPeriodStart ?? timestamp,
    currentPeriodEnd: options.currentPeriodEnd ?? timestamp + 30 * 24 * 60 * 60 * 1000,
    trialEndsAt: options.trialEndsAt,
    cancelAtPeriodEnd: false,
    renewalCount: 0,
    createdAt: timestamp,
    updatedAt: timestamp,
  });
}
