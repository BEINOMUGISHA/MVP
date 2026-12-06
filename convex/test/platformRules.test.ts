/**
 * The platform's own arithmetic, tested.
 *
 * The rules that produce the dashboard figures, the security findings and
 * the fraud signals are pure functions, so they can be tested against
 * constructed worlds. That matters more than usual here: these numbers are
 * what the platform tells its staff, and a number that is subtly wrong is
 * worse than no number at all, because it is believed.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  assessSecurityPosture,
  computePlatformMetrics,
  computeTrend,
  countsAsRevenue,
  dailySeries,
  detectAccountMultiplicity,
  detectDuplicatePayments,
  detectFailedLoginBurst,
  detectRefundConcentration,
  isCompletedDeal,
  isCompletedViewing,
  netRevenueOf,
  platformShareOf,
  scanForFraud,
  type SecurityAuditInput,
} from '@webinfo-net/business-logic';

const NOW = 1_700_000_000_000;
const DAY = 86_400_000;

/* -------------------------------------------------------------------------- */
/* The metrics                                                                 */
/* -------------------------------------------------------------------------- */

describe('the platform metrics', () => {
  test('count what the platform holds', () => {
    const metrics = computePlatformMetrics({
      agencies: [
        { isVerified: true, isActive: true, createdAt: NOW },
        { isVerified: true, isActive: false, createdAt: NOW },
        { isVerified: false, isActive: false, createdAt: NOW },
      ],
      users: [
        { isSuspended: false, createdAt: NOW },
        { isSuspended: true, createdAt: NOW },
      ],
      properties: [
        { status: 'published', createdAt: NOW },
        { status: 'published', createdAt: NOW },
        { status: 'pending-review', createdAt: NOW },
        { status: 'draft', createdAt: NOW },
      ],
      payments: [],
      viewingBookings: [],
      transactions: [],
      commissionCalculations: [],
      commissionSettlements: [],
      refunds: [],
      currency: 'UGX',
      now: NOW,
    });

    assert.equal(metrics.totalAgencies, 3);
    // Only an agency that is both verified and active counts as active.
    assert.equal(metrics.activeAgencies, 1);
    assert.equal(metrics.totalUsers, 2);
    assert.equal(metrics.activeUsers, 1);
    assert.equal(metrics.totalProperties, 4);
    assert.equal(metrics.publishedListings, 2);
    assert.equal(metrics.pendingReviewListings, 1);
  });

  test('count the money from the ledger and nothing else', () => {
    const metrics = computePlatformMetrics({
      agencies: [],
      users: [],
      properties: [],
      payments: [
        {
          purpose: 'agency-subscription',
          status: 'succeeded',
          mode: 'live',
          amount: 500_000,
          refundedAmount: 0,
          currency: 'UGX',
          reconciled: true,
          createdAt: NOW,
        },
        {
          purpose: 'viewing-pass',
          status: 'succeeded',
          mode: 'live',
          amount: 150_000,
          refundedAmount: 50_000,
          currency: 'UGX',
          reconciled: true,
          createdAt: NOW,
        },
        // Pass-through money. The platform moves it; it does not keep it.
        {
          purpose: 'rent',
          status: 'succeeded',
          mode: 'live',
          amount: 2_000_000,
          refundedAmount: 0,
          currency: 'UGX',
          reconciled: true,
          createdAt: NOW,
        },
        // Not settled, so not revenue.
        {
          purpose: 'agency-subscription',
          status: 'pending',
          mode: 'live',
          amount: 900_000,
          refundedAmount: 0,
          currency: 'UGX',
          reconciled: false,
          createdAt: NOW,
        },
        // Sandbox money is not revenue.
        {
          purpose: 'viewing-pass',
          status: 'succeeded',
          mode: 'sandbox',
          amount: 150_000,
          refundedAmount: 0,
          currency: 'UGX',
          reconciled: true,
          createdAt: NOW,
        },
      ],
      viewingBookings: [],
      transactions: [],
      commissionCalculations: [],
      commissionSettlements: [],
      refunds: [],
      currency: 'UGX',
      now: NOW,
    });

    assert.equal(metrics.subscriptionRevenue, 500_000);
    // A pass that was charged and partly refunded brings in what is left.
    assert.equal(metrics.viewingPassRevenue, 100_000);
    assert.equal(metrics.platformRevenue, 600_000);
    // The two viewing-pass payments, but not the sandbox one.
    assert.equal(metrics.viewingPassSales, 1);
  });

  test('count the platform commission and nobody else&apos;s', () => {
    const metrics = computePlatformMetrics({
      agencies: [],
      users: [],
      properties: [],
      payments: [],
      viewingBookings: [],
      transactions: [],
      commissionCalculations: [
        {
          status: 'recorded',
          lines: [
            { beneficiaryType: 'platform', amount: 60_000 },
            { beneficiaryType: 'agency', amount: 400_000 },
            { beneficiaryType: 'agent', amount: 140_000 },
          ],
          createdAt: NOW,
        },
        // A reversed calculation contributes nothing.
        {
          status: 'reversed',
          lines: [{ beneficiaryType: 'platform', amount: 999_000 }],
          createdAt: NOW,
        },
      ],
      commissionSettlements: [
        {
          beneficiaryType: 'agent',
          status: 'paid',
          totalAmount: 140_000,
          createdAt: NOW,
        },
        {
          beneficiaryType: 'agent',
          status: 'draft',
          totalAmount: 90_000,
          createdAt: NOW,
        },
      ],
      refunds: [],
      currency: 'UGX',
      now: NOW,
    });

    assert.equal(metrics.commissionRevenue, 60_000);
    assert.equal(metrics.platformRevenue, 60_000);
    assert.equal(metrics.commissionSettlements, 140_000);
    // The agents' and the agency's shares are not the platform's revenue.
    assert.equal(metrics.commissionOutstanding, 540_000);
  });

  test('count only the deals and viewings that finished', () => {
    const metrics = computePlatformMetrics({
      agencies: [],
      users: [],
      properties: [],
      payments: [],
      viewingBookings: [
        { status: 'completed', createdAt: NOW, completedAt: NOW },
        { status: 'completed', createdAt: NOW },
        { status: 'cancelled', createdAt: NOW },
        { status: 'no-show', createdAt: NOW },
        { status: 'confirmed', createdAt: NOW },
      ],
      transactions: [
        {
          kind: 'rental',
          stage: 'completed',
          dealValue: 12_000_000,
          currency: 'UGX',
          createdAt: NOW,
          completedAt: NOW,
        },
        {
          kind: 'rental',
          stage: 'cancelled',
          dealValue: 9_000_000,
          currency: 'UGX',
          createdAt: NOW,
        },
        {
          kind: 'purchase',
          stage: 'completed',
          dealValue: 400_000_000,
          currency: 'UGX',
          createdAt: NOW,
          completedAt: NOW,
        },
        {
          kind: 'purchase',
          stage: 'negotiating',
          dealValue: 50_000_000,
          currency: 'UGX',
          createdAt: NOW,
        },
      ],
      commissionCalculations: [],
      commissionSettlements: [],
      refunds: [],
      currency: 'UGX',
      now: NOW,
    });

    assert.equal(metrics.completedViewings, 1);
    assert.equal(metrics.bookedViewings, 3);
    assert.equal(metrics.rentalTransactions, 1);
    assert.equal(metrics.salesTransactions, 1);
    assert.equal(metrics.rentalTransactionValue, 12_000_000);
    assert.equal(metrics.salesTransactionValue, 400_000_000);
  });

  test('say which payments count as revenue', () => {
    const base = {
      purpose: 'viewing-pass',
      amount: 100,
      refundedAmount: 0,
      currency: 'UGX',
      reconciled: true,
      createdAt: NOW,
    };

    assert.equal(countsAsRevenue({ ...base, status: 'succeeded', mode: 'live' }), true);
    assert.equal(countsAsRevenue({ ...base, status: 'pending', mode: 'live' }), false);
    assert.equal(countsAsRevenue({ ...base, status: 'failed', mode: 'live' }), false);
    assert.equal(countsAsRevenue({ ...base, status: 'succeeded', mode: 'sandbox' }), false);
  });

  test('never let a refund make a payment worth less than nothing', () => {
    const payment = {
      purpose: 'viewing-pass',
      status: 'succeeded',
      mode: 'live',
      amount: 100,
      refundedAmount: 150,
      currency: 'UGX',
      reconciled: true,
      createdAt: NOW,
    };

    assert.equal(netRevenueOf(payment), 0);
  });

  test('tell a completed deal from an abandoned one', () => {
    assert.equal(
      isCompletedDeal({
        kind: 'rental',
        stage: 'completed',
        dealValue: 1,
        currency: 'UGX',
        createdAt: NOW,
      }),
      true,
    );
    assert.equal(
      isCompletedDeal({
        kind: 'rental',
        stage: 'cancelled',
        dealValue: 1,
        currency: 'UGX',
        createdAt: NOW,
      }),
      false,
    );
  });

  test('tell a completed viewing from a booking that was marked complete by mistake', () => {
    assert.equal(
      isCompletedViewing({ status: 'completed', createdAt: NOW, completedAt: NOW }),
      true,
    );
    // Completed, but with no time recorded: something is wrong with the row.
    assert.equal(isCompletedViewing({ status: 'completed', createdAt: NOW }), false);
  });

  test('take the platform&apos;s share of a calculation and no more', () => {
    assert.equal(
      platformShareOf({
        status: 'recorded',
        lines: [
          { beneficiaryType: 'platform', amount: 10 },
          { beneficiaryType: 'agency', amount: 90 },
        ],
        createdAt: NOW,
      }),
      10,
    );
  });

  test('compare a figure with the period before', () => {
    const up = computeTrend(120, 100);
    assert.equal(up.direction, 'up');
    assert.equal(up.change, 0.2);

    const down = computeTrend(80, 100);
    assert.equal(down.direction, 'down');
    assert.equal(down.change, -0.2);

    const flat = computeTrend(100, 100);
    assert.equal(flat.direction, 'flat');
    assert.equal(flat.change, 0);
  });

  test('say when a rise is bad news', () => {
    // More refunds is a rise, but not a good one.
    const refunds = computeTrend(120, 100, false);
    assert.equal(refunds.direction, 'down');
  });

  test('draw a flat stretch for a day with no activity', () => {
    const series = dailySeries([{ createdAt: NOW - DAY, value: 5 }], NOW - 2 * DAY, NOW);

    assert.equal(series.length, 3);
    assert.equal(series[0]?.value, 0);
    assert.equal(series[1]?.value, 5);
    assert.equal(series[2]?.value, 0);
  });
});

