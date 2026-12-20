/**
 * The pure domain rules.
 *
 * These cover the shared vocabulary — references, cursors, currency — and the
 * listing rules the search, the comparison and the "similar listings" rail
 * are all built on.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  decodeBase64,
  decodeCursor,
  districtCode,
  encodeBase64,
  encodeCursor,
  formatPropertyReference,
  isValidPropertyReference,
  nextPropertyReference,
  propertyCategoryOf,
  thumbnailUrl,
  type Property,
} from '@webinfo-net/shared';

import {
  compareProperties,
  filterProperties,
  similarProperties,
  sortProperties,
} from '@webinfo-net/business-logic';

/** A complete listing, with the fields the rules read. */
function property(overrides: Partial<Property> = {}): Property {
  return {
    _id: 'properties|1',
    _creationTime: 1700000000000,
    agencyId: 'agencies|1',
    agentId: 'users|1',
    title: 'Three bedroom bungalow in Ntinda',
    description: 'A well kept bungalow on a quiet road in Ntinda.',
    propertyType: 'house',
    transactionType: 'rent',
    status: 'published',
    currency: 'UGX',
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
    viewCount: 10,
    inquiryCount: 2,
    favoriteCount: 1,
    isFeatured: false,
    isVerified: false,
    verificationStatus: 'unverified',
    isArchived: false,
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    ...overrides,
  };
}

describe('base64', () => {
  test('round-trips a payload', () => {
    const encoded = encodeBase64('offset:42');
    assert.equal(decodeBase64(encoded), 'offset:42');
  });

  test('matches the standard encoding', () => {
    assert.equal(encodeBase64('offset:2'), 'b2Zmc2V0OjI=');
    assert.equal(decodeBase64('b2Zmc2V0OjI='), 'offset:2');
  });

  test('handles every padding length', () => {
    for (const payload of ['a', 'ab', 'abc', 'abcd', 'abcde']) {
      assert.equal(decodeBase64(encodeBase64(payload)), payload);
    }
  });

  test('refuses input that is not base64', () => {
    assert.throws(() => decodeBase64('!!!!'));
  });
});

describe('cursors', () => {
  test('round-trips an offset', () => {
    assert.equal(decodeCursor(encodeCursor(17)), 17);
    assert.equal(decodeCursor(encodeCursor(0)), 0);
  });

  test('an unreadable cursor restarts the list instead of failing', () => {
    assert.equal(decodeCursor('not-a-cursor'), 0);
    assert.equal(decodeCursor(undefined), 0);
    assert.equal(decodeCursor('b2Zmc2V0OnRoaXM'), 0);
  });

  test('a cursor carries no padding characters', () => {
    assert.equal(/[+/=]/.test(encodeCursor(123)), false);
  });
});

describe('property references', () => {
  test('formats a reference in the district series', () => {
    assert.equal(formatPropertyReference('Kampala', 421), 'WIN-KLA-00421');
    assert.equal(formatPropertyReference('Wakiso', 7), 'WIN-WKS-00007');
  });

  test('derives a code for a district it has not seen', () => {
    assert.equal(districtCode('Kazo'), 'KAZ');
  });

  test('continues from the highest reference in use', () => {
    const references = ['WIN-KLA-00001', 'WIN-KLA-00009', 'WIN-WKS-00050'];

    assert.equal(nextPropertyReference('Kampala', references), 'WIN-KLA-00010');
    assert.equal(nextPropertyReference('Wakiso', references), 'WIN-WKS-00051');
  });

  test('recognises a reference the platform issued', () => {
    assert.equal(isValidPropertyReference('WIN-KLA-00421'), true);
    assert.equal(isValidPropertyReference('KLA-421'), false);
    assert.equal(isValidPropertyReference('WIN-KLA-421'), false);
  });
});

describe('thumbnails', () => {
  test('does not pretend Convex storage resizes objects from query parameters', () => {
    const url = 'https://convex.cloud/api/storage/abc123';
    assert.equal(thumbnailUrl(url, 640), url);
  });

  test('leaves a URL it does not host alone', () => {
    assert.equal(
      thumbnailUrl('https://images.test/photo.jpg', 640),
      'https://images.test/photo.jpg',
    );
  });
});

describe('property categories', () => {
  test('places each type in its broad category', () => {
    assert.equal(propertyCategoryOf('house'), 'residential');
    assert.equal(propertyCategoryOf('hotel'), 'hospitality');
    assert.equal(propertyCategoryOf('warehouse'), 'industrial');
    assert.equal(propertyCategoryOf('land'), 'land');
  });
});

