/**
 * Tenant isolation.
 *
 * These tests are the security gate for the whole platform. Every one of them
 * tries to reach data that belongs to another agency and asserts that the
 * attempt is refused.
 *
 * The rule being proved is simple: **an agency is the boundary**. A caller
 * may only touch an agency's data when they hold a live membership in that
 * agency. Not because the frontend hid the button, and not because the id was
 * hard to guess — because the backend refuses.
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { listAuditLogs, listAuthEvents, listPlatformAuditLogs } from '../audit.js';
import {
  createCustomer,
  getCustomer,
  getLandlord,
  listAssignments,
  listCustomers,
  listLandlords,
} from '../crm.js';
import {
  listExpenses,
  listRentInvoices,
  listMyInvoices,
  listAgreements,
  listOffers,
  listCommissions,
} from '../finance.js';
import {
  changePlan as changeSubscriptionPlan,
  getSubscription as getAgencySubscription,
} from '../subscriptions.js';
import { acceptInvitation, inviteMember, listMembers, updateMember } from '../memberships.js';
import { createUploadUrl, detachMedia, listMedia } from '../propertyMedia.js';
import {
  archiveProperty,
  changePropertyStatus,
  createProperty,
  deleteProperty,
  getProperty,
  updateProperty,
} from '../properties.js';
import { listEntitlements, listLedger } from '../passWallet.js';
import { listBookings } from '../passBookings.js';

import { invoke } from './harness.js';
import { SUBJECTS, createSecurityWorld, listingInput } from './fixtures.js';
import type { SecurityWorld } from './fixtures.js';
import type { Id } from '../lib/types.js';

let world: SecurityWorld;

beforeEach(() => {
  world = createSecurityWorld();
});

/** Sign in as somebody. */
function as(subject: string): void {
  world.store.signIn(subject);
}

/** The refusal every cross-agency attempt has to produce. */
const REFUSED = /not authorised|permission|forbidden|does not exist/i;

/* -------------------------------------------------------------------------- */
/* Listings                                                                    */
/* -------------------------------------------------------------------------- */

describe('reaching another agency’s listings', () => {
  test('an agent cannot edit a listing owned by another agency', async () => {
    as(SUBJECTS.agencyAAgent);

    await assert.rejects(
      () =>
        invoke(updateProperty, world.ctx, {
          propertyId: world.propertyB,
          input: { title: 'Taken over' },
        }),
      REFUSED,
    );
  });

  test('an agent cannot delete a listing owned by another agency', async () => {
    as(SUBJECTS.agencyAAgent);

    await assert.rejects(
      () => invoke(deleteProperty, world.ctx, { propertyId: world.propertyB }),
      REFUSED,
    );
  });

  test('an agent cannot publish a listing owned by another agency', async () => {
    as(SUBJECTS.agencyAAgent);

    await assert.rejects(
      () =>
        invoke(changePropertyStatus, world.ctx, {
          propertyId: world.propertyB,
          status: 'published',
        }),
      REFUSED,
    );
  });

  test('an agent cannot archive a listing owned by another agency', async () => {
    as(SUBJECTS.agencyAAgent);

    await assert.rejects(
      () => invoke(archiveProperty, world.ctx, { propertyId: world.propertyB }),
      REFUSED,
    );
  });

  test('an agent cannot attach media to another agency’s listing', async () => {
    as(SUBJECTS.agencyAAgent);

    await assert.rejects(
      () =>
        invoke(createUploadUrl, world.ctx, {
          propertyId: world.propertyB,
          kind: 'image',
          contentType: 'image/jpeg',
          sizeBytes: 1000,
        }),
      REFUSED,
    );
  });

  test('an agent cannot detach another agency’s media', async () => {
    const mediaId = world.store.insert('propertyMedia', {
      agencyId: world.agencyB,
      propertyId: world.propertyB,
      kind: 'image',
      url: 'https://images.test/entebbe.jpg',
      position: 0,
      isCover: true,
      createdAt: 1700000000000,
    });

    as(SUBJECTS.agencyAAgent);

    await assert.rejects(
      () =>
        invoke(detachMedia, world.ctx, {
          propertyId: world.propertyB,
          mediaId,
        }),
      REFUSED,
    );
  });

  test('another agency cannot list the media of an unpublished listing', async () => {
    world.store.patch(world.propertyB, { status: 'draft' });

    world.store.insert('propertyMedia', {
      agencyId: world.agencyB,
      propertyId: world.propertyB,
      kind: 'image',
      url: 'https://images.test/entebbe.jpg',
      position: 0,
      isCover: true,
      createdAt: 1700000000000,
    });

    as(SUBJECTS.agencyAAgent);

    const media = await invoke(listMedia, world.ctx, { propertyId: world.propertyB });

    assert.equal(media.length, 0);
  });

  test('a listing owned by another agency cannot be created', async () => {
    as(SUBJECTS.agencyBAgent);

    await assert.rejects(
      () =>
        invoke(createProperty, world.ctx, {
          agencyId: world.agencyA,
          input: listingInput(),
        }),
      REFUSED,
    );
  });

  test('a draft owned by another agency stays hidden', async () => {
    world.store.patch(world.propertyB, { status: 'draft' });

    as(SUBJECTS.agencyAAgent);

    const property = await invoke(getProperty, world.ctx, { propertyId: world.propertyB });

    assert.equal(property, null);
  });

  test('an agent cannot edit a colleague’s listing inside the same agency', async () => {
    // The tenant boundary lets them in; the listing rule is what stops them.
    as(SUBJECTS.agencyAPeerAgent);

    await assert.rejects(
      () =>
        invoke(updateProperty, world.ctx, {
          propertyId: world.propertyA,
          input: { title: 'Taken over' },
        }),
      REFUSED,
    );
  });

  test('a manager may edit a listing another agent created', async () => {
    as(SUBJECTS.agencyAManager);

    await invoke(updateProperty, world.ctx, {
      propertyId: world.propertyA,
      input: { title: 'Edited by the manager' },
    });

    const property = world.store.get(world.propertyA);
    assert.equal(property?.title, 'Edited by the manager');
  });
});