/* -------------------------------------------------------------------------- */
/* The security posture                                                        */
/* -------------------------------------------------------------------------- */

/** A world with nothing wrong in it. */
function healthyWorld(overrides: Partial<SecurityAuditInput> = {}): SecurityAuditInput {
  const base: SecurityAuditInput = {
    users: [
      {
        id: 'u1',
        email: 'staff@example.com',
        passwordHash: 'hash',
        role: 'platform-super-admin',
        isSuspended: false,
        isVerified: true,
        kycStatus: 'verified',
        createdAt: NOW - DAY,
        lastLoginAt: NOW - DAY,
      },
    ],
    sessions: [{ userId: 'u1', createdAt: NOW - DAY, expiresAt: NOW + DAY, ipAddress: '10.0.0.1' }],
    loginAttempts: [
      {
        email: 'staff@example.com',
        ipAddress: '10.0.0.1',
        succeeded: true,
        attemptedAt: NOW - DAY,
      },
    ],
    memberships: [
      { userId: 'u1', agencyId: 'a1', agencyRole: 'agency-owner', isActive: true, scope: 'all' },
    ],
    payments: [
      {
        reference: 'P1',
        idempotencyKey: 'K1',
        status: 'succeeded',
        mode: 'live',
        amount: 100,
        refundedAmount: 0,
        purpose: 'viewing-pass',
        reconciled: true,
        createdAt: NOW - DAY,
      },
    ],
    creditLedger: [],
    documentAccess: [],
    auditLogs: [
      {
        action: 'config.update',
        actorUserId: 'u1',
        entityType: 'platformConfig',
        createdAt: NOW - DAY,
      },
    ],
    rateLimitBuckets: [{ key: 'staff@example.com', count: 1, windowStartedAt: NOW - DAY }],
    properties: [],
    documents: [],
    platformStaffIds: ['u1'],
    rateLimitsCoverApi: true,
    requiredAuditActions: ['config.update'],
    now: NOW,
  };

  return { ...base, ...overrides };
}

