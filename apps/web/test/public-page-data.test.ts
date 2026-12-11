import assert from 'node:assert/strict';
import { afterEach, describe, it, mock } from 'node:test';

/**
 * The data a public page reads.
 *
 * The listings page, the comparison page and the saved page are open to
 * everybody: a visitor who has never signed in can still browse, and the
 * platform promises that they can. The listings themselves come from queries
 * that answer to anyone. But three of the things those pages show belong to
 * an account — the shortlist, the comparison and the viewing history — and
 * the backend refuses a query that names an account when there is no
 * account to answer it.
 *
 * That refusal is correct, and it used to be fatal. The refusal was raised
 * while the page was being rendered, and an exception raised there takes the
 * whole page down: the visitor who had not signed in was shown an error
 * instead of the listings. The pages that ask the question now ask it only
 * when there is somebody to ask it about, and treat a refusal as the answer
 * it is — nothing.
 *
 * These tests hold that line. They run against a backend that refuses every
 * caller, which is what the live backend does to a caller that arrives with
 * no session.
 */

const ORIGINAL_URL = process.env.NEXT_PUBLIC_CONVEX_URL;

/** A writable view of the environment, for the same reason as the other suites. */
const env = process.env as unknown as Record<string, string | undefined>;

/**
 * The session cookie the server sees.
 *
 * It is undefined for a visitor who has not signed in, and a token for one
 * who has. The mock reads it when the page asks for the session.
 */
let sessionValue: string | undefined;

mock.module('next/headers', {
  namedExports: {
    cookies: async () => ({
      get: (name: string) =>
        name === 'win_session' && sessionValue ? { value: sessionValue } : undefined,
    }),
  },
});

const { mayUseSampleData } = await import('../src/lib/data/convex-client.js');

const repository = await import('../src/lib/data/repository.js');

const { getComparison, getRecentlyViewed, getSavedListings, getSavedSearches } = repository;

function setEnv(name: string, value: string | undefined): void {
  if (value === undefined) {
    delete env[name];
  } else {
    env[name] = value;
  }
}

/**
 * A backend that refuses the caller, as the live one refuses a caller with
 * no session.
 */
function refuseTheCaller() {
  return new Response(
    JSON.stringify({
      status: 'error',
      errorMessage: '[Request ID: test] Server Error',
      errorData: { code: 'unauthenticated', message: 'Sign in to continue.' },
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );
}

afterEach(() => {
  setEnv('NEXT_PUBLIC_CONVEX_URL', ORIGINAL_URL);
  sessionValue = undefined;
  mock.restoreAll();
});

describe('the data a public page reads', () => {
  it('asks the backend about live records, not the fixtures', () => {
    // The fixtures are what a development machine serves. A deployment
    // serves the records, and the records are what refuse an anonymous
    // caller, so the fixtures must not be in the way here.
    setEnv('NEXT_PUBLIC_CONVEX_URL', 'https://a-deployment.convex.cloud');

    assert.equal(mayUseSampleData(), false);
  });

  it('shows an anonymous visitor the comparison they do not have', async () => {
    setEnv('NEXT_PUBLIC_CONVEX_URL', 'https://a-deployment.convex.cloud');
    mock.method(globalThis, 'fetch', async () => refuseTheCaller());

    const comparison = await getComparison();

    assert.deepEqual(comparison.properties, []);
    assert.deepEqual(comparison.rows, []);
    assert.equal(comparison.id, null);
  });

  it('shows an anonymous visitor the saved listings they do not have', async () => {
    setEnv('NEXT_PUBLIC_CONVEX_URL', 'https://a-deployment.convex.cloud');
    mock.method(globalThis, 'fetch', async () => refuseTheCaller());

    assert.deepEqual(await getSavedListings(), []);
  });

  it('shows an anonymous visitor the viewing history they do not have', async () => {
    setEnv('NEXT_PUBLIC_CONVEX_URL', 'https://a-deployment.convex.cloud');
    mock.method(globalThis, 'fetch', async () => refuseTheCaller());

    assert.deepEqual(await getRecentlyViewed(), []);
  });

  it('shows an anonymous visitor the saved searches they do not have', async () => {
    setEnv('NEXT_PUBLIC_CONVEX_URL', 'https://a-deployment.convex.cloud');
    mock.method(globalThis, 'fetch', async () => refuseTheCaller());

    assert.deepEqual(await getSavedSearches(), []);
  });

  it('does not ask the backend about an account that is not signed in', async () => {
    setEnv('NEXT_PUBLIC_CONVEX_URL', 'https://a-deployment.convex.cloud');

    let calls = 0;
    mock.method(globalThis, 'fetch', async () => {
      calls += 1;
      return refuseTheCaller();
    });

    await getComparison();
    await getSavedListings();
    await getRecentlyViewed();
    await getSavedSearches();

    // There is no account, so there is nothing to ask about, and the backend
    // is not troubled with the question.
    assert.equal(calls, 0);
  });

  it('survives a backend that refuses a signed-in visitor', async () => {
    setEnv('NEXT_PUBLIC_CONVEX_URL', 'https://a-deployment.convex.cloud');
    sessionValue = 'a-token-the-backend-no-longer-accepts';
    mock.method(globalThis, 'fetch', async () => refuseTheCaller());

    // A session that has expired, or an account that has been suspended, is
    // refused as firmly as an anonymous caller. The page still renders.
    assert.deepEqual((await getComparison()).properties, []);
    assert.deepEqual(await getSavedListings(), []);
    assert.deepEqual(await getRecentlyViewed(), []);
    assert.deepEqual(await getSavedSearches(), []);
  });
});
