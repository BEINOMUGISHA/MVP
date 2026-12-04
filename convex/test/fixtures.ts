/**
 * Fixtures for the backend tests.
 *
 * Every test needs a signed-in agent, an agency and — for the permission
 * tests — a second agency the agent has nothing to do with.
 */
import type { Doc, Id } from '../lib/types.js';
import type { ConvexTestStore, TestContext } from './harness.js';
import { createTestContext, createTestStore } from './harness.js';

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
