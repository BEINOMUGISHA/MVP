/**
 * The commission engine, from the arithmetic to the settlement.
 *
 * These tests cover the two halves of the engine.
 *
 * The first half is pure: the rules that decide how much a deal is worth and
 * how it is split. They are tested against the engine directly, because a
 * wrong figure here is a wrong ledger everywhere.
 *
 * The second half is the ledger itself: the rules an agency writes, the
 * calculations the engine records, the approvals and the settlements. These
 * drive the real backend functions against the real schema.
 *
 * The rule the whole module turns on is tested hardest of all: **a
 * commission is not settled unless an authorised settlement record says so.**
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';

import {
  buildSettlementStatement,
  calculateGrossAmount,
  canSettleCommission,
  canTransitionCommissionStatus,
  commissionTotals,
  completeArrangement,
  computeCommission,
  resolveCommissionRule,
  splitCommissionPool,
  validateArrangement,
  validateCommissionRule,
  type CommissionBeneficiary,
  type CommissionRule,
} from '@webinfo-net/business-logic';

import { setTestClock } from '../lib/auth.js';
import { bindAgents } from '../lib/commissionLedger.js';
import type { Id } from '../lib/types.js';

import {
  authorizeSettlement,
  beneficiaryStatement,
  calculateCommission as calculateCommissionForDeal,
  commissionDashboard,
  createReferralPartner,
  createRule,
  createSettlement,
  decideApproval,
  getCalculation,
  listCommissions,
  listRules,
  recordSettlementPayment,
  reverseCommission,
  submitForApproval,
  voidSettlement,
} from '../commissions.js';
import { buildSandboxCallback } from '../lib/payments/sandbox.js';
import { handleProviderCallback, initiatePayment } from '../payments.js';

import { insertTestPlan, registerInternalFunctions } from './fixtures.js';
import { createTestContext, createTestStore, invoke } from './harness.js';
import type { ConvexTestStore, TestContext } from './harness.js';

/* -------------------------------------------------------------------------- */
/* The world                                                                    */
/* -------------------------------------------------------------------------- */

/** 15 June 2024, midnight UTC — the moment every test pretends it is. */
const NOW = Date.UTC(2024, 5, 15);
const DAY = 24 * 60 * 60 * 1000;

const SUBJECTS = {
  ownerA: 'auth|commission-owner-a',
  agentA: 'auth|commission-agent-a',
  ownerB: 'auth|commission-owner-b',
  superAdmin: 'auth|commission-super-admin',
} as const;

interface CommissionWorld {
  store: ConvexTestStore;
  ctx: TestContext;
  agencyA: Id<'agencies'>;
  agencyB: Id<'agencies'>;
  ownerA: Id<'users'>;
  agentA: Id<'users'>;
  ownerB: Id<'users'>;
  superAdmin: Id<'users'>;
  propertyA: Id<'properties'>;
  transactionA: Id<'transactions'>;
}

