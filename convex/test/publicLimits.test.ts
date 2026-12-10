/**
 * The throttle on the public forms.
 *
 * The contact form, the enquiry form and the view counter are open to
 * anybody — that is deliberate, because a person asking about a property
 * should not have to register first. Open doors need a lock, though, and
 * this is the lock: two counters, one keyed by the identity the form names
 * and one keyed by the address the request came from.
 *
 * The rules proved here are the ones that matter to a visitor:
 *
 *  - an ordinary person is never stopped;
 *  - a person who has sent enough messages is stopped, and told so;
 *  - a host that is spraying a thousand names from one address is stopped;
 *  - a refused write leaves nothing behind.
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { createContactMessage } from '../contactMessages.js';
import { changePropertyStatus, createProperty, recordPropertyView } from '../properties.js';

import { invoke } from './harness.js';
import { AGENT_SUBJECT, OWNER_SUBJECT, createWorld, listingInput } from './fixtures.js';
import type { World } from './fixtures.js';
import type { Id } from '../lib/types.js';

let world: World;
let propertyId: Id<'properties'>;

beforeEach(async () => {
  world = createWorld();
  world.store.signIn(AGENT_SUBJECT);

  propertyId = await invoke(createProperty, world.ctx, {
    agencyId: world.agencyId,
    input: listingInput(),
  });

  world.store.signIn(OWNER_SUBJECT);
  await invoke(changePropertyStatus, world.ctx, { propertyId, status: 'published' });
});

/** A contact message from somebody. */
function message(email: string): Record<string, unknown> {
  return {
    kind: 'contact',
    name: 'Ruth Nakibugere',
    email,
    message: 'Is the bungalow in Ntinda still available for rent?',
  };
}

describe('the public forms', () => {
  test('a visitor may send a message', async () => {
    const id = await invoke(createContactMessage, world.ctx, {
      input: message('ruth@example.test'),
    });

    assert.ok(id);

    const stored = world.store.get(id);
    assert.equal(stored?.email, 'ruth@example.test');
  });

  test('the write is counted', async () => {
    await invoke(createContactMessage, world.ctx, { input: message('ruth@example.test') });

    const attempts = world.store.all('publicWriteAttempts');

    assert.equal(attempts.length, 1);
    assert.equal(attempts[0]?.kind, 'contact');
    assert.equal(attempts[0]?.identifier, 'ruth@example.test');
  });

  test('the same person is counted once, however they spell their address', async () => {
    await invoke(createContactMessage, world.ctx, { input: message('ruth@example.test') });
    await invoke(createContactMessage, world.ctx, { input: message('RUTH@example.test') });

    const attempts = world.store.all('publicWriteAttempts');

    assert.equal(attempts.length, 2);
    assert.equal(attempts[0]?.identifier, attempts[1]?.identifier);
  });

  test('a person who sends enough messages is stopped', async () => {
    for (let index = 0; index < 10; index += 1) {
      await invoke(createContactMessage, world.ctx, { input: message('ruth@example.test') });
    }

    await assert.rejects(
      () => invoke(createContactMessage, world.ctx, { input: message('ruth@example.test') }),
      /several messages/i,
    );
  });

  test('the refusal leaves nothing behind', async () => {
    for (let index = 0; index < 10; index += 1) {
      await invoke(createContactMessage, world.ctx, { input: message('ruth@example.test') });
    }

    const before = world.store.all('contactMessages').length;

    await assert.rejects(() =>
      invoke(createContactMessage, world.ctx, { input: message('ruth@example.test') }),
    );

    assert.equal(world.store.all('contactMessages').length, before);
    assert.equal(world.store.all('publicWriteAttempts').length, 10);
  });

  test('a host that sprays a thousand names from one address is stopped', async () => {
    // Sixty different people, one host. The identity counter never sees
    // this, because every one of them is a different name.
    for (let index = 0; index < 60; index += 1) {
      await invoke(createContactMessage, world.ctx, {
        input: message('visitor' + index + '@example.test'),
        ipAddress: '203.0.113.7',
      });
    }

    await assert.rejects(
      () =>
        invoke(createContactMessage, world.ctx, {
          input: message('visitor60@example.test'),
          ipAddress: '203.0.113.7',
        }),
      /several messages/i,
    );
  });

  test('a message from another host is not stopped by the first host', async () => {
    for (let index = 0; index < 60; index += 1) {
      await invoke(createContactMessage, world.ctx, {
        input: message('visitor' + index + '@example.test'),
        ipAddress: '203.0.113.7',
      });
    }

    const id = await invoke(createContactMessage, world.ctx, {
      input: message('someone-else@example.test'),
      ipAddress: '198.51.100.4',
    });

    assert.ok(id);
  });
});

describe('the view counter', () => {
  test('a visitor may open a listing', async () => {
    const id = await invoke(recordPropertyView, world.ctx, {
      propertyId,
    });

    assert.ok(id);
  });

  test('the view is counted against the address it came from', async () => {
    await invoke(recordPropertyView, world.ctx, {
      propertyId,
      ipAddress: '203.0.113.7',
    });

    const attempts = world.store.all('publicWriteAttempts');

    assert.equal(attempts.length, 1);
    assert.equal(attempts[0]?.kind, 'view');
    assert.equal(attempts[0]?.ipAddress, '203.0.113.7');
  });
});
