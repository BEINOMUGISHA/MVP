/**
 * The map gate.
 *
 * The exact address of a listing is the most sensitive thing on the platform:
 * it is where a family lives, and it is not the public's to have. These tests
 * are about the promise that it is only ever released to the people who are
 * entitled to it:
 *
 *  1. a visitor is shown an approximate point, and no address at all;
 *  2. the approximate point is near enough to be useful and stable;
 *  3. a customer with a confirmed viewing is shown the truth;
 *  4. a customer whose viewing was never confirmed is not;
 *  5. a customer whose pass has expired is not;
 *  6. a customer whose booking was cancelled is not;
 *  7. another customer is not;
 *  8. the agency's own staff are;
 *  9. the meeting point is held to the same gate;
 * 10. and the navigation handoff points at the truth only for the entitled.
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { bookViewings, cancelBooking, confirmViewing } from '../viewings.js';
import { listPropertiesOnMap } from '../properties.js';
import { checkMapAccess, getMapLocation, getMeetingPoint, getNavigationHandoff } from '../maps.js';
import { invoke } from './harness.js';
import { type Id } from '../lib/types.js';
import { VIEWING_SUBJECTS, createViewingWorld, type ViewingWorld } from './fixtures.js';

/* -------------------------------------------------------------------------- */
/* The world                                                                    */
/* -------------------------------------------------------------------------- */

/** The true coordinates of the listing in the world. */
const TRUE_LATITUDE = 0.3476;
const TRUE_LONGITUDE = 32.5825;

let world: ViewingWorld;

beforeEach(() => {
  world = createViewingWorld();
});

/** A slot an hour into tomorrow. */
function tomorrowSlot(): { start: number; end: number } {
  const start = new Date();
  start.setUTCDate(start.getUTCDate() + 1);
  start.setUTCHours(10, 0, 0, 0);
  return { start: start.getTime(), end: start.getTime() + 30 * 60_000 };
}

/**
 * Book a viewing for the customer and return its id.
 */
async function bookForCustomer(requestId: string): Promise<Id<'viewingBookings'>> {
  world.store.signIn(VIEWING_SUBJECTS.customer);
  const slot = tomorrowSlot();

  const result = await invoke(bookViewings, world.ctx, {
    input: {
      propertyIds: [world.propertyId],
      entitlementId: world.entitlementId,
      scheduledFor: slot.start,
      slotEnd: slot.end,
      slot: 'morning',
      requestId,
    },
  });

  return result.bookings[0]!.id;
}

/* -------------------------------------------------------------------------- */
/* The gate                                                                     */
/* -------------------------------------------------------------------------- */

