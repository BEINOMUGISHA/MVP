import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { parseListingFilters } from '@webinfo-net/shared';

/**
 * The listing filters, read out of a query string.
 *
 * The search form has two paths. With JavaScript, it puts the price bounds in
 * the address as `minPrice` and `maxPrice`. Without JavaScript — the browser
 * submitting the form on its own, before the page has hydrated — it can only
 * send the band the `<select>` carries, so it sends that as `budget`.
 *
 * Both paths have to describe the same search, and a URL somebody pasted into
 * a message has to mean the same thing on the phone as it does on the
 * website.
 */

/** The query string, as the parsers receive it. */
function params(query: string) {
  return new URLSearchParams(query);
}

describe('reading the listing filters', () => {
  it('reads the price bounds the way the script puts them in the address', () => {
    const filters = parseListingFilters(params('minPrice=500000&maxPrice=1000000'));

    assert.equal(filters.minPrice, 500_000);
    assert.equal(filters.maxPrice, 1_000_000);
  });

  it('reads a budget band into the same bounds', () => {
    const filters = parseListingFilters(params('budget=500000-1000000'));

    assert.equal(filters.minPrice, 500_000);
    assert.equal(filters.maxPrice, 1_000_000);
  });

  it('reads a rental band when nothing says it is a sale', () => {
    const filters = parseListingFilters(params('budget=0-500000'));

    assert.equal(filters.minPrice, 0);
    assert.equal(filters.maxPrice, 500_000);
  });

  it('reads a sale band when the transaction type says so', () => {
    const filters = parseListingFilters(params('transactionType=sale&budget=0-50000000'));

    assert.equal(filters.minPrice, 0);
    assert.equal(filters.maxPrice, 50_000_000);
  });

  it('lets the explicit bounds win over the band', () => {
    const filters = parseListingFilters(params('budget=0-500000&minPrice=200000&maxPrice=400000'));

    assert.equal(filters.minPrice, 200_000);
    assert.equal(filters.maxPrice, 400_000);
  });

  it('ignores a band that is not one of the bands', () => {
    const filters = parseListingFilters(params('budget=not-a-band'));

    assert.equal(filters.minPrice, undefined);
    assert.equal(filters.maxPrice, undefined);
  });

  it('ignores a band that belongs to the other kind of search', () => {
    // A sale band is not a rental band. A hand-edited address must not put
    // the search into a state the interface cannot render.
    const filters = parseListingFilters(params('budget=0-50000000'));

    assert.equal(filters.minPrice, undefined);
    assert.equal(filters.maxPrice, undefined);
  });

  it('reads the rest of the search the same way whichever path it came by', () => {
    const filters = parseListingFilters(
      params('district=Kampala&propertyType=apartment&transactionType=rent&budget=0-500000'),
    );

    assert.equal(filters.district, 'Kampala');
    assert.equal(filters.propertyType, 'apartment');
    assert.equal(filters.transactionType, 'rent');
    assert.equal(filters.minPrice, 0);
    assert.equal(filters.maxPrice, 500_000);
  });
});
