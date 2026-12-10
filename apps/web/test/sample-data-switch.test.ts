import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { isConvexConfigured, mayUseSampleData } from '../src/lib/data/convex-client.js';

/**
 * The sample-data switch.
 *
 * The fixtures are a thousand invented properties. On a developer's machine
 * they are the right answer; in front of a real customer they are a lie, and
 * a banner in the corner does not make them acceptable.
 *
 * So the two cases are told apart on purpose:
 *
 *  - **a backend is configured** — live records, and the fixtures are never
 *    served;
 *  - **the variable is set to an empty string** — the deliberate "run on the
 *    fixtures" switch, which is how the browser test harness builds the site;
 *  - **the variable is missing entirely** — nobody asked for the fixtures, so
 *    this is a mistake. A development machine may still render, but a
 *    production deployment must not, and the production build refuses before
 *    it can be deployed at all (see `apps/web/next.config.ts`).
 */

const ORIGINAL_URL = process.env.NEXT_PUBLIC_CONVEX_URL;
const ORIGINAL_ENV = process.env.NODE_ENV;

/**
 * A writable view of the environment.
 *
 * Next.js declares NODE_ENV as a read-only property, and the index signature
 * on ProcessEnv is read-only as well, so a test cannot assign to process.env
 * without a cast. The runtime has no such restriction, and the runtime is
 * what this test is exercising. The cast is confined to this one place so
 * the assertions below can read as plain assignments.
 */
const env = process.env as unknown as Record<string, string | undefined>;

function setEnv(name: string, value: string | undefined): void {
  if (value === undefined) {
    delete env[name];
  } else {
    env[name] = value;
  }
}

afterEach(() => {
  setEnv('NEXT_PUBLIC_CONVEX_URL', ORIGINAL_URL);
  setEnv('NODE_ENV', ORIGINAL_ENV);
});

describe('the sample-data switch', () => {
  it('serves live records when a backend is configured', () => {
    setEnv('NEXT_PUBLIC_CONVEX_URL', 'https://a-deployment.convex.cloud');

    assert.equal(isConvexConfigured(), true);
    assert.equal(mayUseSampleData(), false);
  });

  it('serves the fixtures when the switch is set to an empty string', () => {
    setEnv('NEXT_PUBLIC_CONVEX_URL', '');

    assert.equal(isConvexConfigured(), false);
    assert.equal(mayUseSampleData(), true);
  });

  it('serves the fixtures on a development machine with no backend', () => {
    setEnv('NEXT_PUBLIC_CONVEX_URL', undefined);
    setEnv('NODE_ENV', 'development');

    assert.equal(isConvexConfigured(), false);
    assert.equal(mayUseSampleData(), true);
  });

  it('refuses the fixtures in production when the variable is missing', () => {
    setEnv('NEXT_PUBLIC_CONVEX_URL', undefined);
    setEnv('NODE_ENV', 'production');

    assert.equal(isConvexConfigured(), false);
    assert.equal(mayUseSampleData(), false);
  });

  it('still serves the fixtures in production when the switch is set', () => {
    // The browser test harness builds and serves a production bundle with no
    // backend, and it must be able to.
    setEnv('NEXT_PUBLIC_CONVEX_URL', '');
    setEnv('NODE_ENV', 'production');

    assert.equal(mayUseSampleData(), true);
  });
});
