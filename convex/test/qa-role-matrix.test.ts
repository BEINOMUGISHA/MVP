/**
 * Who may do what.
 *
 * The platform holds a permission table - a list of what each agency role may
 * do - and a rule that decides whether a caller may. This file proves two
 * things about the functions that carry records:
 *
 *  1. **Each function enforces the permission it claims to.** A function that
 *     forgot its guard would answer a caller the rule refuses, and that is
 *     the failure this file is written to catch.
 *  2. **The tenant boundary holds for every role.** No role reaches another
 *     agency's records, and no role reaches the platform's own screens.
 *
 * The tenant-boundary expectation is explicit; role permissions are then
 * checked against the shared policy used by the backend.
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, test } from 'node:test';

import { can, roleGrants, rolePermissions } from '@webinfo-net/business-logic';

import { listMembers } from '../memberships.js';
import { getIncomeStatement } from '../financials.js';
import { listCustomers, listLandlords } from '../crm.js';
import { listCommissions } from '../commissions.js';
import { getAgencyProfile } from '../agencyAdmin.js';
import { myWallet } from '../passWallet.js';
import { overview } from '../platform/overview.js';
import { listUsers } from '../platform/users.js';

import { invoke, type RegisteredFunction } from './harness.js';
import { SUBJECTS, createSecurityWorld } from './fixtures.js';

describe('legacy platform-admin permissions', () => {
  test('keeps platform reads while requiring super-admin for decisions', () => {
    assert.equal(roleGrants('platform-admin', 'platform:read'), true);
    assert.equal(roleGrants('platform-admin', 'report:read'), true);
    assert.equal(roleGrants('platform-admin', 'platform:refund'), false);
    assert.equal(roleGrants('platform-admin', 'platform:moderate'), false);
    assert.equal(roleGrants('platform-admin', 'platform:configure'), false);
    assert.equal(roleGrants('platform-admin', 'user:manage'), false);
    assert.equal(roleGrants('platform-super-admin', 'platform:refund'), true);
  });
});

describe('property posting permissions', () => {
  test('allows property teams responsible for listings to create drafts', () => {
    for (const role of [
      'agent',
      'property-manager',
      'agency-manager',
      'agency-admin',
      'agency-owner',
    ] as const) {
      assert.equal(
        rolePermissions(role).includes('property:create'),
        true,
        `${role} can create listings`,
      );
    }

    assert.equal(roleGrants('landlord', 'property:create'), false);
    assert.equal(roleGrants('platform-support-admin', 'property:create'), false);
  });
});
import type { SecurityWorld } from './fixtures.js';

let world: SecurityWorld;

beforeEach(() => {
  world = createSecurityWorld();
});

/**
 * A probe: a function to call, and the permission it is expected to demand.
 *
 * The functions are held in one loose type because they do not share a
 * signature, and the matrix is about which of them answers whom rather than
 * about their argument types.
 */
interface Probe {
  name: string;
  permission?: string;
  fn: unknown;
  args?: (agencyId: string) => Record<string, unknown>;
}

/** The functions the matrix is built from, and the permission each demands. */
const PROBES: Probe[] = [
  {
    name: 'the members of an agency',
    permission: 'team:manage',
    fn: listMembers,
    args: (agencyId: string) => ({ agencyId }),
  },
  {
    name: "the agency's income statement",
    permission: 'report:read',
    fn: getIncomeStatement,
    args: (agencyId: string) => ({ agencyId, periodStart: 0, periodEnd: 1_900_000_000_000 }),
  },
  {
    name: "the agency's landlords",
    permission: 'landlord:manage',
    fn: listLandlords,
    args: (agencyId: string) => ({ agencyId }),
  },
  {
    name: "the agency's customers",
    permission: 'customer:manage',
    fn: listCustomers,
    args: (agencyId: string) => ({ agencyId }),
  },
  {
    name: "the agency's commission ledger",
    permission: 'commission:manage',
    fn: listCommissions,
    args: (agencyId: string) => ({ agencyId }),
  },
  {
    name: "the agency's own record",
    permission: 'agency:update',
    fn: getAgencyProfile,
    args: (agencyId: string) => ({ agencyId }),
  },
];

/** The platform's own screens, which no agency role reaches. */
const PLATFORM_PROBES: Probe[] = [
  { name: 'the platform overview', fn: overview },
  { name: "the platform's accounts", fn: listUsers },
];

/** The identity behind each role in the world. */
const IDENTITIES = [
  { label: 'agent (agency A)', subject: SUBJECTS.agencyAAgent },
  { label: 'property manager (agency A)', subject: SUBJECTS.agencyAPropertyManager },
  { label: 'manager (agency A)', subject: SUBJECTS.agencyAManager },
  { label: 'owner (agency A)', subject: SUBJECTS.agencyAOwner },
  { label: 'agent (agency B)', subject: SUBJECTS.agencyBAgent },
  { label: 'buyer', subject: SUBJECTS.buyer },
  { label: 'tenant', subject: SUBJECTS.tenantUser },
  { label: 'platform super administrator', subject: SUBJECTS.superAdmin },
  { label: 'platform support administrator', subject: SUBJECTS.supportAdmin },
] as const;

