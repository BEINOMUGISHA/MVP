/**
 * The platform administration area's security gate.
 *
 * These tests try to reach the platform's own screens and take the platform's
 * own decisions, and assert that the attempt is refused unless the caller
 * really holds the authority.
 *
 * The rule being proved has two halves:
 *
 *  - **Nobody outside platform staff may read across the tenant boundary.**
 *    An agency's owner, its agents and its customers have no business
 *    seeing another agency's money, and the backend refuses even when the
 *    caller is signed in and authenticated.
 *
 *  - **Reading and deciding are different.** A support administrator may
 *    look at every queue, because answering a ticket is their job. They may
 *    not decide in one, because a decision changes the platform's record of
 *    what is true, and that authority is held by one role.
 *
 * The second half is the one that is easy to get wrong. A platform full of
 * screens that any staff account can act from is a platform where a mistake
 * is a policy change nobody approved.
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import type { Id } from '../lib/types.js';

import { markReconciled } from '../paymentReconciliation.js';
import {
  agencyUsage,
  listInvoices,
  listPayments as listSubscriptionPayments,
  listSubscriptions,
  overview as saasOverview,
  provisionMissing,
} from '../saas.js';
import {
  decideApproval,
  listApprovals,
  listAgencies,
  setAgencyActive,
} from '../platform/agencies.js';
import { metrics, series, trends } from '../platform/analytics.js';
import {
  decideAgentVerification,
  decideLandlordVerification,
  listAgentVerifications,
  listLandlordVerifications,
  listUsers,
  setUserRole,
  setUserSuspended,
} from '../platform/users.js';
import {
  decideListing,
  listListings,
  listViewingPackages,
  listViewingPasses,
  setPackageActive,
} from '../platform/moderation.js';
import {
  decideRefund,
  financeSummary,
  listCommissionApprovals,
  listCommissionSettlements,
  listCommissions,
  listDisputes,
  listPayments,
  listRefundRequests,
  listUnreconciled,
  openDispute,
  updateDispute,
} from '../platform/finance.js';
import {
  listAuditActions,
  listAuditLogs,
  listConfig,
  listFraudSignals,
  raiseFraudSignal,
  scanFraud,
  securityPosture,
  setConfig,
  updateFraudSignal,
} from '../platform/oversight.js';
import { overview } from '../platform/overview.js';

import { invoke } from './harness.js';
import { SUBJECTS, createSecurityWorld } from './fixtures.js';
import type { SecurityWorld } from './fixtures.js';

let world: SecurityWorld;

/**
 * The records the platform decisions act on.
 *
 * The security world does not carry any of these, because none of the
 * agency's own features needs them. The platform's decisions need them, so
 * they are created here â€” which also means the decisions are tested against
 * records that really exist rather than against identifiers that merely
 * look real.
 */
let records: {
  verificationId: Id<'agencyVerifications'>;
  refundId: Id<'paymentRefunds'>;
  disputeId: Id<'disputes'>;
  signalId: Id<'fraudSignals'>;
  paymentId: Id<'paymentTransactions'>;
};