describe('the security posture', () => {
  test('a healthy platform is reported as sound', () => {
    const posture = assessSecurityPosture(healthyWorld());

    assert.equal(posture.status, 'pass');
    assert.equal(posture.readyForRelease, true);
    assert.equal(posture.blockers.length, 0);
    assert.equal(posture.controls.length, 11);
  });

  test('an account with no password is a failure', () => {
    const world = healthyWorld();
    world.users = [{ ...world.users[0]!, passwordHash: undefined }];

    const posture = assessSecurityPosture(world);

    assert.equal(posture.status, 'fail');
    assert.equal(posture.readyForRelease, false);
    assert.ok(posture.findings.some((finding) => finding.id === 'auth.passwordless-accounts'));
  });

  test('a burst of failed sign-ins is reported', () => {
    const world = healthyWorld();
    world.loginAttempts = Array.from({ length: 12 }, (_, index) => ({
      email: 'victim@example.com',
      ipAddress: '203.0.113.9',
      succeeded: false,
      attemptedAt: NOW - index * 1000,
    }));

    const posture = assessSecurityPosture(world);

    const finding = posture.findings.find((entry) => entry.id === 'auth.failed-login-burst');
    assert.ok(finding);
    assert.equal(finding.status, 'warn');
  });

  test('a membership with no account behind it is reported', () => {
    const world = healthyWorld();
    world.memberships = [
      ...world.memberships,
      { userId: 'ghost', agencyId: 'a1', agencyRole: 'agent', isActive: true, scope: 'all' },
    ];

    const posture = assessSecurityPosture(world);

    assert.ok(posture.findings.some((finding) => finding.id === 'tenant.orphaned-memberships'));
  });

  test('a refund larger than the payment is a failure', () => {
    const world = healthyWorld();
    world.payments = [{ ...world.payments[0]!, refundedAmount: 500 }];

    const posture = assessSecurityPosture(world);

    const finding = posture.findings.find((entry) => entry.id === 'payment.over-refunded');
    assert.ok(finding);
    assert.equal(finding.status, 'fail');
    assert.equal(finding.severity, 'critical');
  });

  test('the same payment settled twice is a failure', () => {
    const world = healthyWorld();
    world.payments = [world.payments[0]!, { ...world.payments[0]! }];

    const posture = assessSecurityPosture(world);

    const finding = posture.findings.find((entry) => entry.id === 'payment.duplicate-idempotency');
    assert.ok(finding);
    assert.equal(finding.severity, 'critical');
  });

  test('a viewing credit that was consumed without being reserved is a failure', () => {
    const world = healthyWorld();
    world.creditLedger = [
      {
        entitlementId: 'e1',
        availableDelta: 1,
        reservedDelta: 0,
        consumedDelta: 0,
        availableAfter: 1,
        reservedAfter: 0,
        consumedAfter: 0,
        reason: 'issue',
        createdAt: NOW - DAY,
      },
      {
        entitlementId: 'e1',
        availableDelta: 0,
        reservedDelta: 0,
        consumedDelta: 1,
        availableAfter: 1,
        reservedAfter: 0,
        consumedAfter: 1,
        reason: 'consume',
        createdAt: NOW,
      },
    ];

    const posture = assessSecurityPosture(world);

    const finding = posture.findings.find((entry) => entry.id === 'credit.consume-without-reserve');
    assert.ok(finding);
    assert.equal(finding.status, 'fail');
  });

  test('a ledger row that does not follow from the one before it is caught', () => {
    const world = healthyWorld();
    world.creditLedger = [
      {
        entitlementId: 'e1',
        availableDelta: 5,
        reservedDelta: 0,
        consumedDelta: 0,
        availableAfter: 5,
        reservedAfter: 0,
        consumedAfter: 0,
        reason: 'issue',
        createdAt: NOW - DAY,
      },
      // This row claims a balance of 99 that nothing produced.
      {
        entitlementId: 'e1',
        availableDelta: 0,
        reservedDelta: 0,
        consumedDelta: 0,
        availableAfter: 99,
        reservedAfter: 0,
        consumedAfter: 0,
        reason: 'adjustment',
        createdAt: NOW,
      },
    ];

    const posture = assessSecurityPosture(world);

    const finding = posture.findings.find((entry) => entry.id === 'credit.balance-discontinuity');
    assert.ok(finding);
    assert.equal(finding.severity, 'critical');
  });

  test('a document read with no actor is a failure', () => {
    const world = healthyWorld();
    world.documentAccess = [{ documentType: 'propertyDocument', createdAt: NOW }];

    const posture = assessSecurityPosture(world);

    const finding = posture.findings.find((entry) => entry.id === 'document.anonymous-access');
    assert.ok(finding);
    assert.equal(finding.status, 'fail');
  });

  test('a document read by somebody with no membership is a failure', () => {
    const world = healthyWorld();
    world.documentAccess = [
      { actorUserId: 'stranger', documentType: 'propertyDocument', createdAt: NOW },
    ];

    const posture = assessSecurityPosture(world);

    const finding = posture.findings.find((entry) => entry.id === 'document.no-membership-access');
    assert.ok(finding);
    assert.equal(finding.severity, 'critical');
  });

  test('a consequential action that is not recorded is a failure', () => {
    const world = healthyWorld();
    world.requiredAuditActions = ['config.update', 'payment.refund.completed'];
    world.auditLogs = [
      { action: 'config.update', actorUserId: 'u1', entityType: 'platformConfig', createdAt: NOW },
    ];

    const posture = assessSecurityPosture(world);

    const finding = posture.findings.find((entry) => entry.id === 'audit.missing-actions');
    assert.ok(finding);
    assert.equal(finding.status, 'fail');
    assert.deepEqual(finding.evidence?.missing, ['payment.refund.completed']);
  });

  test('an API with no limit is reported rather than assumed', () => {
    const world = healthyWorld();
    world.rateLimitsCoverApi = false;

    const posture = assessSecurityPosture(world);

    const finding = posture.findings.find((entry) => entry.id === 'rate.api-not-limited');
    assert.ok(finding);
    assert.equal(finding.status, 'warn');
  });

  test('the worst area decides the overall status', () => {
    const world = healthyWorld();
    world.users = [{ ...world.users[0]!, passwordHash: undefined }];

    const posture = assessSecurityPosture(world);

    assert.equal(posture.status, 'fail');
    assert.ok(posture.findings.some((finding) => finding.severity === 'critical'));
    // The critical finding comes first.
    assert.equal(posture.findings[0]?.severity, 'critical');
  });
});

