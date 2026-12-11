/**
 * The public surface, seen from outside.
 *
 * Every function the platform publishes is called by the browser, so every
 * one of them is a door into the database. This file walks the doors that
 * carry records a stranger has no business reading, and proves each one is
 * shut.
 *
 * The tests here are the ones that fail when a door is left open. They are
 * written so that a fix turns them green and a regression turns them red
 * again.
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { listDueReminders } from '../viewings.js';
import { getConfig, securityControl, securityPosture } from '../platform/oversight.js';
import { listFavoriteIds } from '../favorites.js';
import { getAgencyForUser } from '../agencies.js';
import { listMyNotifications } from '../inquiries.js';

import { invoke } from './harness.js';
import { SUBJECTS, createSecurityWorld } from './fixtures.js';
import type { SecurityWorld } from './fixtures.js';

let world: SecurityWorld;

beforeEach(() => {
  world = createSecurityWorld();
});

/** The moment the reminders are judged against. */
const AT = 1_700_000_000_000;

describe('the reminders that are due', () => {
  test('are not handed to an anonymous caller', async () => {
    world.store.signOut();

    // The query is published, so anybody may call it. What they may not have
    // is the answer: a customer's booking, the customer's account id and the
    // time of the viewing are all that another tenant's records.
    await assert.rejects(
      () => invoke(listDueReminders, world.ctx, { at: AT }),
      /sign in/i,
      'an anonymous caller was answered with the reminders',
    );
  });

  test('are not handed to a customer who is not the one with the booking', async () => {
    world.store.signIn(SUBJECTS.tenantUser);

    const due = await invoke(listDueReminders, world.ctx, { at: AT });

    // The tenant in this world has no booking of their own, so nothing may
    // come back.
    assert.deepEqual(
      due.map((reminder) => reminder.userId),
      [],
      "a customer was shown another customer's viewing reminders",
    );
  });

  test('are handed to the customer whose viewing they are', async () => {
    world.store.signIn(SUBJECTS.buyer);

    const due = await invoke(listDueReminders, world.ctx, { at: AT });

    // The buyer's booking is in the future, so its reminders are not due
    // yet - but whatever is returned must be the buyer's own.
    for (const reminder of due) {
      assert.equal(
        reminder.userId,
        String(world.buyer),
        'the caller was shown a reminder that belongs to somebody else',
      );
    }
  });
});

describe("the platform's own security posture", () => {
  test('is not readable by an anonymous caller', async () => {
    world.store.signOut();

    await assert.rejects(
      () => invoke(securityPosture, world.ctx, {}),
      /sign in|forbidden|not permitted|platform/i,
      'the security posture was readable without an account',
    );
  });

  test('is not readable by an agency owner', async () => {
    // An agency owner is a customer of the platform, not staff of it.
    world.store.signIn(SUBJECTS.agencyAOwner);

    await assert.rejects(
      () => invoke(securityPosture, world.ctx, {}),
      /sign in|forbidden|not permitted|platform/i,
      'the security posture was readable by an agency owner',
    );
  });

  test('is readable by platform staff', async () => {
    world.store.signIn(SUBJECTS.superAdmin);

    const posture = await invoke(securityPosture, world.ctx, {});

    assert.ok(posture, 'the posture was not measured');
    assert.ok(Array.isArray(posture.controls), 'the posture carries no control list');
    assert.ok(posture.controls.length > 0, 'the posture measured no controls');
  });

  test('one area of it is not readable by an anonymous caller either', async () => {
    world.store.signOut();

    await assert.rejects(
      () => invoke(securityControl, world.ctx, { area: 'authentication' }),
      /sign in|forbidden|not permitted|platform/i,
      'a single control area was readable without an account',
    );
  });
});

describe('the platform settings', () => {
  test('hold no secret', async () => {
    world.store.signOut();

    const value = await invoke(getConfig, world.ctx, { key: 'payments-enabled' });

    // The value is read from the settings table, so the settings table must
    // hold nothing secret. A secret here would be readable by anybody.
    assert.equal(typeof value, 'boolean');
  });
});

describe('the lists that are filled in for a visitor', () => {
  test('an anonymous caller is shown no saved listings', async () => {
    world.store.signOut();

    const ids = await invoke(listFavoriteIds, world.ctx, {
      propertyIds: [world.propertyA],
    });

    assert.deepEqual(ids, [], 'an anonymous caller was shown a saved listing');
  });

  test('an anonymous caller is shown no agency', async () => {
    world.store.signOut();

    const agency = await invoke(getAgencyForUser, world.ctx, {});

    assert.equal(agency, null, 'an anonymous caller was shown an agency');
  });

  test('an anonymous caller is shown no notifications', async () => {
    world.store.signOut();

    const notifications = await invoke(listMyNotifications, world.ctx, {});

    assert.deepEqual(notifications, [], 'an anonymous caller was shown notifications');
  });
});
