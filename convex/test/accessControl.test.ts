/**
 * Who may read the support inbox, and who may hand out a permission.
 *
 * Two rules are proved here, and both of them are about the side door rather
 * than the main one.
 *
 * The **support inbox** holds what everybody who used a public form wrote: a
 * name, an email address, a phone number and a message. It used to be read by
 * a public query with no session at all, so anybody who asked for it received
 * every message the platform had ever received. It is now read the way every
 * other list of records is read — by somebody who has signed in, and only by
 * platform staff.
 *
 * The **permission ceiling** is the other side door. The role a manager hands
 * out is already checked against the role they hold themselves, but the
 * permission list beside it was not: an agency admin could grant themselves
 * `subscription:manage`, a permission that belongs to the agency owner. A
 * permission may only be handed on by somebody who holds it.
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { listContactMessages } from '../contactMessages.js';
import { updateMember } from '../memberships.js';

import { invoke } from './harness.js';
import { SUBJECTS, createSecurityWorld } from './fixtures.js';
import type { SecurityWorld } from './fixtures.js';
import type { Id } from '../lib/types.js';

let world: SecurityWorld;

/** The identity of the agency admin the tests use. */
const ADMIN_SUBJECT = 'auth|access-admin';

beforeEach(() => {
  world = createSecurityWorld();

  world.store.insert('contactMessages', {
    kind: 'contact',
    name: 'Ruth Nakibugere',
    email: 'ruth@example.test',
    phone: '+256772999111',
    subject: 'A listing I saw',
    message: 'Is the bungalow in Ntinda still available?',
    isRead: false,
    createdAt: 1700000000000,
  });
});

/** The membership that belongs to a member of the first agency. */
function membershipOf(userId: string): Id<'agencyMemberships'> {
  const membership = world.store
    .all('agencyMemberships')
    .find((document) => String(document.userId) === userId);

  assert.ok(membership, 'the fixture should hold a membership for that member');

  return membership._id as Id<'agencyMemberships'>;
}

/**
 * Add an agency admin to the first agency.
 *
 * An admin may manage the team but does not hold `subscription:manage`, so
 * they are the caller the permission ceiling is proved against.
 */
