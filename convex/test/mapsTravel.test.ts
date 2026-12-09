/**
 * The ways of getting to a viewing.
 *
 * A boda-boda is the way most people in Kampala actually travel, and Google
 * spells the same journey four different ways depending on where it is asked
 * for. These tests are about that translation:
 *
 *  1. the three modes a customer may pick are the ones on offer;
 *  2. each one is translated into the word the API in question uses;
 *  3. a boda-boda is a two-wheeler in the URL the customer opens, and a
 *     traffic-aware drive where a route has to be computed;
 *  4. the navigation handoff and the directions link agree with each other;
 *  5. an unknown mode falls back to the car rather than throwing;
 *  6. and the request the server sends to the Routes API is the one the
 *     Routes API expects.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { directionsUrl, navigationHandoffUrl } from '@webinfo-net/business-logic';
import { TRAVEL_MODES, travelMode } from '@webinfo-net/shared';
import { routeModeSchema } from '@webinfo-net/validation';

const DESTINATION = { latitude: 0.3476, longitude: 32.5825 };
const ORIGIN = { latitude: 0.3, longitude: 32.5 };

describe('the travel modes', () => {
  test('are the three a customer may pick', () => {
    assert.deepEqual(
      TRAVEL_MODES.map((travel) => travel.mode),
      ['driving', 'boda-boda', 'walking'],
    );
  });

  test('are all accepted by the request schema', () => {
    for (const travel of TRAVEL_MODES) {
      assert.equal(routeModeSchema.parse(travel.mode), travel.mode);
    }
  });

  test('fall back to the car for a mode nobody knows', () => {
    assert.equal(travelMode('driving').mode, 'driving');
    assert.equal(travelMode('teleporting' as never).mode, 'driving');
  });
});

describe('the translation to Google', () => {
  test('a car is driven', () => {
    const travel = travelMode('driving');

    assert.equal(travel.jsTravelMode, 'DRIVING');
    assert.equal(travel.urlTravelMode, 'driving');
    assert.equal(travel.routesTravelMode, 'DRIVE');
    assert.equal(travel.deepLinkMode, 'b');
  });

  test('a boda-boda is a two-wheeler in the URL and a traffic-aware drive elsewhere', () => {
    const travel = travelMode('boda-boda');

    // The Maps app knows what a two-wheeler is.
    assert.equal(travel.urlTravelMode, 'two_wheeler');

    // The APIs that compute a route have no motorcycle mode, so it rides the
    // same roads a car does — and it is the traffic on them that matters.
    assert.equal(travel.jsTravelMode, 'DRIVING');
    assert.equal(travel.routesTravelMode, 'DRIVE');
    assert.equal(travel.trafficAware, true);
  });

  test('walking is not traffic-aware', () => {
    const travel = travelMode('walking');

    assert.equal(travel.jsTravelMode, 'WALKING');
    assert.equal(travel.urlTravelMode, 'walking');
    assert.equal(travel.routesTravelMode, 'WALK');
    assert.equal(travel.deepLinkMode, 'w');
    assert.equal(travel.trafficAware, false);
  });
});

describe('the links handed to the customer', () => {
  test('the navigation handoff opens turn-by-turn navigation', () => {
    const handoff = navigationHandoffUrl(DESTINATION, 'driving');

    assert.equal(handoff.deepLink, 'google.navigation:q=0.3476,32.5825&mode=b');
  });

  test('the navigation handoff falls back to a web link', () => {
    const handoff = navigationHandoffUrl(DESTINATION, 'driving');

    assert.equal(
      handoff.webUrl,
      'https://www.google.com/maps/dir/?api=1&destination=0.3476,32.5825&travelmode=driving',
    );
  });

  test('a boda-boda opens the two-wheeler route in the Maps app', () => {
    const handoff = navigationHandoffUrl(DESTINATION, 'boda-boda');

    assert.match(handoff.webUrl, /travelmode=two_wheeler$/);
  });

  test('walking opens the walking route', () => {
    const handoff = navigationHandoffUrl(DESTINATION, 'walking');

    assert.match(handoff.webUrl, /travelmode=walking$/);
  });

  test('the directions link carries both ends of the journey', () => {
    const link = directionsUrl(ORIGIN, DESTINATION, 'boda-boda');

    assert.match(link, /origin=0\.3,32\.5/);
    assert.match(link, /destination=0\.3476,32\.5825/);
    assert.match(link, /travelmode=two_wheeler$/);
  });

  test('the mode defaults to the car', () => {
    assert.match(directionsUrl(ORIGIN, DESTINATION), /travelmode=driving$/);
  });
});