/** The account behind an identity, with the membership that belongs to agency A. */
function accountOf(subject: string) {
  const user = world.store.all('users').find((document) => document.authSubject === subject);

  assert.ok(user, 'the world should hold that account');

  const membership = world.store
    .all('agencyMemberships')
    .find((document) => document.userId === user._id);

  return {
    role: String(user.role),
    membership: membership
      ? {
          agencyRole: membership.agencyRole,
          scope: membership.scope,
          canManageListings: membership.canManageListings === true,
          canManageTeam: membership.canManageTeam === true,
          isActive: membership.isActive === true,
          deniedPermissions: (membership.deniedPermissions ?? []) as string[],
          agencyId: String(membership.agencyId),
        }
      : undefined,
  };
}

/** Call a probe's function with the arguments of its own shape. */
async function callProbe(probe: Probe, agencyId: string): Promise<unknown> {
  const args = probe.args ? probe.args(agencyId) : {};

  return invoke(probe.fn as RegisteredFunction<Record<string, unknown>, unknown>, world.ctx, args);
}

/** Whether the permission rule says this caller may. */
function permitted(
  role: string,
  membership: ReturnType<typeof accountOf>['membership'],
  permission: string | undefined,
  agencyId: string,
): boolean {
  // A probe that names no permission is one no agency role may reach.
  if (!permission) return false;
  if (!membership || membership.isActive !== true || membership.agencyId !== agencyId) {
    return false;
  }

  return can(
    { role: role as never, membership: membership as never },
    permission as never,
    agencyId,
  );
}

describe('the permission matrix', () => {
  for (const probe of PROBES) {
    test(probe.name + ' is kept behind its permission', async () => {
      for (const identity of IDENTITIES) {
        world.store.signIn(identity.subject);

        const account = accountOf(identity.subject);
        const expected = permitted(
          account.role,
          account.membership,
          probe.permission,
          String(world.agencyA),
        );

        let answered = true;
        try {
          await callProbe(probe, String(world.agencyA));
        } catch (error) {
          answered = false;
          const message = error instanceof Error ? error.message : String(error);
          assert.ok(
            /not authorised|permission|forbidden|does not exist|sign in/i.test(message),
            identity.label + ' was refused with a message that explains why: ' + message,
          );
        }

        assert.equal(
          answered,
          expected,
          identity.label +
            ' ' +
            (expected ? 'should have been answered' : 'should have been refused') +
            ' for ' +
            probe.name,
        );
      }
    });
  }

  test('platform staff need an active membership for agency-scoped access', async () => {
    for (const identity of IDENTITIES.filter((candidate) =>
      candidate.label.startsWith('platform'),
    )) {
      world.store.signIn(identity.subject);

      for (const probe of PROBES) {
        await assert.rejects(
          () => callProbe(probe, String(world.agencyA)),
          identity.label + ' must not reach an agency without an active membership',
        );
      }
    }
  });

  test('the platform screens are kept behind the platform roles', async () => {
    for (const probe of PLATFORM_PROBES) {
      for (const identity of IDENTITIES) {
        world.store.signIn(identity.subject);

        const account = accountOf(identity.subject);
        const isPlatformStaff = account.role.startsWith('platform-');

        let answered = true;
        try {
          await callProbe(probe, String(world.agencyA));
        } catch {
          answered = false;
        }

        assert.equal(
          answered,
          isPlatformStaff,
          identity.label +
            ' ' +
            (isPlatformStaff ? 'should have been answered' : 'should have been refused') +
            ' for ' +
            probe.name,
        );
      }
    }
  });

  test("a customer reaches their own wallet and nobody else's", async () => {
    world.store.signIn(SUBJECTS.buyer);

    const wallet = await invoke(myWallet, world.ctx, {});

    assert.ok(wallet, 'the buyer was shown no wallet');

    world.store.signOut();

    await assert.rejects(
      () => invoke(myWallet, world.ctx, {}),
      /sign in/i,
      'an anonymous caller was shown a wallet',
    );
  });
});

describe('the matrix, written down', () => {
  test('is recorded for the report', async () => {
    const rows: string[] = [];

    for (const probe of [...PROBES, ...PLATFORM_PROBES]) {
      const cells: string[] = [];

      for (const identity of IDENTITIES) {
        world.store.signIn(identity.subject);

        let answered = true;
        try {
          await invoke(
            probe.fn as never,
            world.ctx,
            (probe.args ? probe.args(String(world.agencyA)) : {}) as never,
          );
        } catch {
          answered = false;
        }

        cells.push(answered ? 'allowed' : 'refused');
      }

      rows.push('| ' + probe.name + ' | ' + cells.join(' | ') + ' |');
    }

    const here = dirname(fileURLToPath(import.meta.url));
    const repo = join(here, '..', '..');

    const header =
      '| Function | ' +
      IDENTITIES.map((identity) => identity.label).join(' | ') +
      ' |\n| --- | ' +
      IDENTITIES.map(() => '---').join(' | ') +
      ' |';

    writeFileSync(
      join(repo, 'docs', 'QA', '.role-matrix.md'),
      header + '\n' + rows.join('\n') + '\n',
      'utf8',
    );

    assert.ok(rows.length > 0, 'the matrix was empty');
  });
});
