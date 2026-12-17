import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { myAccount, signUp } from '../auth.js';
import { myLandlordRecords } from '../crm.js';
import { SELF_SERVICE_ROLES } from '@webinfo-net/validation';

import { createTestContext, createTestStore, invoke } from './harness.js';

/**
 * Where the platform sends a person.
 *
 * The rule the platform works by is that a signed-in person opens their own
 * dashboard and nobody else's. The destination is worked out on the server,
 * from the role in the database and the memberships in it, and handed to the
 * client — because a client that could pick its own destination could pick
 * somebody else's.
 *
 * These tests hold that rule to account, against the real handlers and the
 * real schema.
 */

/** The moment the test world was made. */
const NOW = 1700000000000;

/** A registration that the shared schema accepts. */
function registration(role: string, email: string, phone: string): Record<string, unknown> {
  return {
    fullName: 'Sarah Nakato',
    email,
    phone,
    password: 'Str0ngPass!2026',
    role,
    acceptedTerms: true,
  };
}

/** An agency the test world can hand out memberships against. */
function insertAgency(store: ReturnType<typeof createTestStore>) {
  return store.insert('agencies', {
    name: 'Kampala Property Partners',
    slug: 'kampala-property-partners',
    contactEmail: 'hello@example.com',
    contactPhone: '+256700000000',
    isVerified: true,
    isActive: true,
    commissionRate: 5,
    createdAt: NOW,
    updatedAt: NOW,
  });
}

describe('the dashboard a new account is sent to', () => {
  it('creates accounts for every self-service role without granting a privileged role', async () => {
    const store = createTestStore();
    const ctx = createTestContext(store);

    for (const [index, role] of SELF_SERVICE_ROLES.entries()) {
      const result = await invoke(signUp, ctx, {
        input: registration(
          role,
          `${role.replaceAll('-', '.')}@example.com`,
          `+25677200000${index}`,
        ),
      });

      assert.equal(result.user?.role, role);
      assert.ok(result.token, `the ${role} account should open a session`);
      assert.ok(result.dashboard, `the ${role} account should receive a dashboard destination`);
    }
  });

  it('sends a customer to their own account', async () => {
    const store = createTestStore();
    const ctx = createTestContext(store);

    const result = await invoke(signUp, ctx, {
      input: registration('customer', 'customer@example.com', '+256772000001'),
    });

    assert.equal(result.dashboard?.kind, 'customer');
    assert.equal(result.dashboard?.web, '/account');
  });

  it('sends a tenant to their tenancy and a landlord to their properties', async () => {
    const store = createTestStore();
    const ctx = createTestContext(store);

    const tenant = await invoke(signUp, ctx, {
      input: registration('tenant', 'tenant@example.com', '+256772000002'),
    });
    const landlord = await invoke(signUp, ctx, {
      input: registration('landlord', 'landlord@example.com', '+256772000003'),
    });

    assert.equal(tenant.dashboard?.web, '/account/tenancy');
    assert.equal(landlord.dashboard?.web, '/account/landlord');
  });

  it('sends an agent who belongs to no agency to their own account', async () => {
    const store = createTestStore();
    const ctx = createTestContext(store);

    const result = await invoke(signUp, ctx, {
      input: registration('agent', 'agent@example.com', '+256772000004'),
    });

    assert.equal(result.dashboard?.web, '/account');
    assert.equal(result.dashboard?.mobile, '/saved');
  });

  it('refuses an account that tries to make itself an administrator', async () => {
    const store = createTestStore();
    const ctx = createTestContext(store);

    await assert.rejects(() =>
      invoke(signUp, ctx, {
        input: registration('platform-super-admin', 'sneaky@example.com', '+256772000005'),
      }),
    );
  });
});

describe('the dashboard an existing account is sent to', () => {
  it('opens the agency workspace once the person joins an agency', async () => {
    const store = createTestStore();
    const ctx = createTestContext(store);

    const signedUp = await invoke(signUp, ctx, {
      input: registration('agent', 'agent@example.com', '+256772000004'),
    });

    const before = await invoke(myAccount, ctx, { token: signedUp.token });
    assert.equal(before.dashboard.web, '/account');

    const agencyId = insertAgency(store);

    store.insert('agencyMemberships', {
      userId: signedUp.user!.id,
      agencyId,
      agencyRole: 'agent',
      scope: 'agency',
      canManageListings: false,
      canManageTeam: false,
      isActive: true,
      createdAt: NOW,
      updatedAt: NOW,
    });

    const after = await invoke(myAccount, ctx, { token: signedUp.token });
    assert.equal(after.dashboard.web, '/dashboard');
    assert.equal(after.dashboard.mobile, '/workspace');
  });

  it('closes the agency workspace again when the membership ends', async () => {
    const store = createTestStore();
    const ctx = createTestContext(store);

    const signedUp = await invoke(signUp, ctx, {
      input: registration('agent', 'agent@example.com', '+256772000004'),
    });

    const agencyId = insertAgency(store);

    const membershipId = store.insert('agencyMemberships', {
      userId: signedUp.user!.id,
      agencyId,
      agencyRole: 'agent',
      scope: 'agency',
      canManageListings: false,
      canManageTeam: false,
      isActive: true,
      createdAt: NOW,
      updatedAt: NOW,
    });

    const joined = await invoke(myAccount, ctx, { token: signedUp.token });
    assert.equal(joined.dashboard.web, '/dashboard');

    store.patch(membershipId, { isActive: false, updatedAt: NOW + 1000 });

    const left = await invoke(myAccount, ctx, { token: signedUp.token });
    assert.equal(left.dashboard.web, '/account');
  });
});

describe('the landlord records a person can see', () => {
  it('shows a landlord their own record and nobody else', async () => {
    const store = createTestStore();
    const ctx = createTestContext(store);

    const owner = await invoke(signUp, ctx, {
      input: registration('landlord', 'landlord@example.com', '+256772000003'),
    });
    const other = await invoke(signUp, ctx, {
      input: registration('landlord', 'other@example.com', '+256772000009'),
    });

    const agencyId = insertAgency(store);

    store.insert('landlords', {
      agencyId,
      userId: owner.user!.id,
      fullName: 'Sarah Nakato',
      phone: '+256772123456',
      isVerified: true,
      createdAt: NOW,
      updatedAt: NOW,
    });

    store.insert('landlords', {
      agencyId,
      userId: other.user!.id,
      fullName: 'Somebody Else',
      phone: '+256772999999',
      isVerified: false,
      createdAt: NOW,
      updatedAt: NOW,
    });

    const records = await invoke(myLandlordRecords, ctx, { token: owner.token });

    assert.equal(records.length, 1);

    const [record] = records;
    assert.ok(record, 'the landlord should have a record of their own');
    assert.equal(record.landlord.fullName, 'Sarah Nakato');
    assert.equal(record.agency?.name, 'Kampala Property Partners');
  });

  it('refuses a caller who has not signed in', async () => {
    const store = createTestStore();
    const ctx = createTestContext(store);

    await assert.rejects(() => invoke(myLandlordRecords, ctx, {}));
  });
});
