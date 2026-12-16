/**
 * The property listing lifecycle.
 *
 * These tests drive the real Convex handlers against an in-memory database
 * that is validated by the real schema, so they cover the rules the platform
 * actually enforces: what a listing may contain, who may change it, and what
 * the public is allowed to see.
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import {
  archiveProperty,
  changePropertyStatus,
  createProperty,
  deleteProperty,
  getProperty,
  getPropertyBySlug,
  listProperties,
  listSimilarProperties,
  restoreProperty,
  setPropertyVerification,
  updateProperty,
} from '../properties.js';

import type { Id } from '../lib/types.js';

import { invoke } from './harness.js';
import {
  AGENT_SUBJECT,
  OTHER_AGENT_SUBJECT,
  OWNER_SUBJECT,
  createWorld,
  listingInput,
  readProperty,
} from './fixtures.js';
import type { World } from './fixtures.js';

let world: World;

const SUPER_ADMIN_SUBJECT = 'auth|test-super-admin';

function signInSuperAdmin(world: World): void {
  const timestamp = 1_700_000_000_000;
  world.store.insert('users', {
    email: 'super@webinfo-net.test',
    phone: '+256772100099',
    fullName: 'Test Super Administrator',
    role: 'platform-super-admin',
    isVerified: true,
    isSuspended: false,
    kycStatus: 'verified',
    authSubject: SUPER_ADMIN_SUBJECT,
    createdAt: timestamp,
    updatedAt: timestamp,
  });
  world.store.signIn(SUPER_ADMIN_SUBJECT);
}

beforeEach(() => {
  world = createWorld();
  world.store.signIn(AGENT_SUBJECT);
});

describe('creating a listing', () => {
  test('creates the listing as a draft', async () => {
    const propertyId = await invoke(createProperty, world.ctx, {
      agencyId: world.agencyId,
      input: listingInput(),
    });

    const property = await readProperty(world, propertyId);

    assert.ok(property);
    assert.equal(property?.status, 'draft');
    assert.equal(property?.title, 'Three bedroom bungalow in Ntinda');
    assert.equal(property?.agencyId, world.agencyId);
    assert.equal(property?.agentId, world.agentId);
    assert.equal(property?.viewCount, 0);
    assert.equal(property?.favoriteCount, 0);
    assert.equal(property?.isVerified, false);
    assert.equal(property?.isArchived, false);
  });

  test('issues a reference in the agency district series', async () => {
    const first = await invoke(createProperty, world.ctx, {
      agencyId: world.agencyId,
      input: listingInput(),
    });

    const second = await invoke(createProperty, world.ctx, {
      agencyId: world.agencyId,
      input: listingInput({ title: 'Another bungalow in Ntinda' }),
    });

    const firstDocument = readProperty(world, first);
    const secondDocument = readProperty(world, second);

    assert.match(String(firstDocument?.reference), /^WIN-KLA-\d{5}$/);
    assert.equal(firstDocument?.reference, 'WIN-KLA-00001');
    assert.equal(secondDocument?.reference, 'WIN-KLA-00002');
  });

  test('keeps a reference the agency supplied', async () => {
    const propertyId = await invoke(createProperty, world.ctx, {
      agencyId: world.agencyId,
      input: listingInput({ reference: 'WIN-KLA-00999' }),
    });

    const property = await readProperty(world, propertyId);
    assert.equal(property?.reference, 'WIN-KLA-00999');
  });

  test('refuses a listing with no price when it is for sale', async () => {
    await assert.rejects(
      () =>
        invoke(createProperty, world.ctx, {
          agencyId: world.agencyId,
          input: listingInput({
            transactionType: 'sale',
            rentAmount: undefined,
            paymentPeriod: undefined,
          }),
        }),
      /price is required/i,
    );
  });

  test('refuses a rental without a rent amount', async () => {
    await assert.rejects(
      () =>
        invoke(createProperty, world.ctx, {
          agencyId: world.agencyId,
          input: listingInput({ rentAmount: undefined }),
        }),
      /rent amount is required/i,
    );
  });

  test('refuses coordinates that are only half given', async () => {
    await assert.rejects(
      () =>
        invoke(createProperty, world.ctx, {
          agencyId: world.agencyId,
          input: listingInput({ longitude: undefined }),
        }),
      /both coordinates/i,
    );
  });

  test('refuses a date for a listing that is available now', async () => {
    await assert.rejects(
      () =>
        invoke(createProperty, world.ctx, {
          agencyId: world.agencyId,
          input: listingInput({ availabilityStatus: 'available-from' }),
        }),
      /becomes available/i,
    );
  });

  test('refuses an agent from another agency', async () => {
    world.store.signIn(OTHER_AGENT_SUBJECT);

    // The refusal names the boundary: the caller is not a member of the
    // agency that owns the data, which is a different thing from being a
    // member who lacks the permission.
    await assert.rejects(
      () =>
        invoke(createProperty, world.ctx, {
          agencyId: world.agencyId,
          input: listingInput(),
        }),
      /not authorised to access this agency/i,
    );
  });

  test('refuses an anonymous caller', async () => {
    world.store.signOut();

    await assert.rejects(
      () =>
        invoke(createProperty, world.ctx, {
          agencyId: world.agencyId,
          input: listingInput(),
        }),
      /sign in/i,
    );
  });
});

describe('editing a listing', () => {
  test('writes only the fields that were sent', async () => {
    const propertyId = await invoke(createProperty, world.ctx, {
      agencyId: world.agencyId,
      input: listingInput(),
    });

    await invoke(updateProperty, world.ctx, {
      propertyId,
      input: { title: 'Renamed bungalow in Ntinda', price: 900_000_000 },
    });

    const property = await readProperty(world, propertyId);

    assert.equal(property?.title, 'Renamed bungalow in Ntinda');
    assert.equal(property?.price, 900_000_000);

    // The fields the edit did not mention keep their values.
    assert.equal(property?.bedrooms, 3);
    assert.equal(property?.rentAmount, 1_500_000);
    assert.equal(property?.area, 'Ntinda');
  });

  test('clears an optional field when it is set to nothing', async () => {
    const propertyId = await invoke(createProperty, world.ctx, {
      agencyId: world.agencyId,
      input: listingInput(),
    });

    await invoke(updateProperty, world.ctx, {
      propertyId,
      input: { area: undefined },
    });

    const property = await readProperty(world, propertyId);
    assert.equal(property?.area, undefined);
  });

  test('lets the owner edit a listing another agent created', async () => {
    const propertyId = await invoke(createProperty, world.ctx, {
      agencyId: world.agencyId,
      input: listingInput(),
    });

    world.store.signIn(OWNER_SUBJECT);

    await invoke(updateProperty, world.ctx, {
      propertyId,
      input: { title: 'Edited by the owner' },
    });

    const property = await readProperty(world, propertyId);
    assert.equal(property?.title, 'Edited by the owner');
  });

  test('refuses an edit from an agent outside the agency', async () => {
    const propertyId = await invoke(createProperty, world.ctx, {
      agencyId: world.agencyId,
      input: listingInput(),
    });

    world.store.signIn(OTHER_AGENT_SUBJECT);

    await assert.rejects(
      () => invoke(updateProperty, world.ctx, { propertyId, input: { title: 'Hijacked' } }),
      /permission|not authorised/i,
    );
  });
});

describe('publishing a listing', () => {
  test('publishes a draft and stamps the publication time', async () => {
    const propertyId = await invoke(createProperty, world.ctx, {
      agencyId: world.agencyId,
      input: listingInput(),
    });

    world.store.signIn(OWNER_SUBJECT);
    await invoke(changePropertyStatus, world.ctx, { propertyId, status: 'published' });

    const property = await readProperty(world, propertyId);

    assert.equal(property?.status, 'published');
    assert.ok(property?.publishedAt);
  });

  test('takes a listing off the market when the status is withdrawn', async () => {
    const propertyId = await invoke(createProperty, world.ctx, {
      agencyId: world.agencyId,
      input: listingInput(),
    });

    world.store.signIn(OWNER_SUBJECT);
    await invoke(changePropertyStatus, world.ctx, { propertyId, status: 'published' });
    await invoke(changePropertyStatus, world.ctx, { propertyId, status: 'rented' });

    const property = await readProperty(world, propertyId);

    assert.equal(property?.status, 'rented');
    assert.equal(property?.publishedAt, undefined);
  });

  test('refuses to publish for an agent without the permission', async () => {
    const propertyId = await invoke(createProperty, world.ctx, {
      agencyId: world.agencyId,
      input: listingInput(),
    });

    // An ordinary agent may create and update, but not publish.
    await assert.rejects(
      () => invoke(changePropertyStatus, world.ctx, { propertyId, status: 'published' }),
      /not authorised|permission/i,
    );
  });

  test('marks a listing as verified', async () => {
    const propertyId = await invoke(createProperty, world.ctx, {
      agencyId: world.agencyId,
      input: listingInput(),
    });

    signInSuperAdmin(world);
    await invoke(setPropertyVerification, world.ctx, { propertyId, isVerified: true });

    const property = await readProperty(world, propertyId);

    assert.equal(property?.isVerified, true);
    assert.equal(property?.verificationStatus, 'verified');
  });
});

describe('searching for listings', () => {
  async function publishListing(
    overrides: Record<string, unknown> = {},
  ): Promise<Id<'properties'>> {
    const propertyId = await invoke(createProperty, world.ctx, {
      agencyId: world.agencyId,
      input: listingInput(overrides),
    });

    world.store.signIn(OWNER_SUBJECT);
    await invoke(changePropertyStatus, world.ctx, { propertyId, status: 'published' });
    world.store.signIn(AGENT_SUBJECT);

    return propertyId;
  }

  test('a draft is invisible to the public', async () => {
    await invoke(createProperty, world.ctx, {
      agencyId: world.agencyId,
      input: listingInput(),
    });

    const results = await invoke(listProperties, world.ctx, { filters: {} });

    assert.equal(results.total, 0);
    assert.equal(results.items.length, 0);
  });

  test('finds a published listing by keyword', async () => {
    await publishListing();
    await publishListing({ title: 'Warehouse in Mukono', propertyType: 'warehouse' });

    const results = await invoke(listProperties, world.ctx, {
      filters: { search: 'warehouse' },
    });

    assert.equal(results.total, 1);
    assert.equal(results.items[0]?.title, 'Warehouse in Mukono');
  });

  test('filters by district, type and price', async () => {
    await publishListing();
    await publishListing({
      title: 'Office space in Kampala',
      propertyType: 'office-space',
      transactionType: 'sale',
      rentAmount: undefined,
      paymentPeriod: undefined,
      price: 400_000_000,
      sizeSqm: 90,
    });

    const byType = await invoke(listProperties, world.ctx, {
      filters: { propertyType: 'office-space' },
    });
    assert.equal(byType.total, 1);

    const byPrice = await invoke(listProperties, world.ctx, {
      filters: { minPrice: 300_000_000 },
    });
    assert.equal(byPrice.total, 1);

    const byDistrict = await invoke(listProperties, world.ctx, {
      filters: { district: 'Wakiso' },
    });
    assert.equal(byDistrict.total, 0);
  });

  test('filters by bedrooms, amenities and furnishing', async () => {
    await publishListing();
    await publishListing({
      title: 'One bedroom flat in Kololo',
      propertyType: 'flat',
      bedrooms: 1,
      bathrooms: 1,
      furnishing: 'furnished',
      amenities: ['water', 'gym'],
    });

    const byBedrooms = await invoke(listProperties, world.ctx, {
      filters: { bedrooms: 2 },
    });
    assert.equal(byBedrooms.total, 1);

    const byAmenity = await invoke(listProperties, world.ctx, {
      filters: { amenities: ['gym'] },
    });
    assert.equal(byAmenity.total, 1);

    const byFurnishing = await invoke(listProperties, world.ctx, {
      filters: { furnishing: 'furnished' },
    });
    assert.equal(byFurnishing.total, 1);
  });

  test('a semi-furnished filter also matches a fully furnished listing', async () => {
    await publishListing({ furnishing: 'furnished' });

    const results = await invoke(listProperties, world.ctx, {
      filters: { furnishing: 'semi-furnished' },
    });

    assert.equal(results.total, 1);
  });

  test('the verified-only filter leaves out unverified listings', async () => {
    await publishListing();

    const unverified = await invoke(listProperties, world.ctx, {
      filters: { verifiedOnly: true },
    });
    assert.equal(unverified.total, 0);

    const propertyId = await publishListing();
    signInSuperAdmin(world);
    await invoke(setPropertyVerification, world.ctx, { propertyId, isVerified: true });

    const verified = await invoke(listProperties, world.ctx, {
      filters: { verifiedOnly: true },
    });
    assert.equal(verified.total, 1);
  });

  test('the availability filter leaves out an occupied listing', async () => {
    await publishListing({ availabilityStatus: 'occupied' });

    const results = await invoke(listProperties, world.ctx, {
      filters: { availableNow: true },
    });

    assert.equal(results.total, 0);
  });

  test('sorts by price', async () => {
    await publishListing({
      title: 'Cheap house',
      transactionType: 'sale',
      rentAmount: undefined,
      paymentPeriod: undefined,
      price: 100_000_000,
    });
    await publishListing({
      title: 'Expensive house',
      transactionType: 'sale',
      rentAmount: undefined,
      paymentPeriod: undefined,
      price: 900_000_000,
    });

    const results = await invoke(listProperties, world.ctx, {
      filters: { sort: 'price-asc' },
    });

    assert.equal(results.items[0]?.title, 'Cheap house');
    assert.equal(results.items[1]?.title, 'Expensive house');
  });

  test('pages through the results with a cursor', async () => {
    for (let index = 0; index < 5; index += 1) {
      await publishListing({ title: `House number ${index}` });
    }

    const firstPage = await invoke(listProperties, world.ctx, {
      filters: { sort: 'newest' },
      limit: 2,
    });

    assert.equal(firstPage.items.length, 2);
    assert.equal(firstPage.total, 5);
    assert.ok(firstPage.continueCursor);

    const secondPage = await invoke(listProperties, world.ctx, {
      filters: { sort: 'newest' },
      limit: 2,
      cursor: firstPage.continueCursor ?? undefined,
    });

    assert.equal(secondPage.items.length, 2);

    const seen = new Set([
      ...firstPage.items.map((item) => item._id),
      ...secondPage.items.map((item) => item._id),
    ]);
    assert.equal(seen.size, 4);
  });

  test('finds the listings that sit inside a map viewport', async () => {
    await publishListing({ latitude: 0.3531, longitude: 32.6025 });
    await publishListing({
      title: 'Far away house',
      latitude: -1.9441,
      longitude: 30.0619,
    });

    const results = await invoke(listProperties, world.ctx, {
      filters: {
        bounds: { north: 0.5, south: 0.2, east: 32.8, west: 32.4 },
      },
    });

    assert.equal(results.total, 1);
    assert.equal(results.items[0]?.title, 'Three bedroom bungalow in Ntinda');
  });

  test('suggests listings that are similar to the one being viewed', async () => {
    const subject = await publishListing();

    await publishListing({
      title: 'Similar bungalow in Ntinda',
      bedrooms: 3,
      bathrooms: 2,
      area: 'Ntinda',
      rentAmount: 1_600_000,
    });

    await publishListing({
      title: 'Warehouse in Jinja',
      propertyType: 'warehouse',
      district: 'Jinja',
      city: 'Jinja',
      area: 'Industrial Park',
      bedrooms: 0,
      bathrooms: 0,
      rentAmount: 5_000_000,
      amenities: [],
    });

    const similar = await invoke(listSimilarProperties, world.ctx, { propertyId: subject });

    assert.equal(similar.length, 1);
    assert.equal(similar[0]?.title, 'Similar bungalow in Ntinda');
  });
});

describe('archiving a listing', () => {
  test('an archived listing leaves the public results but stays in the portfolio', async () => {
    const propertyId = await invoke(createProperty, world.ctx, {
      agencyId: world.agencyId,
      input: listingInput(),
    });

    world.store.signIn(OWNER_SUBJECT);
    await invoke(changePropertyStatus, world.ctx, { propertyId, status: 'published' });

    const before = await invoke(listProperties, world.ctx, { filters: {} });
    assert.equal(before.total, 1);

    await invoke(archiveProperty, world.ctx, { propertyId });

    const after = await invoke(listProperties, world.ctx, { filters: {} });
    assert.equal(after.total, 0);

    // The record itself is still there.
    const property = await readProperty(world, propertyId);
    assert.ok(property);
    assert.equal(property?.isArchived, true);
    assert.ok(property?.archivedAt);
  });

  test('a restored listing comes back to the public results', async () => {
    const propertyId = await invoke(createProperty, world.ctx, {
      agencyId: world.agencyId,
      input: listingInput(),
    });

    world.store.signIn(OWNER_SUBJECT);
    await invoke(changePropertyStatus, world.ctx, { propertyId, status: 'published' });
    await invoke(archiveProperty, world.ctx, { propertyId });
    await invoke(restoreProperty, world.ctx, { propertyId });

    const results = await invoke(listProperties, world.ctx, { filters: {} });

    assert.equal(results.total, 1);
  });

  test('an archived listing is not served on its public page', async () => {
    const propertyId = await invoke(createProperty, world.ctx, {
      agencyId: world.agencyId,
      input: listingInput(),
    });

    world.store.signIn(OWNER_SUBJECT);
    await invoke(changePropertyStatus, world.ctx, { propertyId, status: 'published' });

    const slug = (await readProperty(world, propertyId))?.slug as string;
    await invoke(archiveProperty, world.ctx, { propertyId });

    world.store.signOut();

    const property = await invoke(getPropertyBySlug, world.ctx, { slug });
    assert.equal(property, null);
  });

  test('refuses to archive a listing from another agency', async () => {
    const propertyId = await invoke(createProperty, world.ctx, {
      agencyId: world.agencyId,
      input: listingInput(),
    });

    world.store.signIn(OTHER_AGENT_SUBJECT);

    await assert.rejects(
      () => invoke(archiveProperty, world.ctx, { propertyId }),
      /not authorised|permission/i,
    );
  });
});

describe('deleting a listing', () => {
  test('removes the listing and the media attached to it', async () => {
    const propertyId = await invoke(createProperty, world.ctx, {
      agencyId: world.agencyId,
      input: listingInput(),
    });

    world.store.insert('propertyMedia', {
      agencyId: world.agencyId,
      propertyId,
      kind: 'image',
      url: 'https://images.test/ntinda-1.jpg',
      position: 0,
      isCover: true,
      createdAt: 1700000000000,
    });

    world.store.signIn(OWNER_SUBJECT);
    await invoke(deleteProperty, world.ctx, { propertyId });

    assert.equal(await readProperty(world, propertyId), null);
    assert.equal(world.store.all('propertyMedia').length, 0);
  });

  test('refuses to delete for an agent without the permission', async () => {
    const propertyId = await invoke(createProperty, world.ctx, {
      agencyId: world.agencyId,
      input: listingInput(),
    });

    await assert.rejects(
      () => invoke(deleteProperty, world.ctx, { propertyId }),
      /not authorised|permission/i,
    );

    assert.ok(await readProperty(world, propertyId));
  });
});

describe('reading a single listing', () => {
  test('the owner sees their own draft, the public does not', async () => {
    const propertyId = await invoke(createProperty, world.ctx, {
      agencyId: world.agencyId,
      input: listingInput(),
    });

    world.store.signOut();
    const anonymous = await invoke(getProperty, world.ctx, { propertyId });
    assert.equal(anonymous, null);

    world.store.signIn(AGENT_SUBJECT);
    const own = await invoke(getProperty, world.ctx, { propertyId });
    assert.ok(own);
  });

  test('another agency cannot read a draft', async () => {
    const propertyId = await invoke(createProperty, world.ctx, {
      agencyId: world.agencyId,
      input: listingInput(),
    });

    world.store.signIn(OTHER_AGENT_SUBJECT);
    const result = await invoke(getProperty, world.ctx, { propertyId });

    assert.equal(result, null);
  });
});