describe('the gate', () => {
  test('a visitor is shown an approximate point, and no address', async () => {
    world.store.signOut();

    const location = await invoke(getMapLocation, world.ctx, {
      propertyId: world.propertyId,
    });

    assert.equal(location.available, true);
    assert.equal(location.precision, 'approximate', 'the visitor does not get the truth');
    assert.equal(location.reason, 'not-signed-in');
    assert.equal(location.address, null, 'and no address either');

    assert.notEqual(location.location!.latitude, TRUE_LATITUDE);
    assert.notEqual(location.location!.longitude, TRUE_LONGITUDE);

    // The district is public — it is on the listing itself.
    assert.equal(location.location!.district, 'Kampala');
  });

  test('the approximate point is near enough to be useful and stable', async () => {
    world.store.signOut();

    const first = await invoke(getMapLocation, world.ctx, { propertyId: world.propertyId });
    const second = await invoke(getMapLocation, world.ctx, { propertyId: world.propertyId });

    assert.equal(
      first.location!.latitude,
      second.location!.latitude,
      'the same listing always shows the same point',
    );
    assert.equal(
      first.location!.longitude,
      second.location!.longitude,
      'so a visitor does not watch the pin jump',
    );

    assert.ok(
      (first.location!.radiusMeters ?? 0) > 0,
      'the map is told how far the point was moved',
    );
    assert.ok(
      (first.location!.radiusMeters ?? 0) <= 400,
      'and the point never moves further than it should',
    );
  });

  test('a customer with a confirmed viewing is shown the truth', async () => {
    const bookingId = await bookForCustomer('request-map-confirm1');

    world.store.signIn(VIEWING_SUBJECTS.agent);
    await invoke(confirmViewing, world.ctx, { bookingId });

    world.store.signIn(VIEWING_SUBJECTS.customer);

    const location = await invoke(getMapLocation, world.ctx, {
      propertyId: world.propertyId,
      bookingId,
    });

    assert.equal(location.precision, 'exact');
    assert.equal(location.reason, 'confirmed-viewing');
    assert.equal(location.location!.latitude, TRUE_LATITUDE);
    assert.equal(location.location!.longitude, TRUE_LONGITUDE);
    assert.equal(location.address, '12 Acacia Road, Ntinda');
  });

  test('a customer whose viewing was never confirmed is shown an approximation', async () => {
    const bookingId = await bookForCustomer('request-map-request1');

    world.store.signIn(VIEWING_SUBJECTS.customer);

    const location = await invoke(getMapLocation, world.ctx, {
      propertyId: world.propertyId,
      bookingId,
    });

    assert.equal(location.precision, 'approximate', 'a request is not a confirmed viewing');
    assert.equal(location.reason, 'booking-not-confirmed');
    assert.equal(location.address, null);
    assert.notEqual(location.location!.latitude, TRUE_LATITUDE);
  });

  test('a customer whose pass has expired is shown an approximation', async () => {
    const bookingId = await bookForCustomer('request-map-expired1');

    world.store.signIn(VIEWING_SUBJECTS.agent);
    await invoke(confirmViewing, world.ctx, { bookingId });

    // The pass runs out.
    world.store.patch(world.entitlementId, { expiresAt: Date.now() - 1000 });

    world.store.signIn(VIEWING_SUBJECTS.customer);

    const location = await invoke(getMapLocation, world.ctx, {
      propertyId: world.propertyId,
      bookingId,
    });

    assert.equal(location.precision, 'approximate', 'an expired pass releases the address');
    assert.equal(location.reason, 'pass-expired');
    assert.equal(location.address, null);
  });

  test('a customer whose booking was cancelled is shown an approximation', async () => {
    const bookingId = await bookForCustomer('request-map-cancel01');

    world.store.signIn(VIEWING_SUBJECTS.agent);
    await invoke(confirmViewing, world.ctx, { bookingId });

    world.store.signIn(VIEWING_SUBJECTS.customer);
    await invoke(cancelBooking, world.ctx, { input: { bookingId, reason: 'Cancelled.' } });

    const location = await invoke(getMapLocation, world.ctx, {
      propertyId: world.propertyId,
      bookingId,
    });

    assert.equal(location.precision, 'approximate');
    assert.equal(location.address, null);
  });

  test('another customer is shown an approximation', async () => {
    const bookingId = await bookForCustomer('request-map-other01');

    world.store.signIn(VIEWING_SUBJECTS.agent);
    await invoke(confirmViewing, world.ctx, { bookingId });

    // A different customer, asking about a viewing that is not theirs.
    world.store.signIn(VIEWING_SUBJECTS.otherCustomer);

    const location = await invoke(getMapLocation, world.ctx, {
      propertyId: world.propertyId,
      bookingId,
    });

    assert.equal(location.precision, 'approximate', 'the booking is not theirs');
    assert.equal(location.reason, 'booking-not-yours');
    assert.equal(location.address, null);
  });

  test("the agency's own staff are shown the truth", async () => {
    world.store.signIn(VIEWING_SUBJECTS.agent);

    const location = await invoke(getMapLocation, world.ctx, {
      propertyId: world.propertyId,
    });

    assert.equal(location.precision, 'exact');
    assert.equal(location.reason, 'agency-staff');
    assert.equal(location.location!.latitude, TRUE_LATITUDE);
  });
});

/* -------------------------------------------------------------------------- */
/* The meeting point                                                            */
/* -------------------------------------------------------------------------- */

describe('the meeting point', () => {
  test('the meeting point is held to the same gate as the listing', async () => {
    world.store.insert('viewingMeetingPoints', {
      agencyId: world.agencyId,
      propertyId: world.propertyId,
      agentId: world.agentId,
      label: 'Acacia Road gate',
      instructions: 'Wait by the blue gate.',
      latitude: 0.3477,
      longitude: 32.5826,
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
    });

    world.store.signOut();

    const asVisitor = await invoke(getMeetingPoint, world.ctx, {
      propertyId: world.propertyId,
    });

    assert.equal(asVisitor.precision, 'approximate', 'a visitor gets an approximate meeting point');
    assert.equal(asVisitor.meetingPoint?.instructions, null, 'and no instructions');
    assert.notEqual(asVisitor.meetingPoint?.latitude, 0.3477);

    const bookingId = await bookForCustomer('request-map-meeting1');

    world.store.signIn(VIEWING_SUBJECTS.agent);
    await invoke(confirmViewing, world.ctx, { bookingId });

    world.store.signIn(VIEWING_SUBJECTS.customer);

    const asCustomer = await invoke(getMeetingPoint, world.ctx, {
      propertyId: world.propertyId,
      bookingId,
    });

    assert.equal(asCustomer.precision, 'exact');
    assert.equal(asCustomer.meetingPoint?.latitude, 0.3477);
    assert.equal(asCustomer.meetingPoint?.instructions, 'Wait by the blue gate.');
  });
});