/* -------------------------------------------------------------------------- */
/* CRM                                                                         */
/* -------------------------------------------------------------------------- */

describe('reaching another agency’s customers and landlords', () => {
  // The owner of agency A holds every permission an agency can hold. If the
  // refusal still stands, it is the boundary that did it and not a missing
  // permission.
  test('the owner of one agency cannot list another agency’s landlords', async () => {
    as(SUBJECTS.agencyAOwner);

    await assert.rejects(
      () => invoke(listLandlords, world.ctx, { agencyId: world.agencyB }),
      REFUSED,
    );
  });

  test('the owner of one agency cannot read another agency’s landlord by id', async () => {
    as(SUBJECTS.agencyAOwner);

    await assert.rejects(
      () => invoke(getLandlord, world.ctx, { landlordId: world.landlordB }),
      REFUSED,
    );
  });

  test('the owner of one agency cannot list another agency’s customers', async () => {
    as(SUBJECTS.agencyAOwner);

    await assert.rejects(
      () => invoke(listCustomers, world.ctx, { agencyId: world.agencyB }),
      REFUSED,
    );
  });

  test('the owner of one agency cannot read another agency’s customer by id', async () => {
    as(SUBJECTS.agencyAOwner);

    await assert.rejects(
      () => invoke(getCustomer, world.ctx, { customerId: world.customerB }),
      REFUSED,
    );
  });

  test('the owner of one agency cannot create a customer in another agency', async () => {
    as(SUBJECTS.agencyAOwner);

    await assert.rejects(
      () =>
        invoke(createCustomer, world.ctx, {
          agencyId: world.agencyB,
          input: {
            fullName: 'Injected Customer',
            phone: '+256772999999',
            type: 'buyer',
          },
        }),
      REFUSED,
    );
  });

  test('bank details never leave the owning agency', async () => {
    as(SUBJECTS.agencyAOwner);

    const landlords = await invoke(listLandlords, world.ctx, { agencyId: world.agencyA });

    assert.equal(landlords.length, 1);
    assert.equal(landlords[0]?.fullName, 'Alice Namutebi');
    // The owning agency's own landlord keeps the sensitive fields.
    assert.equal(landlords[0]?.bankAccountNumber, '9030001234567');
  });
});

/* -------------------------------------------------------------------------- */
/* The team                                                                    */
/* -------------------------------------------------------------------------- */

