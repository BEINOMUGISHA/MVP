import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { optimizedMediaUrl } from '../lib/media.js';

describe('responsive mobile media URLs', () => {
  it('asks the app optimizer for same-origin public images by path', () => {
    const optimized = new URL(optimizedMediaUrl('/images/properties/home.webp', 640)!);

    assert.equal(optimized.pathname, '/_next/image');
    assert.equal(optimized.searchParams.get('url'), '/images/properties/home.webp');
    assert.equal(optimized.searchParams.get('w'), '640');
    assert.equal(optimized.searchParams.get('q'), '75');
  });

  it('sends remote storage images through the optimizer as remote sources', () => {
    const optimized = new URL(
      optimizedMediaUrl('https://sample.convex.cloud/api/storage/photo', 1200)!,
    );

    assert.equal(
      optimized.searchParams.get('url'),
      'https://sample.convex.cloud/api/storage/photo',
    );
    assert.equal(optimized.searchParams.get('w'), '1200');
  });
});
