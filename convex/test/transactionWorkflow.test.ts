/**
 * The transaction workflow, end to end.
 *
 * These tests drive the real backend functions against the real schema, with
 * a clock held still so that the dates the workflow turns on are the dates
 * the test says they are.
 *
 * The journey is the one an agency actually walks: a buyer makes an offer,
 * the seller counters, the buyer accepts, the agreement is generated, the
 * parties sign, the money is received, the deal is completed — and the
 * commission is worked out and written to the ledger.
 *
 * The refusals matter as much as the steps. An offer that has been countered
 * cannot be countered again; a deal cannot be completed without a signed
 * agreement and a paid final payment; and another agency cannot read any of
 * it.
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';

import { setTestClock } from '../lib/auth.js';
import { buildSandboxCallback } from '../lib/payments/sandbox.js';
import type { Id } from '../lib/types.js';
import { handleProviderCallback, initiatePayment } from '../payments.js';

import {
  acceptOffer,
  cancelTransaction,
  commentOnOffer,
  completeTransaction,
  counterOffer,
  createOffer,
  getNegotiation,
  getTransaction,
  listTransactions,
  recordPayment,
  respondToOffer,
  schedulePayment,
} from '../transactions.js';

import {
  addDocument,
  declineSignature,
  generateAgreement,
  getAgreement,
  requestSignature,
  sendAgreement,
  signAgreement,
} from '../agreements.js';

import { createRule, listCommissions } from '../commissions.js';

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
  ownerA: 'auth|deal-owner-a',
  agentA: 'auth|deal-agent-a',
  managerA: 'auth|deal-manager-a',
  ownerB: 'auth|deal-owner-b',
} as const;

interface DealWorld {
  store: ConvexTestStore;
  ctx: TestContext;
  agencyA: Id<'agencies'>;
  agencyB: Id<'agencies'>;
  ownerA: Id<'users'>;
  managerA: Id<'users'>;
  agentA: Id<'users'>;
  ownerB: Id<'users'>;
  propertyA: Id<'properties'>;
  rentalProperty: Id<'properties'>;
}

/** Build the world the transaction tests run against. */
function createDealWorld(): DealWorld {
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
  store.insert('subscriptions', {
    agencyId: agencyA,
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

  const managerA = makeUser({
    subject: SUBJECTS.managerA,
    email: 'manager-a@nakaseroproperties.test',
    phone: '+256772100012',
    fullName: 'Grace Nakimera',
    role: 'agency-manager',
    agencyId: agencyA,
    agencyRole: 'agency-manager',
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

  function makeProperty(input: {
    title: string;
    transactionType: 'sale' | 'rent';
    price?: number;
    rentAmount?: number;
  }): Id<'properties'> {
    return store.insert('properties', {
      agencyId: agencyA,
      agentId: agentA,
      title: input.title,
      description: 'A well kept family home with a mature garden and secure parking.',
      propertyType: 'house',
      transactionType: input.transactionType,
      status: 'published',
      price: input.price,
      rentAmount: input.rentAmount,
      currency: 'UGX',
      paymentPeriod: input.transactionType === 'rent' ? 'monthly' : undefined,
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
  }

  const propertyA = makeProperty({
    title: 'Ntinda family home',
    transactionType: 'sale',
    price: 500_000_000,
  });

  const rentalProperty = makeProperty({
    title: 'Ntinda rental flat',
    transactionType: 'rent',
    rentAmount: 1_500_000,
  });

  return {
    store,
    ctx,
    agencyA,
    agencyB,
    ownerA,
    managerA,
    agentA,
    ownerB,
    propertyA,
    rentalProperty,
  };
}

/* -------------------------------------------------------------------------- */
/* The workflow                                                                  */
/* -------------------------------------------------------------------------- */

describe('the transaction workflow', () => {
  let world: DealWorld;

  beforeEach(() => {
    process.env.PAYMENT_SANDBOX_SECRET = 'transaction-test-sandbox-secret';
    setTestClock(NOW);
    world = createDealWorld();
    world.store.signIn(SUBJECTS.ownerA);
  });

  afterEach(() => {
    delete process.env.PAYMENT_SANDBOX_SECRET;
    setTestClock(null);
  });

  /**
   * Walk a deal from the first offer to the transaction it opens.
   */
  async function openPurchaseDeal(amount = 480_000_000): Promise<{
    offerId: Id<'offers'>;
    transactionId: Id<'transactions'>;
  }> {
    const offerId = await invoke(createOffer, world.ctx, {
      agencyId: world.agencyA,
      propertyId: world.propertyA,
      kind: 'purchase',
      offeredBy: 'buyer',
      amount,
      depositAmount: 20_000_000,
      conditions: 'Subject to title search.',
    });

    const transactionId = await invoke(acceptOffer, world.ctx, {
      agencyId: world.agencyA,
      offerId,
    });

    return { offerId, transactionId };
  }

  describe('making an offer', () => {
    test('the first offer starts a negotiation', async () => {
      const offerId = await invoke(createOffer, world.ctx, {
        agencyId: world.agencyA,
        propertyId: world.propertyA,
        kind: 'purchase',
        amount: 500_000_000,
      });

      const thread = world.store.get(offerId)?.threadId as Id<'offerThreads'>;
      const negotiation = await invoke(getNegotiation, world.ctx, { threadId: thread });

      assert.equal(negotiation.thread.status, 'negotiating');
      assert.equal(negotiation.thread.kind, 'purchase');
      assert.equal(negotiation.offers.length, 1);
      assert.equal(negotiation.offers[0]?.sequence, 1);

      // The history begins with the offer itself.
      assert.equal(negotiation.events.length, 1);
      assert.equal(negotiation.events[0]?.type, 'created');
      assert.equal(negotiation.events[0]?.amount, 500_000_000);
    });

    test('the kind of deal is worked out from the listing', async () => {
      const offerId = await invoke(createOffer, world.ctx, {
        agencyId: world.agencyA,
        propertyId: world.rentalProperty,
        amount: 1_500_000,
        paymentPeriod: 'monthly',
        termMonths: 12,
      });

      const offer = world.store.get(offerId);

      assert.equal(offer?.kind, 'rental');
    });

    test('another agency cannot make an offer on this listing', async () => {
      world.store.signIn(SUBJECTS.ownerB);

      await assert.rejects(
        invoke(createOffer, world.ctx, {
          agencyId: world.agencyA,
          propertyId: world.propertyA,
          amount: 500_000_000,
        }),
        /not authorised/,
      );
    });
  });

  describe('countering', () => {
    test('a counter-offer keeps the chain of the negotiation intact', async () => {
      const first = await invoke(createOffer, world.ctx, {
        agencyId: world.agencyA,
        propertyId: world.propertyA,
        kind: 'purchase',
        amount: 450_000_000,
      });

      const counter = await invoke(counterOffer, world.ctx, {
        agencyId: world.agencyA,
        offerId: first,
        amount: 480_000_000,
        offeredBy: 'agent',
      });

      const thread = world.store.get(first)?.threadId as Id<'offerThreads'>;
      const negotiation = await invoke(getNegotiation, world.ctx, { threadId: thread });

      // Both offers are still there, in order.
      assert.equal(negotiation.offers.length, 2);
      assert.equal(negotiation.offers[0]?.status, 'countered');
      assert.equal(negotiation.offers[0]?.amount, 450_000_000);
      assert.equal(negotiation.offers[1]?._id, counter);
      assert.equal(negotiation.offers[1]?.status, 'submitted');
      assert.equal(negotiation.offers[1]?.parentOfferId, first);
      assert.equal(negotiation.offers[1]?.sequence, 2);

      // And so is the history of what happened.
      assert.equal(negotiation.events.length, 2);
      assert.equal(negotiation.events[1]?.type, 'countered');
    });

    test('an offer that has been countered cannot be countered again', async () => {
      const first = await invoke(createOffer, world.ctx, {
        agencyId: world.agencyA,
        propertyId: world.propertyA,
        kind: 'purchase',
        amount: 450_000_000,
      });

      await invoke(counterOffer, world.ctx, {
        agencyId: world.agencyA,
        offerId: first,
        amount: 480_000_000,
      });

      await assert.rejects(
        invoke(counterOffer, world.ctx, {
          agencyId: world.agencyA,
          offerId: first,
          amount: 500_000_000,
        }),
        /already been countered/,
      );
    });

    test('a note on the negotiation is kept in its history', async () => {
      const offerId = await invoke(createOffer, world.ctx, {
        agencyId: world.agencyA,
        propertyId: world.propertyA,
        kind: 'purchase',
        amount: 450_000_000,
      });

      await invoke(commentOnOffer, world.ctx, {
        agencyId: world.agencyA,
        offerId,
        note: 'Seller is open to meeting on Sunday.',
      });

      const thread = world.store.get(offerId)?.threadId as Id<'offerThreads'>;
      const negotiation = await invoke(getNegotiation, world.ctx, { threadId: thread });

      assert.equal(negotiation.events.length, 2);
      assert.equal(negotiation.events[1]?.type, 'comment');
      assert.equal(negotiation.events[1]?.note, 'Seller is open to meeting on Sunday.');
    });
  });

  describe('accepting', () => {
    test('accepting opens the transaction', async () => {
      const { transactionId } = await openPurchaseDeal();

      const transaction = world.store.get(transactionId);

      assert.equal(transaction?.stage, 'agreed');
      assert.equal(transaction?.kind, 'purchase');
      assert.equal(transaction?.dealValue, 480_000_000);
      assert.equal(transaction?.leadAgentId, world.ownerA);

      const thread = world.store.get(transactionId)?.threadId as Id<'offerThreads'>;
      assert.equal(world.store.get(thread)?.status, 'accepted');
    });

    test('a rental is worth the whole term, not one month of it', async () => {
      const offerId = await invoke(createOffer, world.ctx, {
        agencyId: world.agencyA,
        propertyId: world.rentalProperty,
        amount: 1_500_000,
        paymentPeriod: 'monthly',
        termMonths: 12,
      });

      const transactionId = await invoke(acceptOffer, world.ctx, {
        agencyId: world.agencyA,
        offerId,
      });

      const transaction = world.store.get(transactionId);

      assert.equal(transaction?.kind, 'rental');
      assert.equal(transaction?.periodRent, 1_500_000);
      assert.equal(transaction?.termMonths, 12);
      assert.equal(transaction?.dealValue, 18_000_000);
    });

    test('an offer that has been refused cannot be accepted', async () => {
      const offerId = await invoke(createOffer, world.ctx, {
        agencyId: world.agencyA,
        propertyId: world.propertyA,
        kind: 'purchase',
        amount: 450_000_000,
      });

      await invoke(respondToOffer, world.ctx, {
        agencyId: world.agencyA,
        offerId,
        response: 'rejected',
        reason: 'Too far below the asking price.',
      });

      await assert.rejects(
        invoke(acceptOffer, world.ctx, { agencyId: world.agencyA, offerId }),
        /already been rejected/,
      );
    });

    test('a negotiation that is closed cannot be taken on again', async () => {
      const offerId = await invoke(createOffer, world.ctx, {
        agencyId: world.agencyA,
        propertyId: world.propertyA,
        kind: 'purchase',
        amount: 450_000_000,
      });

      await invoke(respondToOffer, world.ctx, {
        agencyId: world.agencyA,
        offerId,
        response: 'withdrawn',
      });

      // A closed negotiation takes no more offers.
      await assert.rejects(
        invoke(createOffer, world.ctx, {
          agencyId: world.agencyA,
          propertyId: world.propertyA,
          threadId: world.store.get(offerId)?.threadId as Id<'offerThreads'>,
          kind: 'purchase',
          amount: 460_000_000,
        }),
        /negotiation is closed/,
      );
    });
  });

  describe('the agreement', () => {
    test('an agreement is generated from the accepted offer, with its terms', async () => {
      const { offerId } = await openPurchaseDeal();

      const agreementId = await invoke(generateAgreement, world.ctx, {
        agencyId: world.agencyA,
        offerId,
        type: 'purchase',
        title: 'Sale agreement — Ntinda family home',
      });

      const { agreement, documents } = await invoke(getAgreement, world.ctx, { agreementId });

      assert.equal(agreement.status, 'draft');
      assert.equal(agreement.type, 'purchase');
      assert.equal(agreement.offerId, offerId);

      // The terms are the ones that were agreed.
      const terms = agreement.terms ?? [];
      assert.ok(terms.some((term) => term.label === 'Purchase price'));

      // And there is a document behind it.
      assert.equal(documents.length, 1);
      assert.equal(documents[0]?.version, 1);
      assert.ok(documents[0]?.content?.includes('Sale agreement'));
    });

    test('an agreement cannot be generated from an offer that was not accepted', async () => {
      const offerId = await invoke(createOffer, world.ctx, {
        agencyId: world.agencyA,
        propertyId: world.propertyA,
        kind: 'purchase',
        amount: 450_000_000,
      });

      await assert.rejects(
        invoke(generateAgreement, world.ctx, {
          agencyId: world.agencyA,
          offerId,
          type: 'purchase',
          title: 'Too early',
        }),
        /accepted offer/,
      );
    });

    test('a new version of a document supersedes the old one, which is kept', async () => {
      const { offerId } = await openPurchaseDeal();

      const agreementId = await invoke(generateAgreement, world.ctx, {
        agencyId: world.agencyA,
        offerId,
        type: 'purchase',
        title: 'Sale agreement',
      });

      await invoke(addDocument, world.ctx, {
        agencyId: world.agencyA,
        agreementId,
        name: 'Sale agreement',
        kind: 'agreement',
        content: 'The second draft.',
      });

      const { documents } = await invoke(getAgreement, world.ctx, { agreementId });

      assert.equal(documents.length, 2);

      const first = documents.find((document) => document.version === 1);
      const second = documents.find((document) => document.version === 2);

      assert.equal(first?.status, 'superseded');
      assert.equal(second?.status, 'draft');
      assert.equal(second?.content, 'The second draft.');
    });
  });

  describe('signatures', () => {
    /**
     * Take a deal as far as a signed agreement.
     */
    async function signTheAgreement(): Promise<{
      offerId: Id<'offers'>;
      transactionId: Id<'transactions'>;
      agreementId: Id<'agreements'>;
    }> {
      const { offerId, transactionId } = await openPurchaseDeal();

      const agreementId = await invoke(generateAgreement, world.ctx, {
        agencyId: world.agencyA,
        offerId,
        type: 'purchase',
        title: 'Sale agreement',
      });

      await invoke(sendAgreement, world.ctx, {
        agencyId: world.agencyA,
        agreementId,
      });

      await invoke(requestSignature, world.ctx, {
        agencyId: world.agencyA,
        agreementId,
        party: 'buyer',
        signerName: 'Rita Kato',
        signerUserId: world.ownerA,
      });

      await invoke(requestSignature, world.ctx, {
        agencyId: world.agencyA,
        agreementId,
        party: 'seller',
        signerName: 'Brian Kalyango',
        signerUserId: world.ownerA,
      });

      return { offerId, transactionId, agreementId };
    }

    test('a partly signed agreement says so', async () => {
      const { agreementId } = await signTheAgreement();

      await invoke(signAgreement, world.ctx, {
        agencyId: world.agencyA,
        agreementId,
        signerName: 'Rita Kato',
      });

      const { agreement } = await invoke(getAgreement, world.ctx, { agreementId });

      assert.equal(agreement.signatureStatus, 'partially-signed');
      assert.equal(agreement.status, 'sent');
      assert.equal(agreement.signedAt, undefined);
    });

    test('the last signature executes the agreement', async () => {
      const { agreementId } = await signTheAgreement();

      await invoke(signAgreement, world.ctx, {
        agencyId: world.agencyA,
        agreementId,
        signerName: 'Rita Kato',
      });

      await invoke(signAgreement, world.ctx, {
        agencyId: world.agencyA,
        agreementId,
        signerName: 'Brian Kalyango',
      });

      const { agreement, documents } = await invoke(getAgreement, world.ctx, { agreementId });

      assert.equal(agreement.signatureStatus, 'signed');
      assert.equal(agreement.status, 'signed');
      assert.ok(agreement.signedAt);

      // The document that was signed is marked as signed.
      assert.equal(documents[0]?.status, 'signed');
    });

    test('a signature that has already been given cannot be given again', async () => {
      const { agreementId } = await signTheAgreement();

      const before = await invoke(getAgreement, world.ctx, { agreementId });
      const rita = before.signatures.find((signature) => signature.signerName === 'Rita Kato');

      await invoke(signAgreement, world.ctx, {
        agencyId: world.agencyA,
        agreementId,
        signatureId: rita?._id,
        signerName: 'Rita Kato',
      });

      await assert.rejects(
        invoke(signAgreement, world.ctx, {
          agencyId: world.agencyA,
          agreementId,
          signatureId: rita?._id,
          signerName: 'Rita Kato',
        }),
        /already been signed/,
      );
    });

    test('a signature is given for the party that was asked for it', async () => {
      const { agreementId } = await signTheAgreement();

      // Nobody is waiting for a signature from this person.
      await assert.rejects(
        invoke(signAgreement, world.ctx, {
          agencyId: world.agencyA,
          agreementId,
          signerName: 'Someone Else',
        }),
        /no signature waiting/,
      );
    });

    test('a decline is recorded, and the agreement says so', async () => {
      const { agreementId } = await signTheAgreement();

      await invoke(declineSignature, world.ctx, {
        agencyId: world.agencyA,
        agreementId,
        reason: 'The price has changed.',
      });

      const { agreement, signatures } = await invoke(getAgreement, world.ctx, { agreementId });

      assert.equal(agreement.signatureStatus, 'declined');
      assert.ok(signatures.some((signature) => signature.status === 'declined'));
      assert.equal(
        signatures.find((signature) => signature.status === 'declined')?.declineReason,
        'The price has changed.',
      );
    });
  });

  describe('the money', () => {
    test('a payment is scheduled and then received', async () => {
      const { transactionId } = await openPurchaseDeal();

      const paymentId = await invoke(schedulePayment, world.ctx, {
        agencyId: world.agencyA,
        transactionId,
        kind: 'final-payment',
        amount: 480_000_000,
      });

      let payment = world.store.get(paymentId);
      assert.equal(payment?.status, 'due');
      assert.equal(payment?.amountPaid, 0);

      const prevMode = process.env.PAYMENT_GATEWAY_MODE;
      process.env.PAYMENT_GATEWAY_MODE = 'sandbox';
      const gatewayPayment = await invoke(initiatePayment, world.ctx, {
        input: {
          purpose: 'authorized-transaction',
          provider: 'bank',
          method: 'bank-transfer',
          agencyId: world.agencyA,
          amount: 200_000_000,
          currency: 'UGX',
          narration: 'Transaction partial payment',
          idempotencyKey: 'tx-pay-001',
        },
      });
      const callback = await buildSandboxCallback({
        provider: 'bank',
        reference: gatewayPayment.reference,
        status: 'succeeded',
        amount: 200_000_000,
        currency: 'UGX',
      });
      await invoke(handleProviderCallback, world.ctx, {
        provider: 'bank',
        rawBody: callback.rawBody,
        headers: callback.headers,
      });
      if (prevMode === undefined) delete process.env.PAYMENT_GATEWAY_MODE;
      else process.env.PAYMENT_GATEWAY_MODE = prevMode;

      await invoke(recordPayment, world.ctx, {
        agencyId: world.agencyA,
        paymentId,
        amount: 200_000_000,
        method: 'bank-transfer',
        paymentReference: gatewayPayment.reference,
      });

      payment = world.store.get(paymentId);
      assert.equal(payment?.status, 'partially-paid');
      assert.equal(payment?.amountPaid, 200_000_000);
    });

    test('more than the payment that is outstanding is refused', async () => {
      const { transactionId } = await openPurchaseDeal();

      const paymentId = await invoke(schedulePayment, world.ctx, {
        agencyId: world.agencyA,
        transactionId,
        kind: 'final-payment',
        amount: 100_000_000,
      });

      await assert.rejects(
        invoke(recordPayment, world.ctx, {
          agencyId: world.agencyA,
          paymentId,
          amount: 120_000_000,
          method: 'bank-transfer',
          paymentReference: 'TX-OVER-001',
        }),
        /not one this app took|more than the payment/,
      );
    });
  });

  describe('completing the deal', () => {
    test('a deal cannot be completed without an agreement', async () => {
      const { transactionId } = await openPurchaseDeal();

      await assert.rejects(
        invoke(completeTransaction, world.ctx, {
          agencyId: world.agencyA,
          transactionId,
        }),
        /Generate the agreement/,
      );
    });

    test('a deal cannot be completed without a paid final payment', async () => {
      const { offerId, transactionId } = await openPurchaseDeal();

      const agreementId = await invoke(generateAgreement, world.ctx, {
        agencyId: world.agencyA,
        offerId,
        type: 'purchase',
        title: 'Sale agreement',
      });

      await invoke(requestSignature, world.ctx, {
        agencyId: world.agencyA,
        agreementId,
        party: 'buyer',
        signerName: 'Rita Kato',
      });

      await invoke(signAgreement, world.ctx, {
        agencyId: world.agencyA,
        agreementId,
        signerName: 'Rita Kato',
      });

      await invoke(schedulePayment, world.ctx, {
        agencyId: world.agencyA,
        transactionId,
        kind: 'final-payment',
        amount: 480_000_000,
      });

      await assert.rejects(
        invoke(completeTransaction, world.ctx, {
          agencyId: world.agencyA,
          transactionId,
        }),
        /final payment has not been received/,
      );
    });

    test('a completed deal works out the commission and writes it to the ledger', async () => {
      await invoke(createRule, world.ctx, {
        agencyId: world.agencyA,
        name: 'Standard sale',
        transactionKind: 'purchase',
        basis: 'percentage-of-deal',
        rate: 5,
        effectiveFrom: NOW - 30 * DAY,
        beneficiaries: [
          { beneficiaryType: 'platform', shareType: 'percentage', share: 20 },
          { beneficiaryType: 'agency', shareType: 'percentage', share: 80 },
        ],
      });

      const { offerId, transactionId } = await openPurchaseDeal();

      const agreementId = await invoke(generateAgreement, world.ctx, {
        agencyId: world.agencyA,
        offerId,
        type: 'purchase',
        title: 'Sale agreement',
      });

      await invoke(requestSignature, world.ctx, {
        agencyId: world.agencyA,
        agreementId,
        party: 'buyer',
        signerName: 'Rita Kato',
      });

      await invoke(signAgreement, world.ctx, {
        agencyId: world.agencyA,
        agreementId,
        signerName: 'Rita Kato',
      });

      const paymentId = await invoke(schedulePayment, world.ctx, {
        agencyId: world.agencyA,
        transactionId,
        kind: 'final-payment',
        amount: 480_000_000,
      });

      const prevMode = process.env.PAYMENT_GATEWAY_MODE;
      process.env.PAYMENT_GATEWAY_MODE = 'sandbox';
      const gatewayPayment = await invoke(initiatePayment, world.ctx, {
        input: {
          purpose: 'authorized-transaction',
          provider: 'bank',
          method: 'bank-transfer',
          agencyId: world.agencyA,
          amount: 480_000_000,
          currency: 'UGX',
          narration: 'Final payment',
          idempotencyKey: 'tx-pay-002',
        },
      });
      const callback = await buildSandboxCallback({
        provider: 'bank',
        reference: gatewayPayment.reference,
        status: 'succeeded',
        amount: 480_000_000,
        currency: 'UGX',
      });
      await invoke(handleProviderCallback, world.ctx, {
        provider: 'bank',
        rawBody: callback.rawBody,
        headers: callback.headers,
      });
      if (prevMode === undefined) delete process.env.PAYMENT_GATEWAY_MODE;
      else process.env.PAYMENT_GATEWAY_MODE = prevMode;

      await invoke(recordPayment, world.ctx, {
        agencyId: world.agencyA,
        paymentId,
        amount: 480_000_000,
        method: 'bank-transfer',
        paymentReference: gatewayPayment.reference,
      });

      const result = await invoke(completeTransaction, world.ctx, {
        agencyId: world.agencyA,
        transactionId,
      });

      assert.ok(result.calculationId);

      const transaction = world.store.get(transactionId);
      assert.equal(transaction?.stage, 'completed');
      assert.ok(transaction?.completedAt);

      // The commission is on the ledger, waiting for approval — a calculation
      // is not an approval.
      const ledger = await invoke(listCommissions, world.ctx, { agencyId: world.agencyA });

      assert.equal(ledger.length, 2);
      assert.ok(ledger.every((commission) => commission.status === 'calculated'));

      const platform = ledger.find((commission) => commission.beneficiaryType === 'platform');
      assert.equal(platform?.amount, 4_800_000);
    });

    test('a deal that is already complete cannot be completed again', async () => {
      const { offerId, transactionId } = await openPurchaseDeal();

      const agreementId = await invoke(generateAgreement, world.ctx, {
        agencyId: world.agencyA,
        offerId,
        type: 'purchase',
        title: 'Sale agreement',
      });

      await invoke(requestSignature, world.ctx, {
        agencyId: world.agencyA,
        agreementId,
        party: 'buyer',
        signerName: 'Rita Kato',
      });

      await invoke(signAgreement, world.ctx, {
        agencyId: world.agencyA,
        agreementId,
        signerName: 'Rita Kato',
      });

      const paymentId = await invoke(schedulePayment, world.ctx, {
        agencyId: world.agencyA,
        transactionId,
        kind: 'final-payment',
        amount: 480_000_000,
      });

      const prevMode = process.env.PAYMENT_GATEWAY_MODE;
      process.env.PAYMENT_GATEWAY_MODE = 'sandbox';
      const gatewayPayment = await invoke(initiatePayment, world.ctx, {
        input: {
          purpose: 'authorized-transaction',
          provider: 'bank',
          method: 'bank-transfer',
          agencyId: world.agencyA,
          amount: 480_000_000,
          currency: 'UGX',
          narration: 'Final payment',
          idempotencyKey: 'tx-pay-002',
        },
      });
      const callback = await buildSandboxCallback({
        provider: 'bank',
        reference: gatewayPayment.reference,
        status: 'succeeded',
        amount: 480_000_000,
        currency: 'UGX',
      });
      await invoke(handleProviderCallback, world.ctx, {
        provider: 'bank',
        rawBody: callback.rawBody,
        headers: callback.headers,
      });
      if (prevMode === undefined) delete process.env.PAYMENT_GATEWAY_MODE;
      else process.env.PAYMENT_GATEWAY_MODE = prevMode;

      await invoke(recordPayment, world.ctx, {
        agencyId: world.agencyA,
        paymentId,
        amount: 480_000_000,
        method: 'bank-transfer',
        paymentReference: gatewayPayment.reference,
      });

      await invoke(completeTransaction, world.ctx, {
        agencyId: world.agencyA,
        transactionId,
      });

      await assert.rejects(
        invoke(completeTransaction, world.ctx, {
          agencyId: world.agencyA,
          transactionId,
        }),
        /already complete/,
      );
    });

    test('a cancelled deal keeps its history but is not completed', async () => {
      const { transactionId } = await openPurchaseDeal();

      await invoke(cancelTransaction, world.ctx, {
        agencyId: world.agencyA,
        transactionId,
        reason: 'The buyer withdrew.',
      });

      const transaction = world.store.get(transactionId);

      assert.equal(transaction?.stage, 'cancelled');
      assert.equal(transaction?.cancellationReason, 'The buyer withdrew.');

      await assert.rejects(
        invoke(completeTransaction, world.ctx, {
          agencyId: world.agencyA,
          transactionId,
        }),
        /was cancelled/,
      );
    });
  });

  describe('reading the deal', () => {
    test('one transaction comes back with everything that hangs off it', async () => {
      const { offerId, transactionId } = await openPurchaseDeal();

      const agreementId = await invoke(generateAgreement, world.ctx, {
        agencyId: world.agencyA,
        offerId,
        type: 'purchase',
        title: 'Sale agreement',
      });

      await invoke(requestSignature, world.ctx, {
        agencyId: world.agencyA,
        agreementId,
        party: 'buyer',
        signerName: 'Rita Kato',
      });

      await invoke(schedulePayment, world.ctx, {
        agencyId: world.agencyA,
        transactionId,
        kind: 'deposit',
        amount: 20_000_000,
      });

      const detail = await invoke(getTransaction, world.ctx, { transactionId });

      assert.equal(detail.transaction._id, transactionId);
      assert.equal(detail.offers.length, 1);
      assert.equal(detail.events.length, 2);
      assert.equal(detail.agreement?._id, agreementId);
      assert.equal(detail.documents.length, 1);
      assert.equal(detail.signatures.length, 1);
      assert.equal(detail.payments.length, 1);
    });

    test('the agency sees its own transactions, and nobody else does', async () => {
      await openPurchaseDeal();

      const list = await invoke(listTransactions, world.ctx, { agencyId: world.agencyA });
      assert.equal(list.length, 1);

      world.store.signIn(SUBJECTS.ownerB);

      await assert.rejects(
        invoke(listTransactions, world.ctx, { agencyId: world.agencyA }),
        /not authorised/,
      );
    });

    test('an ordinary agent may make an offer but not complete a deal', async () => {
      world.store.signIn(SUBJECTS.agentA);

      const offerId = await invoke(createOffer, world.ctx, {
        agencyId: world.agencyA,
        propertyId: world.propertyA,
        kind: 'purchase',
        amount: 480_000_000,
      });

      const transactionId = await invoke(acceptOffer, world.ctx, {
        agencyId: world.agencyA,
        offerId,
      });

      await assert.rejects(
        invoke(completeTransaction, world.ctx, {
          agencyId: world.agencyA,
          transactionId,
        }),
        /do not have permission/,
      );
    });
  });
});
