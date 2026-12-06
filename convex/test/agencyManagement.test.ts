/**
 * Agency management — permissions and business workflows.
 *
 * Two kinds of test live here.
 *
 * The **permission** tests are the security gate for the agency workspace.
 * They try to reach data that belongs to another agency, or that the caller's
 * role does not cover, and assert that the attempt is refused. The rule being
 * proved is the same one the rest of the platform obeys: **an agency is the
 * boundary**, and a role decides what may be done *inside* an agency.
 *
 * The **workflow** tests prove that the agency management features actually
 * work — that a verification request is recorded and decided, that a
 * commission rule cannot be set to something impossible, that the dashboard's
 * figures are computed from the agency's own records and nobody else's.
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import {
  getAgencyProfile,
  getCommissionSettings,
  requestVerification,
  reviewVerification,
  updateAgencyBranding,
  updateAgencyProfile,
  updateCommissionSettings,
} from '../agencyAdmin.js';
import { agencyOverview, agentPerformance } from '../agencyDashboard.js';
import { listCommissionLedger, listInventory, listLeads } from '../agencyRecords.js';
import { agentWorkspace, getAgentPerformance } from '../agentWorkspace.js';
import { agencyPaymentReport } from '../reports.js';

import { invoke } from './harness.js';
import { SUBJECTS, createSecurityWorld } from './fixtures.js';
import type { SecurityWorld } from './fixtures.js';

let world: SecurityWorld;

/**
 * The refusal a forbidden or cross-agency attempt has to produce.
 *
 * A cross-agency read that names a document which does not exist in the
 * caller's own agency is refused as "not found" rather than as "forbidden" —
 * saying "that agent belongs to somebody else" would leak the other agency's
 * roster. Both are refusals, so both are matched here.
 */
const REFUSED =
  /not authorised|permission|forbidden|does not exist|does not work for this agency|not found/i;

