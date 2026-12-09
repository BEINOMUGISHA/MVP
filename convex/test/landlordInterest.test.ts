/**
 * Who hears about a customer, and in what order.
 *
 * The rule the platform runs on is that the agent who owns the listing is told
 * first — always, and the moment the customer makes contact — and that the
 * landlord is told only when the agent decides to tell them.
 *
 * These tests hold that rule in place. It is easy to break by accident: one
 * extra line in a notification helper that notifies the landlord "while we are
 * here" would put a landlord in front of a viewing of their house before the
 * agency had decided the viewing was happening.
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import {
  createPublicInquiry,
  getEnquiry,
  listEnquiries,
  listMyNotifications,
  notifyLandlordOfInquiry,
} from '../inquiries.js';
import { createProperty, changePropertyStatus } from '../properties.js';

import type { Id } from '../lib/types.js';

import { invoke } from './harness.js';
import {
  AGENT_SUBJECT,
  OTHER_AGENT_SUBJECT,
  OWNER_SUBJECT,
  createWorld,
  listingInput,
} from './fixtures.js';
import type { World } from './fixtures.js';

const LANDLORD_SUBJECT = 'auth|landlord-1';
const TIMESTAMP = 1700000000000;

let world: World;

/** The landlord's account, and the landlord's record on the agency's books. */
interface Landlord {
  userId: Id<'users'>;
  landlordId: Id<'landlords'>;
}

/**
 * Give the listing an owner.
 *
 * The link from a listing to its owner is the ownership record rather than a
 * column on the listing, because a property may be co-owned.
 */
function giveTheListingAnOwner(propertyId: Id<'properties'>): Landlord {
  const userId = world.store.insert('users', {
    email: 'landlord@nakaseroproperties.test',
    phone: '+256772100009',
    fullName: 'Grace Nakato',
    role: 'landlord',
    isVerified: true,
    isSuspended: false,
    kycStatus: 'verified',
    authSubject: LANDLORD_SUBJECT,
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
  });

  const landlordId = world.store.insert('landlords', {
    agencyId: world.agencyId,
    userId,
    fullName: 'Grace Nakato',
    email: 'landlord@nakaseroproperties.test',
    phone: '+256772100009',
    isVerified: true,
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
  });

  world.store.insert('propertyOwnerships', {
    agencyId: world.agencyId,
    propertyId,
    landlordId,
    ownershipType: 'freehold',
    sharePercent: 100,
    isPrimary: true,
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
  });

  return { userId, landlordId };
}

/** A published listing the agent owns. */
async function publishedListing(): Promise<Id<'properties'>> {
  const propertyId = await invoke(createProperty, world.ctx, {
    agencyId: world.agencyId,
    input: listingInput(),
  });

  // A new listing is a draft. Only a published listing can be enquired about.
  world.store.signIn(OWNER_SUBJECT);
  await invoke(changePropertyStatus, world.ctx, { propertyId, status: 'published' });
  world.store.signIn(AGENT_SUBJECT);

  return propertyId;
}

/** A customer makes contact. */
async function customerEnquires(propertyId: Id<'properties'>): Promise<Id<'inquiries'>> {
  return await invoke(createPublicInquiry, world.ctx, {
    propertyId,
    input: {
      name: 'Daniel Okello',
      email: 'daniel@example.test',
      phone: '+256772200001',
      message: 'I would like to see this property on Saturday morning if it is free.',
      contactPreference: 'phone',
    },
  });
}

/** The notifications written for one person. */
async function notificationsFor(userId: Id<'users'>) {
  world.store.signIn(
    world.store.all('users').find((user) => user._id === userId)?.authSubject as string,
  );

  return await invoke(listMyNotifications, world.ctx, {});
}

beforeEach(() => {
  world = createWorld();
  world.store.signIn(AGENT_SUBJECT);
});