/* -------------------------------------------------------------------------- */
/* The fraud rules                                                             */
/* -------------------------------------------------------------------------- */

describe('the fraud rules', () => {
  test('a burst of failed sign-ins from one source is raised', () => {
    const signals = detectFailedLoginBurst({
      loginAttempts: Array.from({ length: 11 }, () => ({
        email: 'victim@example.com',
        ipAddress: '203.0.113.9',
        succeeded: false,
        attemptedAt: NOW,
      })),
      payments: [],
      refunds: [],
      users: [],
      viewingBookings: [],
      commissionSettlements: [],
      commissionPayments: [],
      now: NOW,
    });

    assert.equal(signals.length, 1);
    assert.equal(signals[0]?.kind, 'failed-login-burst');
    assert.equal(signals[0]?.occurrences, 11);
  });

  test('a handful of failed sign-ins is not a signal', () => {
    const signals = detectFailedLoginBurst({
      loginAttempts: Array.from({ length: 3 }, () => ({
        email: 'victim@example.com',
        ipAddress: '203.0.113.9',
        succeeded: false,
        attemptedAt: NOW,
      })),
      payments: [],
      refunds: [],
      users: [],
      viewingBookings: [],
      commissionSettlements: [],
      commissionPayments: [],
      now: NOW,
    });

    assert.equal(signals.length, 0);
  });

  test('the same payment reference settled twice is raised', () => {
    const signals = detectDuplicatePayments({
      loginAttempts: [],
      payments: [
        {
          reference: 'P1',
          idempotencyKey: 'K1',
          status: 'succeeded',
          amount: 100,
          refundedAmount: 0,
          purpose: 'viewing-pass',
          createdAt: NOW,
        },
        {
          reference: 'P1',
          idempotencyKey: 'K1',
          status: 'succeeded',
          amount: 100,
          refundedAmount: 0,
          purpose: 'viewing-pass',
          createdAt: NOW + 1000,
        },
      ],
      refunds: [],
      users: [],
      viewingBookings: [],
      commissionSettlements: [],
      commissionPayments: [],
      now: NOW,
    });

    assert.equal(signals.length, 1);
    assert.equal(signals[0]?.severity, 'critical');
    assert.equal(signals[0]?.occurrences, 2);
  });

  test('a refund spree from one account is raised', () => {
    const signals = detectRefundConcentration({
      loginAttempts: [],
      payments: [],
      refunds: Array.from({ length: 4 }, (_, index) => ({
        userId: 'u1',
        amount: 100,
        status: 'pending',
        createdAt: NOW + index,
      })),
      users: [],
      viewingBookings: [],
      commissionSettlements: [],
      commissionPayments: [],
      now: NOW,
    });

    assert.equal(signals.length, 1);
    assert.equal(signals[0]?.subjectUserId, 'u1');
  });

  test('two accounts sharing one address are raised', () => {
    const signals = detectAccountMultiplicity({
      loginAttempts: [],
      payments: [],
      refunds: [],
      users: [
        { id: 'u1', email: 'same@example.com', createdAt: NOW },
        { id: 'u2', email: 'same@example.com', createdAt: NOW + 1 },
      ],
      viewingBookings: [],
      commissionSettlements: [],
      commissionPayments: [],
      now: NOW,
    });

    assert.equal(signals.length, 1);
    assert.equal(signals[0]?.kind, 'account-multiplicity');
  });

  test('the scan runs every rule and sorts the worst first', () => {
    const signals = scanForFraud({
      loginAttempts: Array.from({ length: 30 }, () => ({
        email: 'victim@example.com',
        ipAddress: '203.0.113.9',
        succeeded: false,
        attemptedAt: NOW,
      })),
      payments: [
        {
          reference: 'P1',
          idempotencyKey: 'K1',
          status: 'succeeded',
          amount: 100,
          refundedAmount: 0,
          purpose: 'viewing-pass',
          createdAt: NOW,
        },
        {
          reference: 'P1',
          idempotencyKey: 'K1',
          status: 'succeeded',
          amount: 100,
          refundedAmount: 0,
          purpose: 'viewing-pass',
          createdAt: NOW,
        },
      ],
      refunds: [],
      users: [],
      viewingBookings: [],
      commissionSettlements: [],
      commissionPayments: [],
      now: NOW,
    });

    assert.ok(signals.length >= 2);
    assert.equal(signals[0]?.severity, 'critical');
  });
});