/** Build the world the commission tests run against. */
function createCommissionWorld(): CommissionWorld {
  const store = createTestStore();
  registerInternalFunctions(store);
  const ctx = createTestContext(store);
  const timestamp = NOW - 400 * DAY;

  const agencyA = store.insert('agencies', {
    name: 'Nakasero Property Group',
    slug: 'nakasero-property-group',
    contactEmail: 'hello@nakaseroproperties.test',
    contactPhone: '+256772000001',
    isVerified: true,
    isActive: true,
    commissionRate: 5,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  const agencyB = store.insert('agencies', {
    name: 'Entebbe Estates',
    slug: 'entebbe-estates',
    contactEmail: 'hello@entebbeestates.test',
    contactPhone: '+256772000002',
    isVerified: true,
    isActive: true,
    commissionRate: 5,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  const testPlanId = insertTestPlan(store);
  for (const agencyId of [agencyA, agencyB]) {
    store.insert('subscriptions', {
      agencyId,
      planId: testPlanId,
      planCode: 'test',
      planName: 'Test plan',
      status: 'active',
      billingCycle: 'monthly',
      amount: 0,
      currency: 'UGX',
      limits: {
        maxProperties: null,
        maxActiveListings: null,
        maxTeamMembers: null,
        maxBranches: null,
        maxLandlords: null,
        maxViewingsPerMonth: null,
        maxReportExportsPerMonth: null,
      },
      capabilities: [],
      currentPeriodStart: NOW,
      currentPeriodEnd: NOW + 30 * DAY,
      cancelAtPeriodEnd: false,
      renewalCount: 0,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  }

  function makeUser(input: {
    subject: string;
    email: string;
    phone: string;
    fullName: string;
    role: string;
    agencyId?: Id<'agencies'>;
    agencyRole?: string;
  }): Id<'users'> {
    const userId = store.insert('users', {
      email: input.email,
      phone: input.phone,
      fullName: input.fullName,
      role: input.role as never,
      isVerified: true,
      isSuspended: false,
      kycStatus: 'verified',
      authSubject: input.subject,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    if (input.agencyId) {
      store.insert('agencyMemberships', {
        userId,
        agencyId: input.agencyId,
        agencyRole: (input.agencyRole ?? 'agent') as never,
        scope: 'agency',
        canManageListings: true,
        canManageTeam: false,
        isActive: true,
        joinedAt: timestamp,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    }

    return userId;
  }

  const ownerA = makeUser({
    subject: SUBJECTS.ownerA,
    email: 'owner-a@nakaseroproperties.test',
    phone: '+256772100010',
    fullName: 'Brian Kalyango',
    role: 'agency-owner',
    agencyId: agencyA,
    agencyRole: 'agency-owner',
  });

  const agentA = makeUser({
    subject: SUBJECTS.agentA,
    email: 'agent-a@nakaseroproperties.test',
    phone: '+256772100011',
    fullName: 'Amina Nakato',
    role: 'agent',
    agencyId: agencyA,
    agencyRole: 'agent',
  });

  const ownerB = makeUser({
    subject: SUBJECTS.ownerB,
    email: 'owner-b@entebbeestates.test',
    phone: '+256772100020',
    fullName: 'Sarah Namboo',
    role: 'agency-owner',
    agencyId: agencyB,
    agencyRole: 'agency-owner',
  });

  const superAdmin = makeUser({
    subject: SUBJECTS.superAdmin,
    email: 'super@webinfo-net.test',
    phone: '+256772100030',
    fullName: 'Ada Namutebi',
    role: 'platform-super-admin',
  });

  const propertyA = store.insert('properties', {
    agencyId: agencyA,
    agentId: agentA,
    title: 'Ntinda family home',
    description: 'A well kept family home with a mature garden and secure parking.',
    propertyType: 'house',
    transactionType: 'sale',
    status: 'published',
    price: 500_000_000,
    currency: 'UGX',
    negotiability: 'negotiable',
    bedrooms: 4,
    bathrooms: 3,
    sizeSqm: 220,
    parkingSpaces: 2,
    furnishing: 'semi-furnished',
    district: 'Kampala',
    city: 'Kampala',
    area: 'Ntinda',
    availabilityStatus: 'available-now',
    amenities: ['water', 'electricity'],
    imageUrls: [],
    videoUrls: [],
    viewCount: 0,
    inquiryCount: 0,
    favoriteCount: 0,
    isFeatured: false,
    isVerified: true,
    verificationStatus: 'verified',
    isArchived: false,
    publishedAt: timestamp,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  const transactionA = store.insert('transactions', {
    agencyId: agencyA,
    propertyId: propertyA,
    kind: 'purchase',
    title: 'Deal on Ntinda family home',
    stage: 'completed',
    dealValue: 480_000_000,
    currency: 'UGX',
    leadAgentId: agentA,
    completedAt: NOW,
    createdByUserId: ownerA,
    createdAt: NOW,
    updatedAt: NOW,
  });

  return {
    store,
    ctx,
    agencyA,
    agencyB,
    ownerA,
    agentA,
    ownerB,
    superAdmin,
    propertyA,
    transactionA,
  };
}

/* -------------------------------------------------------------------------- */
/* The engine, on its own                                                        */
/* -------------------------------------------------------------------------- */

describe('the commission engine', () => {
  /** A rule that takes 5% of the deal. */
  const percentageRule: CommissionRule = {
    id: 'rule-1',
    scope: 'agency',
    agencyId: 'agency-1',
    name: 'Standard sale',
    transactionKind: 'purchase',
    basis: 'percentage-of-deal',
    rate: 5,
    payoutDays: 30,
    priority: 0,
    isActive: true,
    effectiveFrom: 0,
  };

  test('a percentage rule takes its rate of the deal', () => {
    const gross = calculateGrossAmount(percentageRule, {
      dealValue: 500_000_000,
      transactionKind: 'purchase',
    });

    assert.equal(gross, 25_000_000);
  });

  test('a rent rule takes its rate of the whole term, not of one month', () => {
    const rule: CommissionRule = {
      ...percentageRule,
      basis: 'percentage-of-rent',
      rate: 50,
    };

    const gross = calculateGrossAmount(rule, {
      dealValue: 60_000_000,
      transactionKind: 'rental',
      periodRent: 1_500_000,
      periodCount: 12,
    });

    // Fifty per cent of one month's rent, for twelve months.
    assert.equal(gross, 9_000_000);
  });

  test('a fixed rule ignores the size of the deal', () => {
    const rule: CommissionRule = {
      ...percentageRule,
      basis: 'fixed',
      rate: 0,
      fixedAmount: 2_500_000,
    };

    assert.equal(
      calculateGrossAmount(rule, { dealValue: 100_000_000, transactionKind: 'purchase' }),
      2_500_000,
    );
    assert.equal(
      calculateGrossAmount(rule, { dealValue: 900_000, transactionKind: 'purchase' }),
      2_500_000,
    );
  });

  test('the minimum and the maximum bound the figure', () => {
    const rule: CommissionRule = {
      ...percentageRule,
      rate: 2,
      minAmount: 1_000_000,
      maxAmount: 5_000_000,
    };

    // Two per cent of a small deal is under the floor.
    assert.equal(
      calculateGrossAmount(rule, { dealValue: 10_000_000, transactionKind: 'purchase' }),
      1_000_000,
    );

    // Two per cent of a large deal is over the ceiling.
    assert.equal(
      calculateGrossAmount(rule, { dealValue: 1_000_000_000, transactionKind: 'purchase' }),
      5_000_000,
    );
  });

  test('a deal worth nothing earns nothing', () => {
    assert.equal(
      calculateGrossAmount(percentageRule, { dealValue: 0, transactionKind: 'purchase' }),
      0,
    );
  });

  test('the split adds up to the gross, and says what is left over', () => {
    const beneficiaries: CommissionBeneficiary[] = [
      { beneficiaryType: 'platform', shareType: 'percentage', share: 20 },
      { beneficiaryType: 'lead-agent', shareType: 'percentage', share: 50, userId: 'agent-1' },
      { beneficiaryType: 'co-agent', shareType: 'percentage', share: 10, userId: 'agent-2' },
    ];

    const { lines, retainedAmount } = splitCommissionPool(10_000_000, beneficiaries);

    const allocated = lines.reduce((total, line) => total + line.amount, 0);

    assert.equal(allocated + retainedAmount, 10_000_000);
    assert.equal(lines[0]?.amount, 2_000_000);
    assert.equal(lines[1]?.amount, 5_000_000);
    assert.equal(lines[2]?.amount, 1_000_000);
    assert.equal(retainedAmount, 2_000_000);
  });

  test('a fixed share is taken off the gross', () => {
    const { lines, retainedAmount } = splitCommissionPool(10_000_000, [
      {
        beneficiaryType: 'referral-partner',
        shareType: 'fixed',
        share: 1_500_000,
        partnerId: 'p-1',
      },
      { beneficiaryType: 'agency', shareType: 'percentage', share: 70 },
    ]);

    assert.equal(lines[0]?.amount, 1_500_000);
    assert.equal(lines[1]?.amount, 7_000_000);
    assert.equal(retainedAmount, 1_500_000);
  });

  test('the split never allocates more than the gross', () => {
    const { lines, retainedAmount } = splitCommissionPool(1_000_000, [
      { beneficiaryType: 'agency', shareType: 'percentage', share: 80 },
      { beneficiaryType: 'lead-agent', shareType: 'percentage', share: 80, userId: 'a-1' },
    ]);

    const allocated = lines.reduce((total, line) => total + line.amount, 0);

    assert.ok(allocated <= 1_000_000);
    assert.equal(allocated + retainedAmount, 1_000_000);
  });

  test('completing the arrangement puts the remainder on the agency', () => {
    const calculation = completeArrangement(
      computeCommission(percentageRule, { dealValue: 500_000_000, transactionKind: 'purchase' }, [
        { beneficiaryType: 'lead-agent', shareType: 'percentage', share: 60, userId: 'a-1' },
      ]),
    );

    const allocated = calculation.lines.reduce((total, line) => total + line.amount, 0);

    assert.equal(allocated, calculation.grossAmount);
    assert.equal(calculation.retainedAmount, 0);
    assert.ok(
      calculation.lines.some(
        (line) => line.beneficiaryType === 'agency' && line.amount === 10_000_000,
      ),
    );
  });

  test('an arrangement whose percentages add up over 100 is refused', () => {
    const problems = validateArrangement([
      { beneficiaryType: 'agency', shareType: 'percentage', share: 70 },
      { beneficiaryType: 'lead-agent', shareType: 'percentage', share: 50, userId: 'a-1' },
    ]);

    assert.ok(problems.some((problem) => problem.message.includes('100%')));
  });

  test('a share for an agent has to name the agent', () => {
    const problems = validateArrangement([
      { beneficiaryType: 'lead-agent', shareType: 'percentage', share: 50 },
    ]);

    assert.ok(problems.some((problem) => problem.message.includes('Name the agent')));
  });

  test('a share for a referral partner has to name the partner', () => {
    const problems = validateArrangement([
      { beneficiaryType: 'referral-partner', shareType: 'percentage', share: 10 },
    ]);

    assert.ok(problems.some((problem) => problem.message.includes('Name the referral partner')));
  });

  test('a rule without a rate is refused', () => {
    const problems = validateCommissionRule({ ...percentageRule, rate: 0 });

    assert.ok(problems.some((problem) => problem.message.includes('rate above zero')));
  });

  test('an agency rule beats a platform rule', () => {
    const platformRule: CommissionRule = {
      ...percentageRule,
      id: 'rule-platform',
      scope: 'platform',
      agencyId: undefined,
      name: 'Platform default',
      priority: 100,
    };

    const resolved = resolveCommissionRule([platformRule, percentageRule], {
      agencyId: 'agency-1',
      transactionKind: 'purchase',
      at: NOW,
    });

    assert.equal(resolved?.id, 'rule-1');
  });

  test('the platform rule applies when the agency has none of its own', () => {
    const platformRule: CommissionRule = {
      ...percentageRule,
      id: 'rule-platform',
      scope: 'platform',
      agencyId: undefined,
      name: 'Platform default',
    };

    const resolved = resolveCommissionRule([platformRule], {
      agencyId: 'agency-1',
      transactionKind: 'purchase',
      at: NOW,
    });

    assert.equal(resolved?.id, 'rule-platform');
  });

  test('a rule that is not in force does not apply', () => {
    const expired: CommissionRule = {
      ...percentageRule,
      effectiveFrom: 0,
      effectiveTo: NOW - DAY,
    };

    const resolved = resolveCommissionRule([expired], {
      agencyId: 'agency-1',
      transactionKind: 'purchase',
      at: NOW,
    });

    assert.equal(resolved, null);
  });

  test('the highest priority wins between rules of the same scope', () => {
    const low: CommissionRule = { ...percentageRule, id: 'low', priority: 1 };
    const high: CommissionRule = { ...percentageRule, id: 'high', priority: 9 };

    const resolved = resolveCommissionRule([low, high], {
      agencyId: 'agency-1',
      transactionKind: 'purchase',
      at: NOW,
    });

    assert.equal(resolved?.id, 'high');
  });

  test('a commission moves forwards through the lifecycle and back out of it', () => {
    assert.ok(canTransitionCommissionStatus('calculated', 'pending-approval'));
    assert.ok(canTransitionCommissionStatus('pending-approval', 'approved'));
    assert.ok(canTransitionCommissionStatus('approved', 'payable'));
    assert.ok(canTransitionCommissionStatus('payable', 'settled'));

    assert.ok(canTransitionCommissionStatus('calculated', 'reversed'));
    assert.ok(canTransitionCommissionStatus('settled', 'reversed'));

    assert.ok(!canTransitionCommissionStatus('calculated', 'settled'));
    assert.ok(!canTransitionCommissionStatus('settled', 'payable'));
    assert.ok(!canTransitionCommissionStatus('reversed', 'calculated'));
  });

  test('a commission is settled only by an authorised settlement that covers it', () => {
    const commission = { id: 'c-1', status: 'payable' as const };

    assert.ok(
      canSettleCommission(commission, {
        id: 's-1',
        isAuthorized: true,
        isPaid: true,
        commissionIds: ['c-1'],
      }),
    );

    // Not authorised.
    assert.ok(
      !canSettleCommission(commission, {
        id: 's-1',
        isAuthorized: false,
        isPaid: false,
        commissionIds: ['c-1'],
      }),
    );

    // Does not cover this commission.
    assert.ok(
      !canSettleCommission(commission, {
        id: 's-1',
        isAuthorized: true,
        isPaid: true,
        commissionIds: ['c-2'],
      }),
    );

    // No settlement at all.
    assert.ok(!canSettleCommission(commission, null));

    // Not payable yet.
    assert.ok(
      !canSettleCommission(
        { id: 'c-1', status: 'approved' },
        { id: 's-1', isAuthorized: true, isPaid: true, commissionIds: ['c-1'] },
      ),
    );
  });

  test('a statement gathers a beneficiary’s commissions into one line', () => {
    const statement = buildSettlementStatement(
      [
        {
          id: 'c-1',
          beneficiaryType: 'lead-agent',
          userId: 'a-1',
          amount: 1_000_000,
          currency: 'UGX',
          status: 'payable',
        },
        {
          id: 'c-2',
          beneficiaryType: 'lead-agent',
          userId: 'a-1',
          amount: 500_000,
          currency: 'UGX',
          status: 'payable',
        },
        {
          id: 'c-3',
          beneficiaryType: 'agency',
          amount: 300_000,
          currency: 'UGX',
          status: 'payable',
        },
      ],
      { userNames: { 'a-1': 'Amina Nakato' }, agency: 'Nakasero Property Group' },
    );

    assert.equal(statement.lines.length, 2);
    assert.equal(statement.totalAmount, 1_800_000);

    const agentLine = statement.lines.find((line) => line.userId === 'a-1');
    assert.equal(agentLine?.count, 2);
    assert.equal(agentLine?.amount, 1_500_000);
    assert.equal(agentLine?.label, 'Amina Nakato');
  });

  test('the totals separate what is owed from what has been paid', () => {
    const totals = commissionTotals([
      {
        id: 'c-1',
        beneficiaryType: 'agency',
        amount: 1_000_000,
        currency: 'UGX',
        status: 'settled',
      },
      {
        id: 'c-2',
        beneficiaryType: 'agency',
        amount: 500_000,
        currency: 'UGX',
        status: 'approved',
      },
      {
        id: 'c-3',
        beneficiaryType: 'agency',
        amount: 200_000,
        currency: 'UGX',
        status: 'reversed',
      },
    ]);

    assert.equal(totals.totalAmount, 1_700_000);
    assert.equal(totals.settledAmount, 1_000_000);
    assert.equal(totals.outstandingAmount, 500_000);
    assert.equal(totals.reversedAmount, 200_000);
  });

  test('an agent share is bound to whoever runs the deal', () => {
    const bound = bindAgents(
      [
        { beneficiaryType: 'lead-agent', shareType: 'percentage', share: 60 },
        { beneficiaryType: 'co-agent', shareType: 'percentage', share: 10 },
        { beneficiaryType: 'agency', shareType: 'percentage', share: 30 },
      ],
      { leadAgentId: 'agent-1', coAgentIds: ['agent-2'] },
    );

    assert.equal(bound[0]?.userId, 'agent-1');
    assert.equal(bound[1]?.userId, 'agent-2');
    assert.equal(bound[2]?.userId, undefined);
  });

  test('an agent share that names somebody is left alone', () => {
    const bound = bindAgents(
      [{ beneficiaryType: 'lead-agent', shareType: 'percentage', share: 60, userId: 'agent-9' }],
      { leadAgentId: 'agent-1' },
    );

    assert.equal(bound[0]?.userId, 'agent-9');
  });

  test('an agent share with nobody to bind it to is dropped', () => {
    const bound = bindAgents(
      [
        { beneficiaryType: 'lead-agent', shareType: 'percentage', share: 60 },
        { beneficiaryType: 'agency', shareType: 'percentage', share: 40 },
      ],
      {},
    );

    assert.equal(bound.length, 1);
    assert.equal(bound[0]?.beneficiaryType, 'agency');
  });
});

/* -------------------------------------------------------------------------- */
/* The ledger                                                                    */
/* -------------------------------------------------------------------------- */

describe('the commission ledger', () => {
  let world: CommissionWorld;

  beforeEach(() => {
    process.env.PAYMENT_SANDBOX_SECRET = 'commission-test-sandbox-secret';
    setTestClock(NOW);
    world = createCommissionWorld();
    world.store.signIn(SUBJECTS.ownerA);
  });

  afterEach(() => {
    delete process.env.PAYMENT_SANDBOX_SECRET;
    setTestClock(null);
  });

  /**
   * Write a rule for the agency: five per cent of a purchase, split between
   * the platform, the lead agent and the agency.
   */
  async function writePurchaseRule(): Promise<Id<'commissionRules'>> {
    return invoke(createRule, world.ctx, {
      agencyId: world.agencyA,
      name: 'Standard sale',
      transactionKind: 'purchase',
      basis: 'percentage-of-deal',
      rate: 5,
      effectiveFrom: NOW - 30 * DAY,
      beneficiaries: [
        { beneficiaryType: 'platform', shareType: 'percentage', share: 20 },
        {
          beneficiaryType: 'lead-agent',
          shareType: 'percentage',
          share: 60,
          userId: world.agentA,
        },
        { beneficiaryType: 'agency', shareType: 'percentage', share: 20 },
      ],
    });
  }

  test('an agency writes a rule, and it is theirs', async () => {
    const ruleId = await writePurchaseRule();

    const rules = await invoke(listRules, world.ctx, { agencyId: world.agencyA });

    assert.equal(rules.agencyRules.length, 1);
    assert.equal(rules.agencyRules[0]?._id, ruleId);
    assert.equal(rules.agencyRules[0]?.scope, 'agency');
  });

  test('a rule with percentages over 100 is refused', async () => {
    await assert.rejects(
      invoke(createRule, world.ctx, {
        agencyId: world.agencyA,
        name: 'Broken',
        transactionKind: 'purchase',
        basis: 'percentage-of-deal',
        rate: 5,
        effectiveFrom: NOW,
        beneficiaries: [
          { beneficiaryType: 'agency', shareType: 'percentage', share: 80 },
          {
            beneficiaryType: 'lead-agent',
            shareType: 'percentage',
            share: 40,
            userId: world.agentA,
          },
        ],
      }),
      /100%/,
    );
  });

  test('another agency cannot write a rule in this one', async () => {
    world.store.signIn(SUBJECTS.ownerB);

    await assert.rejects(
      invoke(createRule, world.ctx, {
        agencyId: world.agencyA,
        name: 'Sneaky',
        transactionKind: 'purchase',
        basis: 'percentage-of-deal',
        rate: 5,
        effectiveFrom: NOW,
      }),
      /not authorised/,
    );
  });

  test('a calculation writes the figures and keeps the rule it used', async () => {
    const ruleId = await writePurchaseRule();

    const result = await invoke(calculateCommissionForDeal, world.ctx, {
      agencyId: world.agencyA,
      transactionId: world.transactionA,
    });

    assert.equal(result.grossAmount, 24_000_000);

    // Five per cent of 480,000,000.
    const calculation = await invoke(getCalculation, world.ctx, {
      calculationId: result.calculationId,
    });

    assert.equal(calculation.calculation.grossAmount, 24_000_000);
    assert.equal(calculation.rule.id, ruleId);
    assert.equal(calculation.rule.rate, 5);

    // The snapshot says what the rule was, so the figure can be explained
    // even if the rule changes tomorrow.
    assert.ok(calculation.calculation.ruleSnapshot.includes('Standard sale'));
    assert.ok(calculation.calculation.inputSnapshot.includes('480000000'));

    // Three beneficiaries: the platform, the lead agent and the agency.
    assert.equal(result.commissionIds.length, 3);

    const ledger = await invoke(listCommissions, world.ctx, { agencyId: world.agencyA });

    assert.equal(ledger.length, 3);
    assert.ok(ledger.every((commission) => commission.status === 'calculated'));

    const platform = ledger.find((commission) => commission.beneficiaryType === 'platform');
    assert.equal(platform?.amount, 4_800_000);

    const agent = ledger.find((commission) => commission.beneficiaryType === 'lead-agent');
    assert.equal(agent?.amount, 14_400_000);
    assert.equal(agent?.agentName, 'Amina Nakato');
  });

  test('a calculation is not an approval', async () => {
    await writePurchaseRule();

    const result = await invoke(calculateCommissionForDeal, world.ctx, {
      agencyId: world.agencyA,
      transactionId: world.transactionA,
    });

    const commissionId = result.commissionIds[0]!;

    await invoke(submitForApproval, world.ctx, {
      agencyId: world.agencyA,
      commissionId,
    });

    const ledger = await invoke(listCommissions, world.ctx, { agencyId: world.agencyA });
    const submitted = ledger.find((commission) => commission.id === commissionId);

    assert.equal(submitted?.status, 'pending-approval');

    await invoke(decideApproval, world.ctx, {
      agencyId: world.agencyA,
      commissionId,
      decision: 'approved',
    });

    const approved = await invoke(listCommissions, world.ctx, { agencyId: world.agencyA });
    assert.equal(approved.find((commission) => commission.id === commissionId)?.status, 'approved');
  });

  test('a commission cannot jump from calculated to approved', async () => {
    await writePurchaseRule();

    const result = await invoke(calculateCommissionForDeal, world.ctx, {
      agencyId: world.agencyA,
      transactionId: world.transactionA,
    });

    await assert.rejects(
      invoke(decideApproval, world.ctx, {
        agencyId: world.agencyA,
        commissionId: result.commissionIds[0]!,
        decision: 'approved',
      }),
      /cannot go from/,
    );
  });

  test('a commission is not settled without an authorised settlement', async () => {
    await writePurchaseRule();

    const result = await invoke(calculateCommissionForDeal, world.ctx, {
      agencyId: world.agencyA,
      transactionId: world.transactionA,
    });

    const commissionId = result.commissionIds[0]!;

    await invoke(submitForApproval, world.ctx, { agencyId: world.agencyA, commissionId });
    await invoke(decideApproval, world.ctx, {
      agencyId: world.agencyA,
      commissionId,
      decision: 'approved',
    });

    // The settlement is still a draft, so no money can go against it.
    const settlementId = await invoke(createSettlement, world.ctx, {
      agencyId: world.agencyA,
      periodStart: NOW - 30 * DAY,
      periodEnd: NOW + DAY,
      beneficiaryType: 'platform',
    });

    await assert.rejects(
      invoke(recordSettlementPayment, world.ctx, {
        agencyId: world.agencyA,
        settlementId,
        amount: 4_800_000,
        method: 'bank-transfer',
        paymentReference: 'SET-UNAUTH-001',
      }),
      /authorised/,
    );

    // Nothing has moved, so the commission is still only payable — it has
    // not been settled.
    const ledger = await invoke(listCommissions, world.ctx, { agencyId: world.agencyA });
    assert.equal(ledger.find((commission) => commission.id === commissionId)?.status, 'payable');
  });

  test('an authorised settlement settles the commissions it covers', async () => {
    await writePurchaseRule();

    const result = await invoke(calculateCommissionForDeal, world.ctx, {
      agencyId: world.agencyA,
      transactionId: world.transactionA,
    });

    const platformId = result.commissionIds.find((id) => {
      const commission = world.store.get(id);
      return commission?.beneficiaryType === 'platform';
    })!;

    await invoke(submitForApproval, world.ctx, {
      agencyId: world.agencyA,
      commissionId: platformId,
    });
    await invoke(decideApproval, world.ctx, {
      agencyId: world.agencyA,
      commissionId: platformId,
      decision: 'approved',
    });

    const settlementId = await invoke(createSettlement, world.ctx, {
      agencyId: world.agencyA,
      periodStart: NOW - 30 * DAY,
      periodEnd: NOW + DAY,
      beneficiaryType: 'platform',
    });

    // Building the statement made the commission payable.
    const payable = await invoke(listCommissions, world.ctx, { agencyId: world.agencyA });
    assert.equal(payable.find((commission) => commission.id === platformId)?.status, 'payable');

    await invoke(authorizeSettlement, world.ctx, {
      agencyId: world.agencyA,
      settlementId,
    });

    const prevMode = process.env.PAYMENT_GATEWAY_MODE;
    process.env.PAYMENT_GATEWAY_MODE = 'sandbox';
    const gatewayPayment = await invoke(initiatePayment, world.ctx, {
      input: {
        purpose: 'authorized-transaction',
        provider: 'mtn-momo',
        method: 'mobile-money',
        agencyId: world.agencyA,
        amount: 4_800_000,
        currency: 'UGX',
        narration: 'Commission settlement',
        idempotencyKey: 'settle-platform-001',
      },
    });
    const callback = await buildSandboxCallback({
      provider: 'mtn-momo',
      reference: gatewayPayment.reference,
      status: 'succeeded',
      amount: 4_800_000,
      currency: 'UGX',
    });
    await invoke(handleProviderCallback, world.ctx, {
      provider: 'mtn-momo',
      rawBody: callback.rawBody,
      headers: callback.headers,
    });
    if (prevMode === undefined) delete process.env.PAYMENT_GATEWAY_MODE;
    else process.env.PAYMENT_GATEWAY_MODE = prevMode;

    const payment = await invoke(recordSettlementPayment, world.ctx, {
      agencyId: world.agencyA,
      settlementId,
      amount: 4_800_000,
      method: 'mobile-money',
      paymentReference: gatewayPayment.reference,
    });

    assert.equal(payment.settled, true);

    const settled = await invoke(listCommissions, world.ctx, { agencyId: world.agencyA });
    assert.equal(settled.find((commission) => commission.id === platformId)?.status, 'settled');

    // The other beneficiaries were not in that settlement, so that statement
    // never touched them — they are still waiting to be approved.
    assert.equal(settled.find((commission) => commission.id !== platformId)?.status, 'calculated');
  });

  test('a void settlement puts the commissions back', async () => {
    await writePurchaseRule();

    const result = await invoke(calculateCommissionForDeal, world.ctx, {
      agencyId: world.agencyA,
      transactionId: world.transactionA,
    });

    const commissionId = result.commissionIds[0]!;

    await invoke(submitForApproval, world.ctx, { agencyId: world.agencyA, commissionId });
    await invoke(decideApproval, world.ctx, {
      agencyId: world.agencyA,
      commissionId,
      decision: 'approved',
    });

    const settlementId = await invoke(createSettlement, world.ctx, {
      agencyId: world.agencyA,
      periodStart: NOW - 30 * DAY,
      periodEnd: NOW + DAY,
      beneficiaryType: 'platform',
    });

    await invoke(voidSettlement, world.ctx, {
      agencyId: world.agencyA,
      settlementId,
      reason: 'Wrong period',
    });

    const ledger = await invoke(listCommissions, world.ctx, { agencyId: world.agencyA });
    assert.equal(ledger.find((commission) => commission.id === commissionId)?.status, 'approved');
  });

  test('two statements never cover the same commission', async () => {
    await writePurchaseRule();

    const result = await invoke(calculateCommissionForDeal, world.ctx, {
      agencyId: world.agencyA,
      transactionId: world.transactionA,
    });

    const platformId = result.commissionIds.find((id) => {
      const commission = world.store.get(id);
      return commission?.beneficiaryType === 'platform';
    })!;

    await invoke(submitForApproval, world.ctx, {
      agencyId: world.agencyA,
      commissionId: platformId,
    });
    await invoke(decideApproval, world.ctx, {
      agencyId: world.agencyA,
      commissionId: platformId,
      decision: 'approved',
    });

    await invoke(createSettlement, world.ctx, {
      agencyId: world.agencyA,
      periodStart: NOW - 30 * DAY,
      periodEnd: NOW + DAY,
      beneficiaryType: 'platform',
    });

    // The commission is already on a statement, so a second one has nothing
    // left to cover.
    await assert.rejects(
      invoke(createSettlement, world.ctx, {
        agencyId: world.agencyA,
        periodStart: NOW - 30 * DAY,
        periodEnd: NOW + DAY,
        beneficiaryType: 'platform',
      }),
      /no approved commissions/,
    );
  });

  test('a commission can be reversed, and stays on the record', async () => {
    await writePurchaseRule();

    const result = await invoke(calculateCommissionForDeal, world.ctx, {
      agencyId: world.agencyA,
      transactionId: world.transactionA,
    });

    const commissionId = result.commissionIds[0]!;

    await invoke(reverseCommission, world.ctx, {
      agencyId: world.agencyA,
      commissionId,
      reason: 'The deal fell through',
    });

    const ledger = await invoke(listCommissions, world.ctx, { agencyId: world.agencyA });
    const reversed = ledger.find((commission) => commission.id === commissionId);

    assert.equal(reversed?.status, 'reversed');
    assert.equal(reversed?.reversalReason, 'The deal fell through');
  });

  test('the dashboard adds the ledger up', async () => {
    await writePurchaseRule();

    await invoke(calculateCommissionForDeal, world.ctx, {
      agencyId: world.agencyA,
      transactionId: world.transactionA,
    });

    const dashboard = await invoke(commissionDashboard, world.ctx, {
      agencyId: world.agencyA,
    });

    assert.equal(dashboard.totals.count, 3);
    assert.equal(dashboard.totals.totalAmount, 24_000_000);
    assert.equal(dashboard.totals.byStatus.calculated, 24_000_000);
    assert.equal(dashboard.totals.byBeneficiaryType.platform, 4_800_000);
    assert.equal(dashboard.totals.byBeneficiaryType['lead-agent'], 14_400_000);
  });

  test('a beneficiary sees their own statement', async () => {
    await writePurchaseRule();

    await invoke(calculateCommissionForDeal, world.ctx, {
      agencyId: world.agencyA,
      transactionId: world.transactionA,
    });

    const statement = await invoke(beneficiaryStatement, world.ctx, {
      agencyId: world.agencyA,
      beneficiaryType: 'lead-agent',
      agentId: world.agentA,
    });

    assert.equal(statement.totals.totalAmount, 14_400_000);
    assert.equal(statement.statement.lines.length, 1);
    assert.equal(statement.statement.lines[0]?.label, 'Amina Nakato');
  });

  test('a referral partner can be named on a rule', async () => {
    const partnerId = await invoke(createReferralPartner, world.ctx, {
      agencyId: world.agencyA,
      name: 'Nakasero Property Network',
      contactName: 'Joel Mugisha',
      defaultShare: 10,
    });

    const ruleId = await invoke(createRule, world.ctx, {
      agencyId: world.agencyA,
      name: 'Sale with a referral',
      transactionKind: 'purchase',
      basis: 'percentage-of-deal',
      rate: 5,
      effectiveFrom: NOW - DAY,
      beneficiaries: [
        {
          beneficiaryType: 'referral-partner',
          shareType: 'percentage',
          share: 10,
          partnerId,
        },
        { beneficiaryType: 'agency', shareType: 'percentage', share: 90 },
      ],
    });

    assert.ok(ruleId);

    const result = await invoke(calculateCommissionForDeal, world.ctx, {
      agencyId: world.agencyA,
      transactionId: world.transactionA,
    });

    const ledger = await invoke(listCommissions, world.ctx, { agencyId: world.agencyA });
    const referral = ledger.find((commission) => commission.beneficiaryType === 'referral-partner');

    assert.equal(referral?.amount, 2_400_000);
    assert.equal(referral?.partnerName, 'Nakasero Property Network');
    assert.equal(result.commissionIds.length, 2);
  });

  test('another agency cannot read the ledger', async () => {
    world.store.signIn(SUBJECTS.ownerB);

    await assert.rejects(
      invoke(listCommissions, world.ctx, { agencyId: world.agencyA }),
      /not authorised/,
    );
  });

  test('an ordinary agent cannot change the rules', async () => {
    world.store.signIn(SUBJECTS.agentA);

    await assert.rejects(
      invoke(createRule, world.ctx, {
        agencyId: world.agencyA,
        name: 'Not allowed',
        transactionKind: 'purchase',
        basis: 'percentage-of-deal',
        rate: 5,
        effectiveFrom: NOW,
      }),
      /do not have permission/,
    );
  });
});