describe('the agent hears first', () => {
  test('an enquiry notifies the agent who owns the listing', async () => {
    const propertyId = await publishedListing();

    await customerEnquires(propertyId);

    const agentNotifications = await notificationsFor(world.agentId);

    assert.equal(agentNotifications.length, 1);
    assert.equal(agentNotifications[0]?.type, 'inquiry');
    assert.match(String(agentNotifications[0]?.title), /enquiry/i);
  });

  test('an enquiry does not notify the landlord', async () => {
    const propertyId = await publishedListing();
    const landlord = giveTheListingAnOwner(propertyId);

    await customerEnquires(propertyId);

    const landlordNotifications = await notificationsFor(landlord.userId);

    assert.equal(landlordNotifications.length, 0);
  });

  test('the agent is told before the landlord, and the landlord only when asked', async () => {
    const propertyId = await publishedListing();
    const landlord = giveTheListingAnOwner(propertyId);

    const inquiryId = await customerEnquires(propertyId);

    // The agent has been told. The landlord has not.
    const agentNotifications = await notificationsFor(world.agentId);
    const landlordNotifications = await notificationsFor(landlord.userId);

    assert.equal(agentNotifications.length, 1);
    assert.equal(landlordNotifications.length, 0);

    // The agent now decides to tell the landlord.
    world.store.signIn(AGENT_SUBJECT);

    const result = await invoke(notifyLandlordOfInquiry, world.ctx, { inquiryId });

    assert.equal(result.landlordName, 'Grace Nakato');

    const afterwards = await notificationsFor(landlord.userId);

    assert.equal(afterwards.length, 1);
    assert.equal(afterwards[0]?.type, 'inquiry');
    assert.match(String(afterwards[0]?.title), /interested/i);

    // The message says who was told first, so the landlord knows to speak to
    // the agency rather than to the customer.
    assert.match(String(afterwards[0]?.body), /been told first/i);
    assert.match(String(afterwards[0]?.body), /Daniel Okello/);
  });

  test('the landlord is not told twice', async () => {
    const propertyId = await publishedListing();
    giveTheListingAnOwner(propertyId);

    const inquiryId = await customerEnquires(propertyId);

    await invoke(notifyLandlordOfInquiry, world.ctx, { inquiryId });

    await assert.rejects(
      () => invoke(notifyLandlordOfInquiry, world.ctx, { inquiryId }),
      /already been told/i,
    );
  });
});

describe('when there is nobody to tell', () => {
  test('a listing with no owner cannot notify anybody', async () => {
    const propertyId = await publishedListing();

    const inquiryId = await customerEnquires(propertyId);

    await assert.rejects(
      () => invoke(notifyLandlordOfInquiry, world.ctx, { inquiryId }),
      /no landlord on file/i,
    );
  });

  test('a landlord with no account is refused, and the agent gets a number to call', async () => {
    const propertyId = await publishedListing();

    const landlordId = world.store.insert('landlords', {
      agencyId: world.agencyId,
      fullName: 'Peter Mwangi',
      phone: '+256772300002',
      isVerified: true,
      createdAt: TIMESTAMP,
      updatedAt: TIMESTAMP,
    });

    world.store.insert('propertyOwnerships', {
      agencyId: world.agencyId,
      propertyId,
      landlordId,
      ownershipType: 'freehold',
      sharePercent: 100,
      isPrimary: true,
      createdAt: TIMESTAMP,
      updatedAt: TIMESTAMP,
    });

    const inquiryId = await customerEnquires(propertyId);

    await assert.rejects(
      () => invoke(notifyLandlordOfInquiry, world.ctx, { inquiryId }),
      /no account/i,
    );
  });
});

describe('the agent’s list of enquiries', () => {
  test('shows the enquiry and whether the landlord has been told', async () => {
    const propertyId = await publishedListing();
    giveTheListingAnOwner(propertyId);

    const inquiryId = await customerEnquires(propertyId);

    const before = await invoke(listEnquiries, world.ctx, { agencyId: world.agencyId });

    assert.equal(before.length, 1);
    assert.equal(before[0]?.id, inquiryId);
    assert.equal(before[0]?.guestName, 'Daniel Okello');
    assert.equal(before[0]?.landlordName, 'Grace Nakato');
    assert.equal(before[0]?.landlordNotifiedAt, undefined);

    await invoke(notifyLandlordOfInquiry, world.ctx, { inquiryId });

    const after = await invoke(listEnquiries, world.ctx, { agencyId: world.agencyId });

    assert.equal(typeof after[0]?.landlordNotifiedAt, 'number');
  });

  test('one agent cannot reach another agency’s enquiries', async () => {
    const propertyId = await publishedListing();
    await customerEnquires(propertyId);

    world.store.signIn(OTHER_AGENT_SUBJECT);

    await assert.rejects(
      () => invoke(listEnquiries, world.ctx, { agencyId: world.agencyId }),
      /authoris|authoriz|permission|do not have|not allowed/i,
    );
  });

  test('one agent cannot notify another agency’s landlord', async () => {
    const propertyId = await publishedListing();
    giveTheListingAnOwner(propertyId);

    const inquiryId = await customerEnquires(propertyId);

    world.store.signIn(OTHER_AGENT_SUBJECT);

    await assert.rejects(
      () => invoke(notifyLandlordOfInquiry, world.ctx, { inquiryId }),
      /authoris|authoriz|permission|do not have|not allowed/i,
    );
  });

  test('the enquiry can be opened on its own', async () => {
    const propertyId = await publishedListing();
    const inquiryId = await customerEnquires(propertyId);

    const enquiry = await invoke(getEnquiry, world.ctx, { inquiryId });

    assert.equal(enquiry?.id, inquiryId);
    assert.equal(enquiry?.propertyTitle, 'Three bedroom bungalow in Ntinda');
    assert.equal(enquiry?.agentName, 'Amina Nakato');
  });
});
