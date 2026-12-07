import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  scrubEvent,
  scrubHeaders,
  scrubSpan,
  scrubUrl,
  scrubValue,
  scrubUser,
} from '../src/lib/monitoring/scrub.js';

/**
 * The scrubber that removes personal data from error reports.
 *
 * This is the last thing between a customer's details and a monitoring
 * vendor, so it is tested like anything else that decides what leaves the
 * server. The cases below are the ones that would actually hurt: a name, an
 * email address, a card number, a session cookie, a bank account and a
 * one-time code.
 */
describe('the error report scrubber', () => {
  describe('the headers', () => {
    it('removes the session cookie', () => {
      const scrubbed = scrubHeaders({ cookie: 'session=abc123', accept: 'text/html' });

      assert.equal(scrubbed.cookie, '[redacted]');
      assert.equal(scrubbed.accept, 'text/html');
    });

    it('removes the authorization header', () => {
      const scrubbed = scrubHeaders({ Authorization: 'Bearer secret-token' });

      assert.equal(scrubbed.Authorization, '[redacted]');
    });

    it('keeps the headers that identify nothing', () => {
      const scrubbed = scrubHeaders({ 'content-type': 'application/json' });

      assert.equal(scrubbed['content-type'], 'application/json');
    });

    it('copes with no headers at all', () => {
      assert.deepEqual(scrubHeaders(undefined), {});
    });
  });

  describe('the URL', () => {
    it('redacts the token in the query string', () => {
      const scrubbed = scrubUrl(
        'https://webinfo-net.ug/api/listings?token=secret&district=Kampala',
      );

      assert.match(scrubbed, /token=%5Bredacted%5D/);
      assert.match(scrubbed, /district=Kampala/);
    });

    it('keeps the path, because the path says what failed', () => {
      const scrubbed = scrubUrl('https://webinfo-net.ug/listings/abc?email=someone@example.com');

      assert.match(scrubbed, /\/listings\/abc/);
      assert.doesNotMatch(scrubbed, /someone@example\.com/);
    });

    it('leaves a URL it cannot read alone', () => {
      assert.equal(scrubUrl('not a url'), 'not a url');
    });
  });

  describe('the body', () => {
    it('removes the email address', () => {
      const scrubbed = scrubValue({ email: 'someone@example.com', name: 'Someone' });

      assert.equal((scrubbed as Record<string, unknown>).email, '[redacted]');
    });

    it('removes the card number', () => {
      const scrubbed = scrubValue({ cardNumber: '4111111111111111', amount: 50000 });

      assert.equal((scrubbed as Record<string, unknown>).cardNumber, '[redacted]');
      assert.equal((scrubbed as Record<string, unknown>).amount, 50000);
    });

    it('removes the bank account', () => {
      const scrubbed = scrubValue({ bankAccount: '0102030405', reference: 'MP260512.12345' });

      assert.equal((scrubbed as Record<string, unknown>).bankAccount, '[redacted]');
    });

    it('removes the one-time code', () => {
      const scrubbed = scrubValue({ otp: '482913', phone: '+256700000000' });

      assert.equal((scrubbed as Record<string, unknown>).otp, '[redacted]');
      assert.equal((scrubbed as Record<string, unknown>).phone, '[redacted]');
    });

    it('removes the identity document', () => {
      const scrubbed = scrubValue({ nationalId: 'CMR-11998012345678', district: 'Kampala' });

      assert.equal((scrubbed as Record<string, unknown>).nationalId, '[redacted]');
      assert.equal((scrubbed as Record<string, unknown>).district, 'Kampala');
    });

    it('reaches inside the nested objects', () => {
      const scrubbed = scrubValue({
        payment: { amount: 50000, card: { cvv: '123', number: '4111111111111111' } },
      }) as Record<string, Record<string, unknown>>;

      // The amount is worth keeping; it is what the error is about.
      assert.equal(scrubbed.payment?.amount, 50000);

      // The card is not. The whole of it goes, whatever the fields inside it
      // happen to be called.
      assert.equal(scrubbed.payment?.card, '[redacted]');
    });

    it('removes a bank account whatever it is called', () => {
      const scrubbed = scrubValue({
        bank: { name: 'Uganda Bank', account: '0102030405', swift: 'UGBA' },
      }) as Record<string, Record<string, unknown>>;

      assert.equal(scrubbed.bank, '[redacted]');
    });

    it('reaches inside the arrays', () => {
      const scrubbed = scrubValue({
        people: [{ email: 'one@example.com' }, { email: 'two@example.com' }],
      }) as Record<string, Array<Record<string, unknown>>>;

      assert.equal(scrubbed.people?.[0]?.email, '[redacted]');
      assert.equal(scrubbed.people?.[1]?.email, '[redacted]');
    });

    it('does not walk forever', () => {
      const deep: Record<string, unknown> = {};
      let node = deep;

      for (let level = 0; level < 20; level += 1) {
        const next: Record<string, unknown> = {};
        node.next = next;
        node = next;
      }

      const scrubbed = scrubValue(deep) as Record<string, unknown>;

      // The ninth level down is the last one that is walked.
      let level: unknown = scrubbed;
      let depth = 0;

      while (level && typeof level === 'object' && 'next' in level) {
        level = (level as Record<string, unknown>).next;
        depth += 1;
      }

      assert.equal(depth, 9);
      assert.equal(level, '[truncated]');
    });
  });

  describe('the person', () => {
    it('keeps only the internal identifier', () => {
      const scrubbed = scrubUser({ id: 'k17abc', email: 'someone@example.com', ip_address: '::1' });

      assert.deepEqual(scrubbed, { id: 'k17abc' });
    });

    it('returns nothing when there is nothing safe to keep', () => {
      assert.equal(scrubUser({ email: 'someone@example.com' }), undefined);
    });
  });

  describe('the whole event', () => {
    it('scrubs the request, the person and the context', () => {
      const event = {
        request: {
          url: 'https://webinfo-net.ug/api/listings?token=secret',
          headers: { cookie: 'session=abc123' },
          data: { email: 'someone@example.com', district: 'Kampala' },
          cookies: 'session=abc123',
        },
        user: { id: 'k17abc', email: 'someone@example.com' },
        extra: { password: 'hunter2' },
        contexts: { response: { data: { phone: '+256700000000' } } },
      };

      const scrubbed = scrubEvent(event) as typeof event;

      assert.match(scrubbed.request.url, /token=%5Bredacted%5D/);
      assert.equal(scrubbed.request.headers.cookie, '[redacted]');
      assert.equal(scrubbed.request.data.email, '[redacted]');
      assert.equal(scrubbed.request.data.district, 'Kampala');
      assert.equal(scrubbed.request.cookies, '[redacted]');
      assert.deepEqual(scrubbed.user, { id: 'k17abc' });
      assert.equal((scrubbed.extra as Record<string, unknown>).password, '[redacted]');
      assert.equal(
        (scrubbed.contexts.response.data as Record<string, unknown>).phone,
        '[redacted]',
      );
    });

    it('keeps the stack trace, because that is the point of the report', () => {
      const event = {
        exception: { values: [{ stacktrace: { frames: [{ filename: 'app.ts' }] } }] },
        tags: { digest: 'abc123' },
      };

      const scrubbed = scrubEvent(event) as typeof event;

      assert.deepEqual(scrubbed.exception, event.exception);
      assert.deepEqual(scrubbed.tags, { digest: 'abc123' });
    });

    it('scrubs the attributes on a span', () => {
      const span = { data: { 'http.url': 'https://x.test', 'user.email': 'someone@example.com' } };

      const scrubbed = scrubSpan(span) as typeof span;

      assert.equal(scrubbed.data['http.url'], 'https://x.test');
      assert.equal(scrubbed.data['user.email'], '[redacted]');
    });
  });
});