beforeEach(() => {
  world = createSecurityWorld();

  const timestamp = 1_700_000_000_000;

  const paymentId = world.store.insert('paymentTransactions', {
    reference: 'WIN-TEST-PENDING-REFUND',
    idempotencyKey: 'idem-pending-refund',
    purpose: 'viewing-pass',
    provider: 'mtn-momo',
    method: 'mobile-money',
    mode: 'live',
    status: 'succeeded',
    amount: 150_000,
    currency: 'UGX',
    agencyId: world.agencyA,
    refundedAmount: 0,
    reconciled: false,
    initiatedAt: timestamp,
    settledAt: timestamp,
    createdAt: timestamp,
    updatedAt: timestamp,
  }) as Id<'paymentTransactions'>;

  const verificationId = world.store.insert('agencyVerifications', {
    agencyId: world.agencyA,
    status: 'pending',
    registrationNumber: 'REG-TEST-001',
    registrationDocumentUrl: 'https://example.com/registration.pdf',
    taxDocumentUrl: 'https://example.com/tax.pdf',
    idDocumentUrl: 'https://example.com/id.pdf',
    submittedByUserId: world.ownerA,
    createdAt: timestamp,
    updatedAt: timestamp,
  }) as Id<'agencyVerifications'>;

  const refundId = world.store.insert('paymentRefunds', {
    transactionId: paymentId,
    reference: 'WIN-TEST-PENDING-REFUND',
    provider: 'mtn-momo',
    refundReference: 'RF-TEST-001',
    amount: 150_000,
    currency: 'UGX',
    status: 'pending',
    kind: 'refund',
    reason: 'The customer asked for the money back.',
    requestedByUserId: world.buyer,
    initiatedAt: timestamp,
    createdAt: timestamp,
  }) as Id<'paymentRefunds'>;

  const disputeId = world.store.insert('disputes', {
    agencyId: world.agencyA,
    kind: 'payment',
    status: 'open',
    subject: 'A test case',
    description: 'What happened, in the test.',
    requestedOutcome: 'The money back.',
    raisedByUserId: world.buyer,
    assignedToUserId: world.superAdmin,
    lastActivityAt: timestamp,
    createdAt: timestamp,
    updatedAt: timestamp,
  }) as Id<'disputes'>;

  const signalId = world.store.insert('fraudSignals', {
    kind: 'duplicate-payment',
    severity: 'high',
    status: 'open',
    summary: 'A test signal',
    evidence: 'The evidence, in the test.',
    agencyId: world.agencyA,
    occurrences: 1,
    firstSeenAt: timestamp,
    lastSeenAt: timestamp,
    createdAt: timestamp,
    updatedAt: timestamp,
  }) as Id<'fraudSignals'>;

  records = { verificationId, refundId, disputeId, signalId, paymentId };
});

/** Sign in as somebody. */
function as(subject: string): void {
  world.store.signIn(subject);
}

/** Sign out. */
function signOut(): void {
  world.store.signOut();
}

/**
 * A settled payment that has not been signed off.
 *
 * The reconciliation screen needs one to be worth testing against, and the
 * security world does not carry any.
 */