/* -------------------------------------------------------------------------- */
/* The public map                                                              */
/* -------------------------------------------------------------------------- */

describe('the public map', () => {
  test('the public map plots approximate positions, never the truth', async () => {
    world.store.signOut();

    const listings = await invoke(listPropertiesOnMap, world.ctx, {
      north: 1,
      south: -1,
      east: 33,
      west: 32,
    });

    assert.equal(listings.length, 2, 'both listings are inside the viewport');

    for (const listing of listings) {
      assert.equal(listing.precision, 'approximate', 'a public pin is never the true position');
      assert.ok(listing.radiusMeters > 0, 'and the map is told how far it was moved');
      assert.notEqual(listing.latitude, TRUE_LATITUDE);
      assert.notEqual(listing.longitude, TRUE_LONGITUDE);
    }
  });

  test('the public map shows the same point every time', async () => {
    world.store.signOut();

    const bounds = { north: 1, south: -1, east: 33, west: 32 };

    const first = await invoke(listPropertiesOnMap, world.ctx, bounds);
    const second = await invoke(listPropertiesOnMap, world.ctx, bounds);

    assert.equal(first[0]!.latitude, second[0]!.latitude, 'the pin does not jump around');
    assert.equal(first[0]!.longitude, second[0]!.longitude);
  });
});

/* -------------------------------------------------------------------------- */
/* The handoff                                                                  */
/* -------------------------------------------------------------------------- */

describe('the navigation handoff', () => {
  test('the handoff points at the truth only for the entitled customer', async () => {
    const bookingId = await bookForCustomer('request-map-handoff1');

    world.store.signIn(VIEWING_SUBJECTS.agent);
    await invoke(confirmViewing, world.ctx, { bookingId });

    world.store.signIn(VIEWING_SUBJECTS.customer);

    const entitled = await invoke(getNavigationHandoff, world.ctx, {
      propertyId: world.propertyId,
      bookingId,
      mode: 'driving',
    });

    assert.equal(entitled.precision, 'exact');
    assert.ok(
      entitled.deepLink.includes(`${TRUE_LATITUDE},${TRUE_LONGITUDE}`),
      'the app is handed the true destination',
    );
    assert.ok(entitled.deepLink.startsWith('google.navigation:'), 'it opens turn-by-turn');
    assert.ok(entitled.webUrl.includes('travelmode=driving'), 'and the web link carries the mode');

    world.store.signOut();

    const visitor = await invoke(getNavigationHandoff, world.ctx, {
      propertyId: world.propertyId,
      mode: 'walking',
    });

    assert.equal(visitor.precision, 'approximate');
    assert.ok(
      !visitor.deepLink.includes(`${TRUE_LATITUDE},${TRUE_LONGITUDE}`),
      'a visitor is not handed the true destination',
    );
    assert.ok(visitor.webUrl.includes('travelmode=walking'), 'the walking route is offered');
  });

  test('the check answers the same question on its own', async () => {
    world.store.signOut();

    const visitor = await invoke(checkMapAccess, world.ctx, {
      propertyId: world.propertyId,
    });

    assert.equal(visitor.isExact, false);
    assert.equal(visitor.reason, 'not-signed-in');

    const bookingId = await bookForCustomer('request-map-check001');

    world.store.signIn(VIEWING_SUBJECTS.agent);
    await invoke(confirmViewing, world.ctx, { bookingId });

    world.store.signIn(VIEWING_SUBJECTS.customer);

    const customer = await invoke(checkMapAccess, world.ctx, {
      propertyId: world.propertyId,
      bookingId,
    });

    assert.equal(customer.isExact, true);
    assert.equal(customer.reason, 'confirmed-viewing');
  });
});