beforeEach(() => {
  world = createSecurityWorld();

  const timestamp = Date.now();

  // The fixtures are dated, so anything the dashboard counts as "this month"
  // or "today" has to be dated now. These documents are what the aggregation
  // tests read.
  world.store.insert('inquiries', {
    propertyId: world.propertyA,
    agencyId: world.agencyA,
    agentId: world.agentA,
    message: 'Is the garden fenced?',
    contactPreference: 'phone',
    isRead: false,
    isResolved: false,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  world.store.insert('inquiries', {
    propertyId: world.propertyA2,
    agencyId: world.agencyA,
    agentId: world.peerAgentA,
    message: 'What is the rent?',
    contactPreference: 'email',
    isRead: true,
    isResolved: false,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  world.store.insert('inquiries', {
    propertyId: world.propertyB,
    agencyId: world.agencyB,
    agentId: world.agentB,
    message: 'Is the other agency’s property still available?',
    contactPreference: 'phone',
    isRead: false,
    isResolved: false,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  world.store.insert('viewingBookings', {
    agencyId: world.agencyA,
    propertyId: world.propertyA,
    agentId: world.agentA,
    creditState: 'reserved',
    guestName: 'Rita Kato',
    guestPhone: '+256772100040',
    scheduledFor: timestamp,
    slot: 'morning',
    status: 'confirmed',
    reservedAt: timestamp,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  world.store.insert('viewingBookings', {
    agencyId: world.agencyB,
    propertyId: world.propertyB,
    agentId: world.agentB,
    creditState: 'reserved',
    guestName: 'Eve Nakato',
    guestPhone: '+256772400001',
    scheduledFor: timestamp,
    slot: 'afternoon',
    status: 'confirmed',
    reservedAt: timestamp,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  world.store.insert('commissions', {
    agencyId: world.agencyA,
    propertyId: world.propertyA,
    agentId: world.agentA,
    type: 'agent',
    basis: 'sale',
    amount: 25_500_000,
    rate: 3,
    currency: 'UGX',
    status: 'pending',
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  world.store.insert('commissions', {
    agencyId: world.agencyB,
    propertyId: world.propertyB,
    agentId: world.agentB,
    type: 'agent',
    basis: 'sale',
    amount: 99_000_000,
    rate: 3,
    currency: 'UGX',
    status: 'pending',
    createdAt: timestamp,
    updatedAt: timestamp,
  });
});

/** Sign in as somebody. */
function as(subject: string): void {
  world.store.signIn(subject);
}

/* -------------------------------------------------------------------------- */
/* The agency dashboard                                                         */
/* -------------------------------------------------------------------------- */

describe('the agency dashboard', () => {
  test('an ordinary agent cannot read the agency-wide report', async () => {
    as(SUBJECTS.agencyAAgent);

    await assert.rejects(
      () => invoke(agencyOverview, world.ctx, { agencyId: world.agencyA }),
      REFUSED,
    );
  });

  test('an owner can read the agency-wide report', async () => {
    as(SUBJECTS.agencyAOwner);

    const overview = await invoke(agencyOverview, world.ctx, { agencyId: world.agencyA });

    assert.equal(overview.agency.id, world.agencyA);
    assert.ok(overview.properties.total > 0);
  });

  test('a manager can read the agency-wide report', async () => {
    as(SUBJECTS.agencyAManager);

    const overview = await invoke(agencyOverview, world.ctx, { agencyId: world.agencyA });

    assert.equal(overview.agency.id, world.agencyA);
  });

  test('a property manager can read the agency-wide report', async () => {
    as(SUBJECTS.agencyAPropertyManager);

    const overview = await invoke(agencyOverview, world.ctx, { agencyId: world.agencyA });

    assert.equal(overview.agency.id, world.agencyA);
  });

  test("another agency's owner cannot read this agency's report", async () => {
    as(SUBJECTS.agencyBOwner);

    await assert.rejects(
      () => invoke(agencyOverview, world.ctx, { agencyId: world.agencyA }),
      REFUSED,
    );
  });

  test('a buyer with no agency cannot read a report', async () => {
    as(SUBJECTS.buyer);

    await assert.rejects(
      () => invoke(agencyOverview, world.ctx, { agencyId: world.agencyA }),
      REFUSED,
    );
  });

  test('the report counts only the agency’s own properties', async () => {
    as(SUBJECTS.agencyAOwner);

    const overview = await invoke(agencyOverview, world.ctx, { agencyId: world.agencyA });

    // Agency A holds two listings in the fixtures and agency B holds one, so
    // the count has to be agency A's two and not the three.
    assert.equal(overview.properties.total, 2);
    assert.equal(overview.properties.available, 2);
    assert.equal(overview.properties.occupied, 0);
  });

  test('the report counts only the agency’s own viewings', async () => {
    as(SUBJECTS.agencyAOwner);

    const overview = await invoke(agencyOverview, world.ctx, { agencyId: world.agencyA });

    // One booking today for agency A and one for agency B. Only agency A's
    // may be counted.
    assert.equal(overview.viewings.today, 1);
  });

  test('the report counts only the agency’s own commissions', async () => {
    as(SUBJECTS.agencyAOwner);

    const overview = await invoke(agencyOverview, world.ctx, { agencyId: world.agencyA });

    // Agency A has a pending agent commission of 25,500,000; agency B has one
    // of 99,000,000 that must not appear.
    assert.equal(overview.commissions.pendingAmount, 25_500_000);
  });

  test('the report counts only the agency’s own team', async () => {
    as(SUBJECTS.agencyAOwner);

    const overview = await invoke(agencyOverview, world.ctx, { agencyId: world.agencyA });

    // Agency A has five members, agency B has two.
    assert.equal(overview.agents.total, 5);
  });

  test('the conversion funnel is measured over the window it asks for', async () => {
    as(SUBJECTS.agencyAOwner);

    const overview = await invoke(agencyOverview, world.ctx, {
      agencyId: world.agencyA,
      conversionDays: 30,
    });

    assert.equal(overview.period.conversionDays, 30);
    assert.ok(overview.conversion.enquiryToViewing.denominator >= 2);
  });
});

/* -------------------------------------------------------------------------- */
/* Agent performance                                                            */
/* -------------------------------------------------------------------------- */

describe('agent performance', () => {
  test('an ordinary agent cannot read the agency’s agent table', async () => {
    as(SUBJECTS.agencyAAgent);

    await assert.rejects(
      () => invoke(agentPerformance, world.ctx, { agencyId: world.agencyA }),
      REFUSED,
    );
  });

  test('the table holds the agency’s own people and nobody else’s', async () => {
    as(SUBJECTS.agencyAOwner);

    const rows = await invoke(agentPerformance, world.ctx, { agencyId: world.agencyA });

    const ids = rows.map((row) => row.userId);

    assert.ok(ids.includes(world.agentA));
    assert.ok(ids.includes(world.peerAgentA));
    assert.ok(!ids.includes(world.agentB));
    assert.ok(!ids.includes(world.ownerB));
  });

  test("another agency's owner cannot read this agency's agent table", async () => {
    as(SUBJECTS.agencyBOwner);

    await assert.rejects(
      () => invoke(agentPerformance, world.ctx, { agencyId: world.agencyA }),
      REFUSED,
    );
  });

  test('a manager can read one agent’s record from their own agency', async () => {
    as(SUBJECTS.agencyAManager);

    const record = await invoke(getAgentPerformance, world.ctx, {
      agencyId: world.agencyA,
      userId: world.agentA,
    });

    assert.equal(record.userId, world.agentA);
    assert.equal(record.enquiries, 1);
  });

  test('a manager cannot read an agent from another agency', async () => {
    as(SUBJECTS.agencyAManager);

    await assert.rejects(
      () =>
        invoke(getAgentPerformance, world.ctx, {
          agencyId: world.agencyA,
          userId: world.agentB,
        }),
      REFUSED,
    );
  });

  test('an agent may read their own record', async () => {
    as(SUBJECTS.agencyAAgent);

    const record = await invoke(getAgentPerformance, world.ctx, {
      agencyId: world.agencyA,
      userId: world.agentA,
    });

    assert.equal(record.userId, world.agentA);
  });

  test('an agent may not read a colleague’s record', async () => {
    as(SUBJECTS.agencyAAgent);

    await assert.rejects(
      () =>
        invoke(getAgentPerformance, world.ctx, {
          agencyId: world.agencyA,
          userId: world.peerAgentA,
        }),
      REFUSED,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* The agent workspace                                                          */
/* -------------------------------------------------------------------------- */

describe('the agent workspace', () => {
  test('an agent sees their own listings', async () => {
    as(SUBJECTS.agencyAAgent);

    const workspace = await invoke(agentWorkspace, world.ctx, {});

    const ids = workspace.properties.map((property) => property.id);

    assert.ok(ids.includes(world.propertyA));
    assert.ok(ids.includes(world.propertyA2));
  });

  test('an agent does not see a listing they have nothing to do with', async () => {
    as(SUBJECTS.agencyAAgent);

    const workspace = await invoke(agentWorkspace, world.ctx, {});

    const ids = workspace.properties.map((property) => property.id);

    assert.ok(!ids.includes(world.propertyB));
  });

  test('an agent sees only their own enquiries', async () => {
    as(SUBJECTS.agencyAAgent);

    const workspace = await invoke(agentWorkspace, world.ctx, {});

    assert.equal(workspace.enquiries.length, 1);
    assert.equal(workspace.enquiries[0]?.propertyId, world.propertyA);
  });

  test('an agent does not see a colleague’s enquiries', async () => {
    as(SUBJECTS.agencyAAgent);

    const workspace = await invoke(agentWorkspace, world.ctx, {});

    const propertyIds = workspace.enquiries.map((enquiry) => enquiry.propertyId);

    assert.ok(!propertyIds.includes(world.propertyA2));
  });

  test('an agent sees only their own commission', async () => {
    as(SUBJECTS.agencyAAgent);

    const workspace = await invoke(agentWorkspace, world.ctx, {});

    assert.equal(workspace.commissions.length, 1);
    assert.equal(workspace.commissions[0]?.amount, 25_500_000);
  });

  test('an agent sees only their own viewings', async () => {
    as(SUBJECTS.agencyAAgent);

    const workspace = await invoke(agentWorkspace, world.ctx, {});

    assert.equal(workspace.viewings.length, 1);
    assert.equal(workspace.viewings[0]?.propertyId, world.propertyA);
  });

  test('a buyer with no agency has no workspace at all', async () => {
    as(SUBJECTS.buyer);

    await assert.rejects(() => invoke(agentWorkspace, world.ctx, {}), REFUSED);
  });

  test('a property manager sees the listings assigned to them', async () => {
    as(SUBJECTS.agencyAPropertyManager);

    const workspace = await invoke(agentWorkspace, world.ctx, {});

    const ids = workspace.properties.map((property) => property.id);

    assert.ok(ids.includes(world.propertyA));
    assert.ok(!ids.includes(world.propertyA2));
  });
});

/* -------------------------------------------------------------------------- */
/* The agency profile, branding and settings                                    */
/* -------------------------------------------------------------------------- */

describe('the agency profile', () => {
  test('an ordinary agent cannot change the agency profile', async () => {
    as(SUBJECTS.agencyAAgent);

    await assert.rejects(
      () =>
        invoke(updateAgencyProfile, world.ctx, {
          agencyId: world.agencyA,
          input: { description: 'A very new description' },
        }),
      REFUSED,
    );
  });

  test('an owner can change the agency profile', async () => {
    as(SUBJECTS.agencyAOwner);

    await invoke(updateAgencyProfile, world.ctx, {
      agencyId: world.agencyA,
      input: { description: 'We have been selling homes in Kampala since 2009.' },
    });

    const profile = await invoke(getAgencyProfile, world.ctx, { agencyId: world.agencyA });

    assert.equal(profile.description, 'We have been selling homes in Kampala since 2009.');
  });

  test("another agency's owner cannot change this agency's profile", async () => {
    as(SUBJECTS.agencyBOwner);

    await assert.rejects(
      () =>
        invoke(updateAgencyProfile, world.ctx, {
          agencyId: world.agencyA,
          input: { description: 'Taken over.' },
        }),
      REFUSED,
    );
  });

  test('a colour that is not a colour is refused', async () => {
    as(SUBJECTS.agencyAOwner);

    await assert.rejects(
      () =>
        invoke(updateAgencyBranding, world.ctx, {
          agencyId: world.agencyA,
          input: { primaryColour: 'emerald' },
        }),
      /colour/i,
    );
  });

  test('an owner can set the branding', async () => {
    as(SUBJECTS.agencyAOwner);

    await invoke(updateAgencyBranding, world.ctx, {
      agencyId: world.agencyA,
      input: { primaryColour: '#123456', tagline: 'Kampala since 2009' },
    });

    const profile = await invoke(getAgencyProfile, world.ctx, { agencyId: world.agencyA });

    assert.equal(profile.primaryColour, '#123456');
    assert.equal(profile.tagline, 'Kampala since 2009');
  });
});

/* -------------------------------------------------------------------------- */
/* Commission rules                                                             */
/* -------------------------------------------------------------------------- */

describe('commission rules', () => {
  test('an ordinary agent cannot read the agency’s commission rules', async () => {
    as(SUBJECTS.agencyAAgent);

    await assert.rejects(
      () => invoke(getCommissionSettings, world.ctx, { agencyId: world.agencyA }),
      REFUSED,
    );
  });

  test('an owner gets the agency’s defaults when none are set', async () => {
    as(SUBJECTS.agencyAOwner);

    const settings = await invoke(getCommissionSettings, world.ctx, { agencyId: world.agencyA });

    assert.equal(settings.agencyRate, 5);
    assert.equal(settings.agentRate, 2.5);
    assert.equal(settings.payoutDays, 30);
  });

  test('an owner can set the commission rules', async () => {
    as(SUBJECTS.agencyAOwner);

    await invoke(updateCommissionSettings, world.ctx, {
      agencyId: world.agencyA,
      input: { agencyRate: 6, agentRate: 3, payoutDays: 14 },
    });

    const settings = await invoke(getCommissionSettings, world.ctx, { agencyId: world.agencyA });

    assert.equal(settings.agencyRate, 6);
    assert.equal(settings.agentRate, 3);
    assert.equal(settings.payoutDays, 14);
  });

  test('the headline rate is written to the agency document too', async () => {
    as(SUBJECTS.agencyAOwner);

    await invoke(updateCommissionSettings, world.ctx, {
      agencyId: world.agencyA,
      input: { agencyRate: 7.5, agentRate: 4 },
    });

    const agency = world.store.get(world.agencyA);

    assert.equal(agency?.commissionRate, 7.5);
  });

  test("an agent's share may not exceed the agency's own rate", async () => {
    as(SUBJECTS.agencyAOwner);

    await assert.rejects(
      () =>
        invoke(updateCommissionSettings, world.ctx, {
          agencyId: world.agencyA,
          input: { agencyRate: 5, agentRate: 8 },
        }),
      /more than|rate/i,
    );
  });

  test('a rate outside zero to a hundred is refused', async () => {
    as(SUBJECTS.agencyAOwner);

    await assert.rejects(
      () =>
        invoke(updateCommissionSettings, world.ctx, {
          agencyId: world.agencyA,
          input: { agencyRate: 140 },
        }),
      /between 0 and 100/i,
    );
  });

  test('a referral that is switched on has to have a rate', async () => {
    as(SUBJECTS.agencyAOwner);

    await assert.rejects(
      () =>
        invoke(updateCommissionSettings, world.ctx, {
          agencyId: world.agencyA,
          input: { referralEnabled: true, referralRate: 0 },
        }),
      /referral rate/i,
    );
  });

  test("another agency's owner cannot read or change these rules", async () => {
    as(SUBJECTS.agencyBOwner);

    await assert.rejects(
      () => invoke(getCommissionSettings, world.ctx, { agencyId: world.agencyA }),
      REFUSED,
    );

    await assert.rejects(
      () =>
        invoke(updateCommissionSettings, world.ctx, {
          agencyId: world.agencyA,
          input: { agencyRate: 1 },
        }),
      REFUSED,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Verification                                                                 */
/* -------------------------------------------------------------------------- */

describe('verification', () => {
  const documents = {
    registrationNumber: 'REG-2024-0091',
    registrationDocumentUrl: 'https://documents.test/registration.pdf',
    taxDocumentUrl: 'https://documents.test/tax.pdf',
    idDocumentUrl: 'https://documents.test/id.pdf',
  };

  test('an agency owner can ask to be verified', async () => {
    as(SUBJECTS.agencyAOwner);

    const result = await invoke(requestVerification, world.ctx, {
      agencyId: world.agencyA,
      input: documents,
    });

    assert.ok(result.verificationId);
  });

  test('a request without all three documents is refused', async () => {
    as(SUBJECTS.agencyAOwner);

    await assert.rejects(
      () =>
        invoke(requestVerification, world.ctx, {
          agencyId: world.agencyA,
          input: { ...documents, taxDocumentUrl: '' },
        }),
      /certificate|tax|identity/i,
    );
  });

  test('a second request while one is waiting is refused', async () => {
    as(SUBJECTS.agencyAOwner);

    await invoke(requestVerification, world.ctx, {
      agencyId: world.agencyA,
      input: documents,
    });

    await assert.rejects(
      () =>
        invoke(requestVerification, world.ctx, {
          agencyId: world.agencyA,
          input: documents,
        }),
      /already|waiting/i,
    );
  });

  test('only platform staff may decide a request', async () => {
    as(SUBJECTS.agencyAOwner);

    const { verificationId } = await invoke(requestVerification, world.ctx, {
      agencyId: world.agencyA,
      input: documents,
    });

    await assert.rejects(
      () =>
        invoke(reviewVerification, world.ctx, {
          verificationId,
          decision: 'approved',
        }),
      REFUSED,
    );
  });

  test('approving a request verifies the agency', async () => {
    as(SUBJECTS.agencyAOwner);

    const { verificationId } = await invoke(requestVerification, world.ctx, {
      agencyId: world.agencyA,
      input: documents,
    });

    as(SUBJECTS.superAdmin);

    await invoke(reviewVerification, world.ctx, {
      verificationId,
      decision: 'approved',
    });

    const agency = world.store.get(world.agencyA);

    assert.equal(agency?.isVerified, true);
    assert.ok(agency?.verifiedAt);
  });

  test('refusing a request needs a reason and leaves the agency unverified', async () => {
    as(SUBJECTS.agencyAOwner);

    const { verificationId } = await invoke(requestVerification, world.ctx, {
      agencyId: world.agencyA,
      input: documents,
    });

    as(SUBJECTS.superAdmin);

    await assert.rejects(
      () =>
        invoke(reviewVerification, world.ctx, {
          verificationId,
          decision: 'rejected',
        }),
      /why|refused/i,
    );

    await invoke(reviewVerification, world.ctx, {
      verificationId,
      decision: 'rejected',
      reviewNotes: 'The tax certificate is out of date.',
    });

    const agency = world.store.get(world.agencyA);

    assert.equal(agency?.isVerified, false);
  });

  test('a decided request cannot be decided again', async () => {
    as(SUBJECTS.agencyAOwner);

    const { verificationId } = await invoke(requestVerification, world.ctx, {
      agencyId: world.agencyA,
      input: documents,
    });

    as(SUBJECTS.superAdmin);

    await invoke(reviewVerification, world.ctx, {
      verificationId,
      decision: 'approved',
    });

    await assert.rejects(
      () =>
        invoke(reviewVerification, world.ctx, {
          verificationId,
          decision: 'rejected',
          reviewNotes: 'Changed my mind.',
        }),
      /already/i,
    );
  });

  test('the agency sees its own verification state', async () => {
    as(SUBJECTS.agencyAOwner);

    await invoke(requestVerification, world.ctx, {
      agencyId: world.agencyA,
      input: documents,
    });

    const profile = await invoke(getAgencyProfile, world.ctx, { agencyId: world.agencyA });

    assert.equal(profile.verification?.status, 'pending');
  });
});

/* -------------------------------------------------------------------------- */
/* The agency's records                                                         */
/* -------------------------------------------------------------------------- */

describe('the agency’s records', () => {
  test('an ordinary agent cannot read the whole inventory', async () => {
    as(SUBJECTS.agencyAAgent);

    await assert.rejects(
      () => invoke(listInventory, world.ctx, { agencyId: world.agencyA }),
      REFUSED,
    );
  });

  test('the inventory holds only the agency’s own listings', async () => {
    as(SUBJECTS.agencyAOwner);

    const rows = await invoke(listInventory, world.ctx, { agencyId: world.agencyA });

    const ids = rows.map((row) => row.id);

    assert.ok(ids.includes(world.propertyA));
    assert.ok(!ids.includes(world.propertyB));
  });

  test('the leads hold only the agency’s own enquiries', async () => {
    as(SUBJECTS.agencyAOwner);

    const rows = await invoke(listLeads, world.ctx, { agencyId: world.agencyA });

    // Agency A has two enquiries and one customer record that never came
    // through an enquiry, so three leads. Agency B's enquiry and customer are
    // not among them.
    assert.equal(rows.length, 3);
    assert.ok(rows.every((row) => row.propertyTitle !== 'Agency B bungalow in Entebbe'));
    assert.ok(rows.every((row) => row.fullName !== 'David Ssempebwa'));
  });

  test("another agency's owner cannot read this agency's leads", async () => {
    as(SUBJECTS.agencyBOwner);

    await assert.rejects(() => invoke(listLeads, world.ctx, { agencyId: world.agencyA }), REFUSED);
  });

  test('the commission ledger holds only the agency’s own commissions', async () => {
    as(SUBJECTS.agencyAOwner);

    const rows = await invoke(listCommissionLedger, world.ctx, { agencyId: world.agencyA });

    assert.ok(rows.every((row) => row.amount !== 99_000_000));
  });

  test('an ordinary agent cannot read the commission ledger', async () => {
    as(SUBJECTS.agencyAAgent);

    await assert.rejects(
      () => invoke(listCommissionLedger, world.ctx, { agencyId: world.agencyA }),
      REFUSED,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* The payment report                                                           */
/* -------------------------------------------------------------------------- */

describe('the payment report', () => {
  test('an ordinary agent cannot read the payment report', async () => {
    as(SUBJECTS.agencyAAgent);

    await assert.rejects(
      () => invoke(agencyPaymentReport, world.ctx, { agencyId: world.agencyA }),
      REFUSED,
    );
  });

  test("another agency's owner cannot read this agency's report", async () => {
    as(SUBJECTS.agencyBOwner);

    await assert.rejects(
      () => invoke(agencyPaymentReport, world.ctx, { agencyId: world.agencyA }),
      REFUSED,
    );
  });

  test('the totals agree with the rows underneath them', async () => {
    as(SUBJECTS.agencyAOwner);

    const report = await invoke(agencyPaymentReport, world.ctx, { agencyId: world.agencyA });

    const sum = report.rows.reduce((total, row) => total + row.amount, 0);

    assert.equal(report.summary.total, sum);
    assert.equal(report.summary.count, report.rows.length);
  });

  test('the report holds only the agency’s own money', async () => {
    as(SUBJECTS.agencyAOwner);

    const report = await invoke(agencyPaymentReport, world.ctx, { agencyId: world.agencyA });

    // Agency B's lease and invoice are not in this report.
    assert.ok(report.rows.every((row) => row.propertyTitle !== 'Agency B bungalow in Entebbe'));
  });
});

/* -------------------------------------------------------------------------- */
/* The boundaries are checked before the permissions                             */
/* -------------------------------------------------------------------------- */

describe('the tenant boundary comes first', () => {
  test('a caller with no membership is refused even for a role that would allow it', async () => {
    as(SUBJECTS.buyer);

    // The buyer's platform role grants nothing inside an agency, and the
    // refusal must happen before any permission is evaluated.
    await assert.rejects(
      () => invoke(listInventory, world.ctx, { agencyId: world.agencyA }),
      REFUSED,
    );
  });

  test('a deactivated membership loses access', async () => {
    const membership = world.store
      .all('agencyMemberships')
      .find((entry) => entry.userId === world.agentA && entry.agencyId === world.agencyA);

    world.store.patch(membership!._id, { isActive: false });

    as(SUBJECTS.agencyAAgent);

    await assert.rejects(() => invoke(agentWorkspace, world.ctx, {}), REFUSED);
  });
});