function addAgencyAdmin(): { userId: Id<'users'>; membershipId: Id<'agencyMemberships'> } {
  const timestamp = 1700000000000;

  const userId = world.store.insert('users', {
    email: 'admin-a@nakaseroproperties.test',
    phone: '+256772100050',
    fullName: 'Alice Namutebi',
    role: 'agency-admin',
    isVerified: true,
    isSuspended: false,
    kycStatus: 'verified',
    authSubject: ADMIN_SUBJECT,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  const membershipId = world.store.insert('agencyMemberships', {
    userId,
    agencyId: world.agencyA,
    agencyRole: 'agency-admin',
    scope: 'agency',
    canManageListings: true,
    canManageTeam: true,
    isActive: true,
    joinedAt: timestamp,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  return { userId, membershipId };
}

/* -------------------------------------------------------------------------- */
/* The support inbox                                                          */
/* -------------------------------------------------------------------------- */

describe('the support inbox', () => {
  test('is not readable by an anonymous caller', async () => {
    world.store.signOut();

    await assert.rejects(() => invoke(listContactMessages, world.ctx, {}), /sign in/i);
  });

  test('is not readable by somebody who works for an agency', async () => {
    // An agency owner is a customer of the platform, not staff of it. The
    // inbox belongs to the platform's own support team.
    world.store.signIn(SUBJECTS.agencyAOwner);

    await assert.rejects(() => invoke(listContactMessages, world.ctx, {}), /permission|forbidden/i);
  });

  test('is not readable by somebody who uses the platform as a customer', async () => {
    world.store.signIn(SUBJECTS.buyer);

    await assert.rejects(() => invoke(listContactMessages, world.ctx, {}), /permission|forbidden/i);
  });

  test('is readable by platform support staff', async () => {
    world.store.signIn(SUBJECTS.supportAdmin);

    const messages = await invoke(listContactMessages, world.ctx, {});

    assert.equal(messages.length, 1);
    assert.equal(messages[0]?.email, 'ruth@example.test');
  });

  test('never returns more than the inbox holds, however big a limit is asked for', async () => {
    for (let index = 0; index < 250; index += 1) {
      world.store.insert('contactMessages', {
        kind: 'support',
        name: 'Visitor ' + index,
        email: 'visitor' + index + '@example.test',
        message: 'A question about a listing number ' + index,
        isRead: false,
        createdAt: 1700000000000 + index,
      });
    }

    world.store.signIn(SUBJECTS.supportAdmin);

    const messages = await invoke(listContactMessages, world.ctx, { limit: 100_000 });

    assert.equal(messages.length, 200);
  });

  test('never returns fewer than one message, whatever limit is asked for', async () => {
    world.store.signIn(SUBJECTS.supportAdmin);

    const messages = await invoke(listContactMessages, world.ctx, { limit: 0 });

    assert.equal(messages.length, 1);
  });

  test('a negative limit is read as one, not as an error', async () => {
    world.store.signIn(SUBJECTS.supportAdmin);

    const messages = await invoke(listContactMessages, world.ctx, { limit: -10 });

    assert.equal(messages.length, 1);
  });
});

/* -------------------------------------------------------------------------- */
/* The permission ceiling                                                     */
/* -------------------------------------------------------------------------- */

describe('the permission ceiling', () => {
  test('an admin cannot grant a permission they do not hold themselves', async () => {
    // The admin may manage the team, but `subscription:manage` belongs to
    // the owner. Without the ceiling they could grant it to themselves.
    addAgencyAdmin();
    world.store.signIn(ADMIN_SUBJECT);

    await assert.rejects(
      () =>
        invoke(updateMember, world.ctx, {
          membershipId: membershipOf(world.agentA),
          input: { extraPermissions: ['subscription:manage'] },
        }),
      /do not hold yourself/i,
    );
  });

  test('the refusal leaves the membership untouched', async () => {
    addAgencyAdmin();
    world.store.signIn(ADMIN_SUBJECT);

    const before = world.store.get(membershipOf(world.agentA));

    await assert.rejects(() =>
      invoke(updateMember, world.ctx, {
        membershipId: membershipOf(world.agentA),
        input: { extraPermissions: ['subscription:manage'] },
      }),
    );

    const after = world.store.get(membershipOf(world.agentA));

    assert.deepEqual(after?.extraPermissions, before?.extraPermissions);
  });

  test('an owner may grant a permission they do hold', async () => {
    world.store.signIn(SUBJECTS.agencyAOwner);

    await invoke(updateMember, world.ctx, {
      membershipId: membershipOf(world.agentA),
      input: { extraPermissions: ['subscription:manage'] },
    });

    const membership = world.store.get(membershipOf(world.agentA));

    assert.deepEqual(membership?.extraPermissions, ['subscription:manage']);
  });

  test('a permission that does not exist is refused', async () => {
    world.store.signIn(SUBJECTS.agencyAOwner);

    await assert.rejects(
      () =>
        invoke(updateMember, world.ctx, {
          membershipId: membershipOf(world.agentA),
          input: { extraPermissions: ['not:a-real-permission'] },
        }),
      /is not a permission/i,
    );
  });

  test('a withheld permission that does not exist is refused too', async () => {
    world.store.signIn(SUBJECTS.agencyAOwner);

    await assert.rejects(
      () =>
        invoke(updateMember, world.ctx, {
          membershipId: membershipOf(world.agentA),
          input: { deniedPermissions: ['not:a-real-permission'] },
        }),
      /is not a permission/i,
    );
  });

  test('a permission list that is not a list is refused', async () => {
    world.store.signIn(SUBJECTS.agencyAOwner);

    await assert.rejects(
      () =>
        invoke(updateMember, world.ctx, {
          membershipId: membershipOf(world.agentA),
          input: { extraPermissions: 'subscription:manage' },
        }),
      /must be a list of permissions/i,
    );
  });

  test('the same permission granted twice is still one permission', async () => {
    world.store.signIn(SUBJECTS.agencyAOwner);

    await invoke(updateMember, world.ctx, {
      membershipId: membershipOf(world.agentA),
      input: { extraPermissions: ['subscription:manage', 'subscription:manage'] },
    });

    const membership = world.store.get(membershipOf(world.agentA));

    assert.deepEqual(membership?.extraPermissions, ['subscription:manage']);
  });
});