describe('filtering listings', () => {
  const listings = [
    property({ _id: 'properties|1', title: 'Ntinda house', rentAmount: 1_500_000 }),
    property({
      _id: 'properties|2',
      title: 'Kololo flat',
      propertyType: 'flat',
      district: 'Kampala',
      area: 'Kololo',
      bedrooms: 2,
      bathrooms: 1,
      rentAmount: 900_000,
      furnishing: 'furnished',
      amenities: ['water', 'gym'],
      isVerified: true,
      availabilityStatus: 'available-from',
      availableFrom: 1800000000000,
    }),
    property({
      _id: 'properties|3',
      title: 'Jinja warehouse',
      propertyType: 'warehouse',
      district: 'Jinja',
      city: 'Jinja',
      area: 'Industrial Park',
      bedrooms: 0,
      bathrooms: 0,
      rentAmount: 5_000_000,
      amenities: [],
      furnishing: 'unfurnished',
      availabilityStatus: 'occupied',
    }),
  ];

  test('filters by keyword across the title and the description', () => {
    const matched = filterProperties(listings, { search: 'warehouse' });
    assert.equal(matched.length, 1);
    assert.equal(matched[0]?._id, 'properties|3');
  });

  test('filters by district', () => {
    assert.equal(filterProperties(listings, { district: 'Jinja' }).length, 1);
    assert.equal(filterProperties(listings, { district: 'Wakiso' }).length, 0);
  });

  test('filters by several property types at once', () => {
    const matched = filterProperties(listings, { propertyTypes: ['flat', 'warehouse'] });
    assert.equal(matched.length, 2);
  });

  test('a bedroom filter means at least that many', () => {
    assert.equal(filterProperties(listings, { bedrooms: 3 }).length, 1);
    assert.equal(filterProperties(listings, { bedrooms: 1 }).length, 2);
  });

  test('a furnishing filter includes everything better furnished', () => {
    const matched = filterProperties(listings, { furnishing: 'semi-furnished' });
    assert.equal(matched.length, 2);
  });

  test('the verified-only filter leaves out unverified listings', () => {
    const matched = filterProperties(listings, { verifiedOnly: true });
    assert.equal(matched.length, 1);
    assert.equal(matched[0]?._id, 'properties|2');
  });

  test('the availability filter leaves out an occupied listing', () => {
    const matched = filterProperties(listings, { availableNow: true });
    assert.equal(matched.length, 1);
    assert.equal(matched[0]?._id, 'properties|1');
  });

  test('a price filter bounds whatever the listing is asking for', () => {
    assert.equal(filterProperties(listings, { minPrice: 2_000_000 }).length, 1);
    assert.equal(filterProperties(listings, { maxPrice: 2_000_000 }).length, 2);
  });

  test('the rent filter narrows the rental side further', () => {
    assert.equal(filterProperties(listings, { minRent: 2_000_000 }).length, 1);
  });

  test('every listed amenity has to be present', () => {
    assert.equal(filterProperties(listings, { amenities: ['water', 'gym'] }).length, 1);
    assert.equal(filterProperties(listings, { amenities: ['water'] }).length, 2);
  });

  test('filters by a map viewport', () => {
    const withCoordinates = [
      property({ _id: 'properties|4', latitude: 0.3531, longitude: 32.6025 }),
      property({ _id: 'properties|5', latitude: -1.9441, longitude: 30.0619 }),
      property({ _id: 'properties|6' }),
    ];

    const matched = filterProperties(withCoordinates, {
      bounds: { north: 0.5, south: 0.2, east: 32.8, west: 32.4 },
    });

    assert.equal(matched.length, 1);
    assert.equal(matched[0]?._id, 'properties|4');
  });
});

describe('sorting listings', () => {
  const listings = [
    property({
      _id: 'properties|1',
      transactionType: 'sale',
      price: 300_000_000,
      sizeSqm: 120,
      bedrooms: 2,
    }),
    property({
      _id: 'properties|2',
      transactionType: 'sale',
      price: 100_000_000,
      sizeSqm: 300,
      bedrooms: 5,
    }),
    property({
      _id: 'properties|3',
      transactionType: 'sale',
      price: 500_000_000,
      sizeSqm: 200,
      bedrooms: 3,
    }),
  ];

  test('sorts by price', () => {
    const sorted = sortProperties(listings, 'price-asc');
    assert.deepEqual(
      sorted.map((item) => item._id),
      ['properties|2', 'properties|1', 'properties|3'],
    );
  });

  test('sorts by size', () => {
    const sorted = sortProperties(listings, 'largest');
    assert.equal(sorted[0]?._id, 'properties|2');
  });

  test('sorts by the number of bedrooms', () => {
    const sorted = sortProperties(listings, 'most-bedrooms');
    assert.equal(sorted[0]?._id, 'properties|2');
  });

  test('does not change the list it was given', () => {
    const original = [...listings];
    sortProperties(listings, 'price-desc');
    assert.deepEqual(listings, original);
  });
});

describe('similar listings', () => {
  const subject = property({ _id: 'properties|1' });

  test('ranks a close match above a distant one', () => {
    const close = property({ _id: 'properties|2', title: 'Similar house' });
    const distant = property({
      _id: 'properties|3',
      title: 'Warehouse elsewhere',
      propertyType: 'warehouse',
      district: 'Jinja',
      city: 'Jinja',
      area: 'Industrial Park',
      bedrooms: 0,
      bathrooms: 0,
      rentAmount: 9_000_000,
      amenities: [],
    });

    const similar = similarProperties(subject, [distant, close]);

    assert.equal(similar.length, 1);
    assert.equal(similar[0]?._id, 'properties|2');
  });

  test('never suggests the listing itself', () => {
    const similar = similarProperties(subject, [subject]);
    assert.equal(similar.length, 0);
  });
});

describe('comparing listings', () => {
  test('marks the rows the listings agree on', () => {
    const first = property({ _id: 'properties|1', bedrooms: 3, bathrooms: 2 });
    const second = property({ _id: 'properties|2', bedrooms: 3, bathrooms: 1 });

    const rows = compareProperties([first, second]);
    const bedrooms = rows.find((row) => row.field === 'bedrooms');
    const bathrooms = rows.find((row) => row.field === 'bathrooms');

    assert.equal(bedrooms?.same, true);
    assert.equal(bathrooms?.same, false);
  });

  test('a listing that does not offer a field does not count as a disagreement', () => {
    const first = property({ _id: 'properties|1', sizeSqm: 180 });
    const second = property({ _id: 'properties|2', sizeSqm: undefined });

    const rows = compareProperties([first, second]);
    const size = rows.find((row) => row.field === 'sizeSqm');

    assert.equal(size?.same, true);
    assert.equal(size?.values[1], null);
  });

  test('comparing nothing produces no rows', () => {
    assert.equal(compareProperties([]).length, 0);
  });
});