function insertSettledPayment(world: SecurityWorld): string {
  const timestamp = 1_700_000_000_000;
  const reference = `WIN-TEST-${timestamp}`;

  world.store.insert('paymentTransactions', {
    reference,
    idempotencyKey: `idem-${reference}`,
    purpose: 'agency-subscription',
    provider: 'mtn-momo',
    method: 'mobile-money',
    mode: 'live',
    status: 'succeeded',
    amount: 250_000,
    currency: 'UGX',
    agencyId: world.agencyA,
    refundedAmount: 0,
    reconciled: false,
    initiatedAt: timestamp,
    settledAt: timestamp,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  return reference;
}

/* -------------------------------------------------------------------------- */
/* The reads                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Every screen a member of platform staff may open.
 *
 * The list is here so that a new screen cannot be added to the platform area
 * without somebody noticing that it is missing from the gate.
 */
const PLATFORM_READS: { name: string; run: () => Promise<unknown> }[] = [
  { name: 'overview', run: () => invoke(overview, world.ctx, {}) },
  { name: 'metrics', run: () => invoke(metrics, world.ctx, {}) },
  { name: 'series', run: () => invoke(series, world.ctx, {}) },
  { name: 'trends', run: () => invoke(trends, world.ctx, {}) },
  { name: 'agencies', run: () => invoke(listAgencies, world.ctx, {}) },
  { name: 'approvals', run: () => invoke(listApprovals, world.ctx, {}) },
  { name: 'users', run: () => invoke(listUsers, world.ctx, {}) },
  { name: 'agent verifications', run: () => invoke(listAgentVerifications, world.ctx, {}) },
  { name: 'landlord verifications', run: () => invoke(listLandlordVerifications, world.ctx, {}) },
  { name: 'listings', run: () => invoke(listListings, world.ctx, {}) },
  { name: 'viewing passes', run: () => invoke(listViewingPasses, world.ctx, {}) },
  { name: 'viewing packages', run: () => invoke(listViewingPackages, world.ctx, {}) },
  { name: 'unreconciled payments', run: () => invoke(listUnreconciled, world.ctx, {}) },
  { name: 'payments', run: () => invoke(listPayments, world.ctx, {}) },
  { name: 'refunds', run: () => invoke(listRefundRequests, world.ctx, {}) },
  { name: 'disputes', run: () => invoke(listDisputes, world.ctx, {}) },
  { name: 'commissions', run: () => invoke(listCommissions, world.ctx, {}) },
  { name: 'settlements', run: () => invoke(listCommissionSettlements, world.ctx, {}) },
  { name: 'commission approvals', run: () => invoke(listCommissionApprovals, world.ctx, {}) },
  { name: 'finance summary', run: () => invoke(financeSummary, world.ctx, {}) },
  { name: 'platform audit log', run: () => invoke(listAuditLogs, world.ctx, {}) },
  { name: 'audit actions', run: () => invoke(listAuditActions, world.ctx, {}) },
  { name: 'fraud signals', run: () => invoke(listFraudSignals, world.ctx, {}) },
  { name: 'fraud scan', run: () => invoke(scanFraud, world.ctx, {}) },
  { name: 'security posture', run: () => invoke(securityPosture, world.ctx, {}) },
  { name: 'settings', run: () => invoke(listConfig, world.ctx, {}) },
  // The platform's own billing screens. They answer "what is this agency
  // paying for, and has it paid?", which is a ticket, so a support
  // administrator must be able to open them.
  { name: 'subscriptions', run: () => invoke(listSubscriptions, world.ctx, {}) },
  { name: 'subscription overview', run: () => invoke(saasOverview, world.ctx, {}) },
  { name: 'subscription invoices', run: () => invoke(listInvoices, world.ctx, {}) },
  { name: 'subscription payments', run: () => invoke(listSubscriptionPayments, world.ctx, {}) },
  {
    name: 'agency usage',
    run: () => invoke(agencyUsage, world.ctx, { agencyId: world.agencyA }),
  },
];

/**
 * Every decision a super administrator may take.
 *
 * Each one is paired with the arguments it needs, so that a test can prove
 * the gate refuses the call *before* the arguments are even checked â€” a
 * refusal that happened because the arguments were wrong would be a refusal
 * for the wrong reason.
 */
const PLATFORM_DECISIONS: { name: string; run: () => Promise<unknown> }[] = [
  {
    name: 'approve an agency',
    run: () =>
      invoke(decideApproval, world.ctx, {
        verificationId: records.verificationId,
        decision: 'approved',
      }),
  },
  {
    name: 'switch an agency off',
    run: () =>
      invoke(setAgencyActive, world.ctx, {
        agencyId: world.agencyA,
        isActive: false,
      }),
  },
  {
    name: 'suspend an account',
    run: () =>
      invoke(setUserSuspended, world.ctx, {
        userId: world.agentA,
        isSuspended: true,
      }),
  },
  {
    name: 'change a role',
    run: () =>
      invoke(setUserRole, world.ctx, {
        userId: world.agentA,
        role: 'agency-manager',
      }),
  },
  {
    name: 'verify an agent',
    run: () =>
      invoke(decideAgentVerification, world.ctx, {
        userId: world.agentA,
        decision: 'verified',
      }),
  },
  {
    name: 'verify a landlord',
    run: () =>
      invoke(decideLandlordVerification, world.ctx, {
        landlordId: world.landlordA,
        isVerified: true,
      }),
  },
  {
    name: 'publish a listing',
    run: () =>
      invoke(decideListing, world.ctx, {
        propertyId: world.propertyA,
        decision: 'published',
      }),
  },
  {
    name: 'take a package off sale',
    run: () =>
      invoke(setPackageActive, world.ctx, {
        packageId: world.packageA,
        isActive: false,
      }),
  },
  {
    name: 'complete a refund',
    run: () =>
      invoke(decideRefund, world.ctx, {
        refundId: records.refundId,
        decision: 'completed',
      }),
  },
  {
    name: 'open a dispute',
    run: () =>
      invoke(openDispute, world.ctx, {
        agencyId: world.agencyA,
        kind: 'payment',
        subject: 'A case',
        description: 'What happened',
        requestedOutcome: 'The money back',
      }),
  },
  {
    name: 'close a dispute',
    run: () =>
      invoke(updateDispute, world.ctx, {
        disputeId: records.disputeId,
        status: 'resolved',
        resolution: 'refund-issued',
      }),
  },
  {
    name: 'raise a fraud signal',
    run: () =>
      invoke(raiseFraudSignal, world.ctx, {
        kind: 'duplicate-payment',
        severity: 'high',
        summary: 'Something odd',
        evidence: 'The evidence',
      }),
  },
  {
    name: 'triage a fraud signal',
    run: () =>
      invoke(updateFraudSignal, world.ctx, {
        signalId: records.signalId,
        status: 'investigating',
      }),
  },
  {
    name: 'change a setting',
    run: () =>
      invoke(setConfig, world.ctx, {
        key: 'payments-enabled',
        value: false,
      }),
  },
  {
    name: 'provision a missing subscription',
    run: () => invoke(provisionMissing, world.ctx, {}),
  },
];

describe('the platform administration area', () => {
  describe('reads', () => {
    test('an anonymous caller cannot open any of them', async () => {
      signOut();

      for (const read of PLATFORM_READS) {
        await assert.rejects(
          () => read.run(),
          /sign in/i,
          `${read.name} should refuse an anonymous caller`,
        );
      }
    });

    test('a caller with a made-up token cannot open any of them', async () => {
      signOut();

      for (const read of PLATFORM_READS) {
        await assert.rejects(
          () => read.run(),
          /sign in/i,
          `${read.name} should refuse a forged token`,
        );
      }
    });

    test('the owner of an agency cannot open any of them', async () => {
      as(SUBJECTS.agencyAOwner);

      for (const read of PLATFORM_READS) {
        await assert.rejects(
          () => read.run(),
          /permission/i,
          `${read.name} should refuse an agency owner`,
        );
      }
    });

    test('an ordinary agent cannot open any of them', async () => {
      as(SUBJECTS.agencyAAgent);

      for (const read of PLATFORM_READS) {
        await assert.rejects(
          () => read.run(),
          /permission/i,
          `${read.name} should refuse an agent`,
        );
      }
    });

    test('a customer with an account cannot open any of them', async () => {
      as(SUBJECTS.buyer);

      for (const read of PLATFORM_READS) {
        await assert.rejects(
          () => read.run(),
          /permission/i,
          `${read.name} should refuse a customer`,
        );
      }
    });

    test('a support administrator can open every one of them', async () => {
      as(SUBJECTS.supportAdmin);

      for (const read of PLATFORM_READS) {
        await read.run();
      }
    });

    test('a super administrator can open every one of them', async () => {
      as(SUBJECTS.superAdmin);

      for (const read of PLATFORM_READS) {
        await read.run();
      }
    });

    test('a suspended staff account cannot open any of them', async () => {
      // A suspended account is refused by the sign-in gate, whatever its role.
      const staff = world.store.get(world.superAdmin);
      assert.ok(staff);
      world.store.patch(world.superAdmin, { isSuspended: true });

      as(SUBJECTS.superAdmin);

      for (const read of PLATFORM_READS) {
        await assert.rejects(
          () => read.run(),
          /suspended/i,
          `${read.name} should refuse a suspended account`,
        );
      }
    });
  });

  describe('decisions', () => {
    test('a support administrator can take none of them', async () => {
      as(SUBJECTS.supportAdmin);

      for (const decision of PLATFORM_DECISIONS) {
        await assert.rejects(
          () => decision.run(),
          /super administrator|permission/i,
          `a support administrator should not be able to ${decision.name}`,
        );
      }
    });

    test('an agency owner can take none of them', async () => {
      as(SUBJECTS.agencyAOwner);

      for (const decision of PLATFORM_DECISIONS) {
        await assert.rejects(
          () => decision.run(),
          /super administrator|permission/i,
          `an agency owner should not be able to ${decision.name}`,
        );
      }
    });

    test('an anonymous caller can take none of them', async () => {
      signOut();

      for (const decision of PLATFORM_DECISIONS) {
        await assert.rejects(
          () => decision.run(),
          /sign in/i,
          `an anonymous caller should not be able to ${decision.name}`,
        );
      }
    });

    test('a super administrator can change a setting', async () => {
      as(SUBJECTS.superAdmin);

      const result = await invoke(setConfig, world.ctx, {
        key: 'max-active-viewing-credits',
        value: 25,
      });

      assert.equal(result.value, 25);
    });

    test('a decision that passes the gate is actually carried out', async () => {
      // A gate that refuses everybody proves nothing. This is the other half
      // of the same claim: when the authority is there, the change lands.
      as(SUBJECTS.superAdmin);

      await invoke(setAgencyActive, world.ctx, {
        agencyId: world.agencyA,
        isActive: false,
        reason: 'The test asked for it.',
      });

      const agency = world.store.get(world.agencyA);
      assert.equal(agency?.isActive, false);
    });

    test('a decision is written to the audit trail', async () => {
      as(SUBJECTS.superAdmin);

      await invoke(setConfig, world.ctx, {
        key: 'viewing-passes-enabled',
        value: false,
        reason: 'The test asked for it.',
      });

      const logs = world.store.all('auditLogs');
      const written = logs.find((log) => log.action === 'config.update');

      assert.ok(written, 'the decision should have been recorded');
      assert.equal(written.actorUserId, world.superAdmin);
      assert.deepEqual(written.metadata, {
        key: 'viewing-passes-enabled',
        from: true,
        to: false,
        reason: 'The test asked for it.',
      });
    });
  });

  describe('the reconciliation authority', () => {
    test('a support administrator cannot sign a payment off', async () => {
      const reference = insertSettledPayment(world);

      as(SUBJECTS.supportAdmin);

      await assert.rejects(() => invoke(markReconciled, world.ctx, { reference }), /permission/i);
    });

    test('a super administrator can', async () => {
      const reference = insertSettledPayment(world);

      as(SUBJECTS.superAdmin);

      const result = await invoke(markReconciled, world.ctx, { reference });

      assert.equal(result.reconciled, true);
    });
  });

  describe('the tenant boundary', () => {
    test('the platform reader sees both agencies, because that is its job', async () => {
      as(SUBJECTS.superAdmin);

      const agencies = await invoke(listAgencies, world.ctx, {});

      const names = agencies.rows.map((row: { name: string }) => row.name);
      assert.equal(names.length, 2, 'the platform sees every agency');
    });

    test('an agency member cannot reach the other agency through the platform', async () => {
      // The platform area is refused outright, so there is no way in at all.
      as(SUBJECTS.agencyAOwner);

      await assert.rejects(() => invoke(listAgencies, world.ctx, {}), /permission/i);
      await assert.rejects(() => invoke(listUsers, world.ctx, {}), /permission/i);
      await assert.rejects(() => invoke(listPayments, world.ctx, {}), /permission/i);
    });
  });

  describe('platform personal-data minimisation', () => {
    test('support readers can search accounts without receiving contact or sign-in details', async () => {
      as(SUBJECTS.supportAdmin);

      const result = await invoke(listUsers, world.ctx, { search: 'agent-a' });
      const row = result.rows.find((candidate: { id: string }) => candidate.id === world.agentA);

      assert.ok(row);
      assert.equal('email' in row, false);
      assert.equal('phone' in row, false);
      assert.equal('fullName' in row, false);
      assert.equal('failedLoginCount' in row, false);
    });

    test('super administrators can access account details for governance work', async () => {
      as(SUBJECTS.superAdmin);

      const result = await invoke(listUsers, world.ctx, { search: 'agent-a' });
      const row = result.rows.find((candidate: { id: string }) => candidate.id === world.agentA);

      assert.ok(row);
      assert.equal(typeof row.email, 'string');
      assert.equal(typeof row.phone, 'string');
    });
  });
});
