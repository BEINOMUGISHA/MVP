/**
 * The wording on the phone.
 *
 * These are the sentences a visitor reads on a card and on a listing. They
 * are small functions, but they are the ones a person sees first, and a
 * listing that says "3 beds · 2 baths" or "UGX 1,500,000/month" has to be
 * right on the phone exactly as it is on the site.
 *
 * The phone had no test script at all, which meant a change to this wording
 * could only be checked by opening the app. These tests are the floor under
 * it.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  listingFacts,
  listingLocation,
  listingPrice,
  listingSize,
  propertyTypeName,
  transactionTypeName,
} from '../lib/format.js';
import { formatRelativeTime } from '../../../packages/shared/src/utils/date.js';

describe('relative listing dates without Intl.RelativeTimeFormat', () => {
  test('uses a readable fallback on Android runtimes without the constructor', () => {
    const relativeTimeFormat = Intl.RelativeTimeFormat;
    Object.defineProperty(Intl, 'RelativeTimeFormat', {
      configurable: true,
      value: undefined,
    });

    try {
      assert.equal(formatRelativeTime(1_000, 61_000), '1 minute ago');
      assert.equal(formatRelativeTime(121_000, 61_000), 'in 1 minute');
    } finally {
      Object.defineProperty(Intl, 'RelativeTimeFormat', {
        configurable: true,
        value: relativeTimeFormat,
      });
    }
  });
});

describe('the type of a listing', () => {
  test('is named the way a person would name it', () => {
    assert.equal(propertyTypeName('house'), 'House');
    assert.equal(propertyTypeName('apartment'), 'Apartment');
  });

  test('falls back to the type itself when there is no name for it', () => {
    assert.equal(propertyTypeName('barn' as never), 'barn');
  });
});

describe('the transaction of a listing', () => {
  test('is named the way a person would name it', () => {
    assert.equal(transactionTypeName('rent'), 'For Rent');
    assert.equal(transactionTypeName('sale'), 'For Sale');
  });

  test('falls back to the transaction itself when there is no name for it', () => {
    assert.equal(transactionTypeName('barter' as never), 'barter');
  });
});

describe('the price of a listing', () => {
  test('a rent carries the period it is charged for', () => {
    const price = listingPrice({
      transactionType: 'rent',
      rentAmount: 1_500_000,
      paymentPeriod: 'monthly',
    });

    assert.equal(price, 'UGX 1,500,000/monthly');
  });

  test('a sale carries no period', () => {
    const price = listingPrice({
      transactionType: 'sale',
      price: 850_000_000,
    });

    assert.equal(price, 'UGX 850,000,000');
  });

  test('a listing that is for rent is shown as a rent even without a price', () => {
    const price = listingPrice({
      transactionType: 'rent',
      rentAmount: 1_500_000,
    });

    assert.equal(price, 'UGX 1,500,000/monthly');
  });
});

describe('where a listing is', () => {
  test('names the neighbourhood and the district', () => {
    const location = listingLocation({ area: 'Ntinda', district: 'Kampala' });

    assert.equal(location, 'Ntinda, Kampala');
  });

  test('does not repeat itself when they are the same', () => {
    const location = listingLocation({ area: 'Kampala', district: 'Kampala' });

    assert.equal(location, 'Kampala');
  });

  test('falls back to the district when there is no neighbourhood', () => {
    const location = listingLocation({ district: 'Jinja' });

    assert.equal(location, 'Jinja');
  });

  test('falls back to the country when there is nothing else', () => {
    const location = listingLocation({});

    assert.equal(location, 'Uganda');
  });
});

describe('the facts of a listing', () => {
  test('are read the way a person would say them', () => {
    assert.equal(listingFacts({ bedrooms: 3, bathrooms: 2 }), '3 beds · 2 baths');
  });

  test('are singular when there is only one', () => {
    assert.equal(listingFacts({ bedrooms: 1, bathrooms: 1 }), '1 bed · 1 bath');
  });

  test('leave out the rooms a listing does not have', () => {
    assert.equal(listingFacts({ bedrooms: 2, bathrooms: 0 }), '2 beds');
  });

  test('are empty when there is nothing to say', () => {
    assert.equal(listingFacts({ bedrooms: 0, bathrooms: 0 }), '');
  });
});

describe('the size of a listing', () => {
  test('is given in square metres', () => {
    assert.equal(listingSize({ sizeSqm: 180 }), '180 m²');
  });

  test('falls back to the plot size', () => {
    assert.equal(listingSize({ plotSizeSqm: 450 }), '450 m²');
  });

  test('is absent when the size is not known', () => {
    assert.equal(listingSize({}), null);
  });
});
