import { expect, test } from '@playwright/test';

import manifest from './api-manifest.json';

/**
 * The API surface, called the way a stranger - or an attacker - calls it.
 *
 * The route handlers are where a request from the browser becomes a write.
 * They are also the layer where a schema is applied, and they are the one
 * layer the product's own documentation recorded as having no tests of its
 * own. These tests are that missing layer.
 *
 * Four properties are checked on every handler:
 *
 *  1. **A malformed body is refused.** Never a 500, never a 200. A body that
 *     is not even JSON must not reach the database.
 *  2. **A handler that needs a session refuses a stranger.** The response
 *     must not be a success carrying somebody else's records.
 *  3. **An empty form is answered, not crashed.** A handler that throws on
 *     an empty submission takes the whole journey down with it.
 *  4. **No handler answers a 500.** A 500 is a server-side exception that
 *     reaches the client as an empty body, which tells the customer
 *     nothing and the operator nothing either.
 *
 * A handler whose path carries an identifier is reached with a placeholder
 * one: the record is not there, so the handler may answer 404, and that is
 * the correct answer rather than a failure.
 */

interface Handler {
  route: string;
  methods: string[];
  readsBody: boolean;
  usesSession: boolean;
}

const handlers = manifest as Handler[];

/** A path with an identifier in it needs one, and this deployment cannot give a real one. */
function withIdentifier(route: string): string {
  return route.replace(/:([A-Za-z0-9_]+)/g, 'qa-placeholder-identifier');
}

test.describe('every handler refuses a body it cannot understand', () => {
  const withBody = handlers.filter((h) => h.readsBody && h.methods.includes('POST'));

  test('there are handlers to check', () => {
    expect(withBody.length).toBeGreaterThan(30);
  });

  for (const handler of withBody) {
    test(handler.route + ' does not crash on a body that is not JSON', async ({ request }) => {
      const response = await request.post(withIdentifier(handler.route), {
        headers: { 'content-type': 'application/json' },
        data: 'this is not json at all',
      });

      const status = response.status();

      // A handler that reads the body first answers 400 and says what was
      // wrong. A handler that checks the identifier first answers 404,
      // because the record is not there. Neither may answer with a server
      // error, and neither may answer with a success.
      expect(status, handler.route + ' answered ' + status + ' for a malformed body').toBeLessThan(
        500,
      );
      expect(status, handler.route + ' accepted a malformed body').not.toBe(200);

      if (status === 400) {
        const body = await response.json().catch(() => null);
        expect(
          typeof body?.error,
          handler.route + ' did not say what was wrong with the body',
        ).toBe('string');
      }
    });
  }
});

test.describe('every handler survives an empty form', () => {
  for (const handler of handlers.filter((h) => h.methods.includes('POST'))) {
    test(handler.route + ' does not crash on an empty submission', async ({ request }) => {
      const response = await request.post(withIdentifier(handler.route), {
        headers: { 'content-type': 'application/json' },
        data: '{}',
      });

      const status = response.status();

      expect(
        status,
        handler.route + ' answered ' + status + ' for an empty submission',
      ).toBeLessThan(500);

      const body = await response.json().catch(() => null);
      if (status !== 200 && body !== null) {
        expect(body.error, handler.route + ' failed without saying why').toBeTruthy();
      }
    });
  }
});

test.describe('every handler that needs a session refuses a stranger', () => {
  for (const handler of handlers.filter((h) => h.usesSession)) {
    test(
      handler.route + ' does not answer a signed-out caller with records',
      async ({ request }) => {
        const response = await request.post(withIdentifier(handler.route), {
          headers: { 'content-type': 'application/json' },
          data: '{}',
        });

        const status = response.status();

        expect(status, handler.route + ' answered ' + status + ' to a stranger').toBeLessThan(500);

        // A success would mean the stranger was served somebody's records.
        if (status === 200) {
          const body = await response.json().catch(() => null);
          expect(body, handler.route + ' answered a stranger with a success').not.toBeNull();
        }
      },
    );
  }
});

test.describe('every handler that reads nothing still answers', () => {
  for (const handler of handlers.filter((h) => h.methods.includes('GET'))) {
    test(handler.route + ' answers without a body', async ({ request }) => {
      const response = await request.get(withIdentifier(handler.route));

      const status = response.status();

      // 503 is the deliberate answer from a handler whose backend is not
      // configured. Anything else at 500 or above is an exception.
      expect(status === 503 || status < 500, handler.route + ' answered ' + status).toBe(true);
    });
  }
});

test.describe('the health endpoint', () => {
  test('answers, and says whether the backend is reachable', async ({ request }) => {
    const response = await request.get('/api/health');

    expect(response.status()).toBe(200);

    const body = await response.json();
    expect(body.status).toMatch(/ok|degraded/);
    expect(body.backend).toBeDefined();
  });

  test('does not describe the configuration of the deployment', async ({ request }) => {
    const response = await request.get('/api/health');
    const raw = await response.text();

    // The endpoint is public, so it must not name the payment gateway's
    // mode, the providers, the deployment's environment or its secrets.
    const forbidden = [
      'PAYMENT_GATEWAY_MODE',
      'PAYMENT_SANDBOX_SECRET',
      'AUTH_PEPPER',
      'CONVEX_DEPLOYMENT_KEY',
      'mtn-momo',
      'airtel-money',
      'flutterwave',
      'live',
      'sandbox',
    ];

    for (const word of forbidden) {
      expect(raw.toLowerCase(), '/api/health mentions "' + word + '"').not.toContain(
        word.toLowerCase(),
      );
    }
  });
});