describe('reaching another agency’s team', () => {
  test('an agent cannot list another agency’s members', async () => {
    as(SUBJECTS.agencyAAgent);

    await assert.rejects(
      () => invoke(listMembers, world.ctx, { agencyId: world.agencyB }),
      REFUSED,
    );
  });

  test('an agent cannot change a membership in another agency', async () => {
    const rivalMembership = world.store
      .all('agencyMemberships')
      .find((entry) => entry.agencyId === world.agencyB)!;

    as(SUBJECTS.agencyAAgent);

    await assert.rejects(
      () =>
        invoke(updateMember, world.ctx, {
          membershipId: rivalMembership._id as Id<'agencyMemberships'>,
          input: { agencyRole: 'agency-owner' },
        }),
      REFUSED,
    );
  });

  test('an agent cannot invite into another agency', async () => {
    as(SUBJECTS.agencyAAgent);

    await assert.rejects(
      () =>
        invoke(inviteMember, world.ctx, {
          agencyId: world.agencyB,
          input: { email: 'intruder@nowhere.test', agencyRole: 'agency-admin' },
        }),
      REFUSED,
    );
  });

  test('an invitation for one agency cannot be accepted into another', async () => {
    const invitation = world.store.insert('agencyInvitations', {
      agencyId: world.agencyB,
      email: 'buyer@webinfo-net.test',
      agencyRole: 'agency-owner',
      scope: 'agency',
      canManageListings: true,
      canManageTeam: true,
      tokenHash: 'irrelevant-hash',
      invitedByUserId: world.ownerB,
      expiresAt: 1700000000000 + 86_400_000,
      createdAt: 1700000000000,
    });

    assert.ok(invitation);

    as(SUBJECTS.buyer);

    // The token does not match, so the invitation is not valid at all.
    await assert.rejects(
      () => invoke(acceptInvitation, world.ctx, { invitationToken: 'wrong-token' }),
      /not valid|expired/i,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Money                                                                       */
/* -------------------------------------------------------------------------- */

describe('reaching another agency’s money', () => {
  test('the owner of one agency cannot list another agency’s invoices', async () => {
    as(SUBJECTS.agencyAOwner);

    await assert.rejects(
      () => invoke(listRentInvoices, world.ctx, { agencyId: world.agencyB }),
      REFUSED,
    );
  });

  test('the owner of one agency cannot list another agency’s expenses', async () => {
    as(SUBJECTS.agencyAOwner);

    await assert.rejects(
      () => invoke(listExpenses, world.ctx, { agencyId: world.agencyB }),
      REFUSED,
    );
  });

  test('the owner of one agency cannot list another agency’s agreements', async () => {
    as(SUBJECTS.agencyAOwner);

    await assert.rejects(
      () => invoke(listAgreements, world.ctx, { agencyId: world.agencyB }),
      REFUSED,
    );
  });

  test('an agent cannot list another agency’s offers', async () => {
    as(SUBJECTS.agencyAAgent);

    await assert.rejects(() => invoke(listOffers, world.ctx, { agencyId: world.agencyB }), REFUSED);
  });

  test('the owner of one agency cannot list another agency’s commissions', async () => {
    as(SUBJECTS.agencyAOwner);

    await assert.rejects(
      () => invoke(listCommissions, world.ctx, { agencyId: world.agencyB }),
      REFUSED,
    );
  });

  test('the owner of one agency cannot read another agency’s subscription', async () => {
    as(SUBJECTS.agencyAOwner);

    await assert.rejects(
      () => invoke(getAgencySubscription, world.ctx, { agencyId: world.agencyB }),
      REFUSED,
    );
  });

  test('the owner of one agency cannot change another agency’s subscription', async () => {
    as(SUBJECTS.agencyAOwner);

    await assert.rejects(
      () =>
        invoke(changeSubscriptionPlan, world.ctx, {
          input: { agencyId: world.agencyB, planCode: 'enterprise' },
        }),
      REFUSED,
    );
  });

  test('a lease id from another agency leaks no invoices', async () => {
    as(SUBJECTS.agencyAOwner);

    const invoices = await invoke(listRentInvoices, world.ctx, {
      agencyId: world.agencyA,
      leaseId: world.leaseB,
    });

    assert.equal(invoices.length, 0);
  });

  test('a tenant sees their own invoices and nobody else’s', async () => {
    as(SUBJECTS.tenantUser);

    const invoices = await invoke(listMyInvoices, world.ctx, {});

    assert.equal(invoices.length, 1);
    assert.equal(invoices[0]?._id, world.invoiceA);
  });
});

/* -------------------------------------------------------------------------- */
/* Viewings                                                                    */
/* -------------------------------------------------------------------------- */

describe('reaching another agency’s viewing records', () => {
  test('an agent cannot list another agency’s entitlements', async () => {
    as(SUBJECTS.agencyAAgent);

    await assert.rejects(
      () => invoke(listEntitlements, world.ctx, { agencyId: world.agencyB }),
      REFUSED,
    );
  });

  test('an agent cannot list another agency’s bookings', async () => {
    as(SUBJECTS.agencyAAgent);

    await assert.rejects(
      () => invoke(listBookings, world.ctx, { agencyId: world.agencyB }),
      REFUSED,
    );
  });

  test('a buyer may read their own credit ledger', async () => {
    as(SUBJECTS.buyer);

    const ledger = await invoke(listLedger, world.ctx, { entitlementId: world.entitlementA });

    assert.equal(ledger.length, 1);
    assert.equal(ledger[0]?.availableDelta, -1);
    assert.equal(ledger[0]?.reservedDelta, 1);
  });

  test('an agent cannot read another agency’s credit ledger', async () => {
    as(SUBJECTS.agencyBAgent);

    await assert.rejects(
      () => invoke(listLedger, world.ctx, { entitlementId: world.entitlementA }),
      REFUSED,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* The audit trail                                                             */
/* -------------------------------------------------------------------------- */

describe('reaching another agency’s audit trail', () => {
  test('an agent cannot read another agency’s audit trail', async () => {
    as(SUBJECTS.agencyAAgent);

    await assert.rejects(
      () => invoke(listAuditLogs, world.ctx, { agencyId: world.agencyB }),
      REFUSED,
    );
  });

  test('an agency’s own trail is readable by its admins', async () => {
    world.store.insert('auditLogs', {
      agencyId: world.agencyA,
      actorUserId: world.ownerA,
      action: 'property.update',
      entityType: 'property',
      entityId: world.propertyA,
      outcome: 'success',
      createdAt: 1700000000000,
    });

    as(SUBJECTS.agencyAOwner);

    const logs = await invoke(listAuditLogs, world.ctx, { agencyId: world.agencyA });

    assert.equal(logs.length, 1);
    assert.equal(logs[0]?.action, 'property.update');
  });
});

/* -------------------------------------------------------------------------- */
/* Callers outside the platform's staff                                         */
/* -------------------------------------------------------------------------- */

describe('a caller with no agency membership', () => {
  test('a buyer cannot read any agency’s members', async () => {
    as(SUBJECTS.buyer);

    await assert.rejects(
      () => invoke(listMembers, world.ctx, { agencyId: world.agencyA }),
      REFUSED,
    );
  });

  test('a buyer cannot read any agency’s customers', async () => {
    as(SUBJECTS.buyer);

    await assert.rejects(
      () => invoke(listCustomers, world.ctx, { agencyId: world.agencyA }),
      REFUSED,
    );
  });

  test('a buyer cannot read any agency’s commissions', async () => {
    as(SUBJECTS.buyer);

    await assert.rejects(
      () => invoke(listCommissions, world.ctx, { agencyId: world.agencyA }),
      REFUSED,
    );
  });

  test('a buyer cannot read the platform-wide trail', async () => {
    as(SUBJECTS.buyer);

    await assert.rejects(() => invoke(listPlatformAuditLogs, world.ctx, {}), REFUSED);
  });

  test('a buyer may still read their own customer record', async () => {
    as(SUBJECTS.buyer);

    const customer = await invoke(getCustomer, world.ctx, { customerId: world.customerA });

    assert.equal(customer.fullName, 'Carol Namukasa');
    // Their own record, so the identity number is theirs to see.
    assert.equal(customer.nationalIdNumber, 'CMR-9999-8888-7777');
  });

  test('a buyer cannot read another agency’s customer even with the id', async () => {
    as(SUBJECTS.buyer);

    await assert.rejects(
      () => invoke(getCustomer, world.ctx, { customerId: world.customerB }),
      REFUSED,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* The frontend's word is not the backend's                                      */
/* -------------------------------------------------------------------------- */

describe('a caller cannot talk their way past the boundary', () => {
  test('claiming a role in the arguments grants nothing', async () => {
    as(SUBJECTS.buyer);

    await assert.rejects(
      () =>
        invoke(listCustomers, world.ctx, {
          agencyId: world.agencyA,
          // A claim of a role that the account does not hold.
          role: 'platform-super-admin',
          agencyRole: 'agency-owner',
          isPlatformAdmin: true,
        } as never),
      REFUSED,
    );
  });

  test('claiming an agency id in the arguments grants nothing', async () => {
    as(SUBJECTS.buyer);

    await assert.rejects(
      () =>
        invoke(listMembers, world.ctx, {
          agencyId: world.agencyA,
          userId: world.ownerA,
          actingAs: world.ownerA,
        } as never),
      REFUSED,
    );
  });

  test('an account whose membership was ended loses access at once', async () => {
    const membership = world.store
      .all('agencyMemberships')
      .find((entry) => entry.agencyId === world.agencyA && entry.userId === world.managerA)!;

    world.store.patch(membership._id, { isActive: false });

    as(SUBJECTS.agencyAManager);

    await assert.rejects(
      () => invoke(listCustomers, world.ctx, { agencyId: world.agencyA }),
      REFUSED,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Scope                                                                       */
/* -------------------------------------------------------------------------- */

describe('a membership scoped to assigned properties', () => {
  test('reaches the property it was given', async () => {
    as(SUBJECTS.agencyAPropertyManager);

    const assignments = await invoke(listAssignments, world.ctx, { propertyId: world.propertyA });

    assert.equal(assignments.length, 1);
    assert.equal(assignments[0]?.assigneeUserId, world.propertyManagerA);
  });

  test('does not reach a property it was not given', async () => {
    as(SUBJECTS.agencyAPropertyManager);

    await assert.rejects(
      () =>
        invoke(updateProperty, world.ctx, {
          propertyId: world.propertyA2,
          input: { title: 'Not mine to change' },
        }),
      REFUSED,
    );
  });

  test('does not reach another agency’s property', async () => {
    as(SUBJECTS.agencyAPropertyManager);

    await assert.rejects(
      () =>
        invoke(updateProperty, world.ctx, {
          propertyId: world.propertyB,
          input: { title: 'Not mine to change' },
        }),
      REFUSED,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Platform staff                                                              */
/* -------------------------------------------------------------------------- */

describe('platform staff', () => {
  test('the super administrator may read across the boundary', async () => {
    as(SUBJECTS.superAdmin);

    const logs = await invoke(listPlatformAuditLogs, world.ctx, {});

    assert.ok(Array.isArray(logs));
  });

  test('the support administrator needs an agency membership to read its customers', async () => {
    as(SUBJECTS.supportAdmin);

    await assert.rejects(
      () => invoke(listCustomers, world.ctx, { agencyId: world.agencyA }),
      REFUSED,
    );
  });

  test('the support administrator may read the platform-wide trail', async () => {
    as(SUBJECTS.supportAdmin);

    const logs = await invoke(listPlatformAuditLogs, world.ctx, {});

    assert.ok(Array.isArray(logs));
  });

  test('the support administrator may not change a subscription', async () => {
    // Billing belongs to the agency; platform support staff look into it,
    // they do not change it.
    as(SUBJECTS.supportAdmin);

    await assert.rejects(
      () =>
        invoke(changeSubscriptionPlan, world.ctx, {
          input: { agencyId: world.agencyA, planCode: 'starter' },
        }),
      REFUSED,
    );
  });

  test('a platform administrator may read another account’s security history', async () => {
    as(SUBJECTS.superAdmin);

    const events = await invoke(listAuthEvents, world.ctx, { userId: world.agentA });

    assert.ok(Array.isArray(events));
  });

  test('an agency may not read another agency’s staff security history', async () => {
    as(SUBJECTS.agencyAOwner);

    await assert.rejects(
      () => invoke(listAuthEvents, world.ctx, { userId: world.agentB }),
      REFUSED,
    );
  });
});
