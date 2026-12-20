/**
 * The interactions that hang off a listing: saving it, comparing it, looking
 * at it again and attaching photographs to it.
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { addToComparison, getComparison, removeFromComparison } from '../comparisons.js';
import { listFavoriteIds, listFavorites, toggleFavorite } from '../favorites.js';
import {
  listRecentlyViewed,
  recordPropertyViewed,
  saveSearch,
  listSavedSearches,
  deleteSavedSearch,
} from '../activity.js';
import { createUploadUrl, listMedia, registerMedia, detachMedia } from '../propertyMedia.js';
import { archiveProperty, changePropertyStatus, createProperty } from '../properties.js';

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

beforeEach(() => {
  world = createWorld();
  world.store.signIn(AGENT_SUBJECT);
});

/** Create and publish a listing, and return its id. */
async function publishedListing(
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

describe('saving a property', () => {
  test('saves and unsaves a listing', async () => {
    const propertyId = await publishedListing();

    const saved = await invoke(toggleFavorite, world.ctx, { propertyId });
    assert.equal(saved.isFavorite, true);
    assert.equal(saved.favoriteCount, 1);

    const favorites = await invoke(listFavorites, world.ctx, {});
    assert.equal(favorites.length, 1);
    assert.equal(favorites[0]?.property._id, propertyId);

    const removed = await invoke(toggleFavorite, world.ctx, { propertyId });
    assert.equal(removed.isFavorite, false);
    assert.equal(removed.favoriteCount, 0);

    const afterRemoval = await invoke(listFavorites, world.ctx, {});
    assert.equal(afterRemoval.length, 0);
  });

  test('saving twice does not create two rows', async () => {
    const propertyId = await publishedListing();

    await invoke(toggleFavorite, world.ctx, { propertyId });
    await invoke(toggleFavorite, world.ctx, { propertyId });

    const favorites = await invoke(listFavorites, world.ctx, {});
    assert.equal(favorites.length, 0);
  });

  test('reports which of several listings are saved', async () => {
    const first = await publishedListing();
    const second = await publishedListing({ title: 'Another house in Ntinda' });

    await invoke(toggleFavorite, world.ctx, { propertyId: first });

    const ids = await invoke(listFavoriteIds, world.ctx, { propertyIds: [first, second] });
    assert.deepEqual(ids, [first]);
  });

  test('refuses to save for an anonymous visitor', async () => {
    const propertyId = await publishedListing();
    world.store.signOut();

    await assert.rejects(() => invoke(toggleFavorite, world.ctx, { propertyId }), /sign in/i);
  });
});

describe('comparing properties', () => {
  test('adds listings to a comparison', async () => {
    const first = await publishedListing();
    const second = await publishedListing({ title: 'A comparable house in Ntinda' });

    await invoke(addToComparison, world.ctx, { propertyId: first });
    await invoke(addToComparison, world.ctx, { propertyId: second });

    const comparison = await invoke(getComparison, world.ctx, {});

    assert.equal(comparison.properties.length, 2);
    assert.equal(comparison.rows.length > 0, true);
  });

  test('refuses to compare more than four listings', async () => {
    for (let index = 0; index < 4; index += 1) {
      const propertyId = await publishedListing({ title: `House number ${index}` });
      await invoke(addToComparison, world.ctx, { propertyId });
    }

    const oneTooMany = await publishedListing({ title: 'One too many' });

    await assert.rejects(
      () => invoke(addToComparison, world.ctx, { propertyId: oneTooMany }),
      /compare up to/i,
    );
  });

  test('removes a listing from the comparison', async () => {
    const first = await publishedListing();
    const second = await publishedListing({ title: 'A comparable house in Ntinda' });

    await invoke(addToComparison, world.ctx, { propertyId: first });
    await invoke(addToComparison, world.ctx, { propertyId: second });
    await invoke(removeFromComparison, world.ctx, { propertyId: first });

    const comparison = await invoke(getComparison, world.ctx, {});

    assert.equal(comparison.properties.length, 1);
    assert.equal(comparison.properties[0]?._id, second);
  });

  test('the comparison table marks the rows that agree', async () => {
    const first = await publishedListing();
    const second = await publishedListing({
      title: 'A comparable house in Ntinda',
      bedrooms: 5,
    });

    await invoke(addToComparison, world.ctx, { propertyId: first });
    await invoke(addToComparison, world.ctx, { propertyId: second });

    const comparison = await invoke(getComparison, world.ctx, {});
    const bedrooms = comparison.rows.find((row) => row.field === 'bedrooms');

    assert.equal(bedrooms?.same, false);
  });
});

describe('recently viewed', () => {
  test('records and lists the listings a visitor opened', async () => {
    const first = await publishedListing();
    const second = await publishedListing({ title: 'Another house in Ntinda' });

    await invoke(recordPropertyViewed, world.ctx, { propertyId: first });
    await invoke(recordPropertyViewed, world.ctx, { propertyId: second });

    const viewed = await invoke(listRecentlyViewed, world.ctx, {});

    assert.equal(viewed.length, 2);
    // The most recent comes first.
    assert.equal(viewed[0]?.property._id, second);
  });

  test('opening a listing again moves it to the top', async () => {
    const first = await publishedListing();
    const second = await publishedListing({ title: 'Another house in Ntinda' });

    await invoke(recordPropertyViewed, world.ctx, { propertyId: first });
    await invoke(recordPropertyViewed, world.ctx, { propertyId: second });
    await invoke(recordPropertyViewed, world.ctx, { propertyId: first });

    const viewed = await invoke(listRecentlyViewed, world.ctx, {});

    assert.equal(viewed.length, 2);
    assert.equal(viewed[0]?.property._id, first);
  });

  test('an archived listing drops out of the history', async () => {
    const propertyId = await publishedListing();
    await invoke(recordPropertyViewed, world.ctx, { propertyId });

    world.store.signIn(OWNER_SUBJECT);
    await invoke(archiveProperty, world.ctx, { propertyId });

    const viewed = await invoke(listRecentlyViewed, world.ctx, {});
    assert.equal(viewed.length, 0);
  });
});

describe('saved searches', () => {
  test('remembers a search and lists it back', async () => {
    await invoke(saveSearch, world.ctx, {
      name: 'Ntinda houses under two million',
      filters: { district: 'Kampala', area: 'Ntinda', maxPrice: 2_000_000 },
      resultCount: 12,
    });

    const searches = await invoke(listSavedSearches, world.ctx, {});

    assert.equal(searches.length, 1);
    assert.equal(searches[0]?.name, 'Ntinda houses under two million');
    assert.equal(searches[0]?.resultCount, 12);
  });

  test('forgets a saved search', async () => {
    const savedId = await invoke(saveSearch, world.ctx, {
      name: 'A search',
      filters: { district: 'Kampala' },
    });

    await invoke(deleteSavedSearch, world.ctx, { savedSearchId: savedId });

    const searches = await invoke(listSavedSearches, world.ctx, {});
    assert.equal(searches.length, 0);
  });
});

describe('listing media', () => {
  test('registers an uploaded photograph against the listing', async () => {
    const propertyId = await publishedListing();

    const upload = await invoke(createUploadUrl, world.ctx, {
      propertyId,
      kind: 'image',
      contentType: 'image/jpeg',
      sizeBytes: 500_000,
    });

    assert.ok(upload.uploadUrl);

    world.store.putFile('storage|1', 'https://convex.test/api/storage/storage|1');

    const mediaId = await invoke(registerMedia, world.ctx, {
      propertyId,
      storageId: 'storage|1',
      kind: 'image',
      contentType: 'image/jpeg',
      sizeBytes: 500_000,
      width: 1600,
      height: 1200,
    });

    const media = await invoke(listMedia, world.ctx, { propertyId });

    assert.equal(media.length, 1);
    assert.equal(media[0]?._id, mediaId);
    assert.equal(media[0]?.isCover, true);
    assert.equal(media[0]?.thumbnailUrl, undefined);

    // The listing's cover array is kept in step with the gallery.
    const property = await readProperty(world, propertyId);
    assert.equal(property?.imageUrls.length, 2);
    assert.equal(property?.imageThumbnailUrls?.[1], media[0]?.url);
  });

  test('registers only an actual small preview as the thumbnail', async () => {
    const propertyId = await publishedListing();
    world.store.putFile('storage|1', 'https://convex.test/api/storage/storage|1', {
      contentType: 'image/webp',
      size: 180_000,
    });
    world.store.putFile('storage|2', 'https://convex.test/api/storage/storage|2', {
      contentType: 'image/webp',
      size: 3_200,
    });

    const mediaId = await invoke(registerMedia, world.ctx, {
      propertyId,
      storageId: 'storage|1',
      kind: 'image',
      contentType: 'image/webp',
      sizeBytes: 180_000,
      width: 1920,
      height: 1280,
      thumbnailStorageId: 'storage|2' as never,
    });

    const media = await invoke(listMedia, world.ctx, { propertyId });
    const property = await readProperty(world, propertyId);
    assert.equal(media[0]?._id, mediaId);
    assert.equal(media[0]?.thumbnailUrl, 'https://convex.test/api/storage/storage|2');
    assert.equal(property?.imageThumbnailUrls?.[1], media[0]?.thumbnailUrl);
  });

  test('refuses a file type the platform does not accept', async () => {
    const propertyId = await publishedListing();

    await assert.rejects(
      () =>
        invoke(createUploadUrl, world.ctx, {
          propertyId,
          kind: 'image',
          contentType: 'application/pdf',
          sizeBytes: 1000,
        }),
      /must be one of/i,
    );
  });

  test('refuses a file that is too large', async () => {
    const propertyId = await publishedListing();

    await assert.rejects(
      () =>
        invoke(createUploadUrl, world.ctx, {
          propertyId,
          kind: 'image',
          contentType: 'image/jpeg',
          sizeBytes: 50 * 1024 * 1024,
        }),
      /too large/i,
    );
  });

  test('removes a photograph from the listing', async () => {
    const propertyId = await publishedListing();

    world.store.putFile('storage|1', 'https://convex.test/api/storage/storage|1');
    const mediaId = await invoke(registerMedia, world.ctx, {
      propertyId,
      storageId: 'storage|1',
      kind: 'image',
      contentType: 'image/jpeg',
      sizeBytes: 500_000,
    });

    await invoke(detachMedia, world.ctx, { propertyId, mediaId });

    const media = await invoke(listMedia, world.ctx, { propertyId });
    assert.equal(media.length, 0);

    const property = await readProperty(world, propertyId);
    assert.deepEqual(property?.imageUrls, ['https://images.test/ntinda-1.jpg']);
  });

  test('refuses to attach media to a listing from another agency', async () => {
    const propertyId = await publishedListing();

    world.store.signIn(OTHER_AGENT_SUBJECT);

    await assert.rejects(
      () =>
        invoke(createUploadUrl, world.ctx, {
          propertyId,
          kind: 'image',
          contentType: 'image/jpeg',
          sizeBytes: 500_000,
        }),
      /not authorised|permission/i,
    );
  });
});
