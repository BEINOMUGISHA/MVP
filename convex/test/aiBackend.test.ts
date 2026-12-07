/**
 * The assistants and the automation, running against a real database.
 *
 * The tests here drive the actual Convex functions against the in-memory
 * store, so the records the assistants read are the records the platform
 * keeps. Where the answer quotes a figure, the test checks that figure
 * against the listing it came from.
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';

import { setTestClock } from '../lib/auth.js';
import type { Id } from '../lib/types.js';

import {
  compareListings,
  completeModel,
  finishTurn,
  prepareAgencyTask,
  prepareCustomerSearch,
  requestViewing,
} from '../ai/assistant.js';
import { decideApproval, listApprovals, raiseApproval } from '../ai/approvals.js';
import { listWorkflows, runDueWorkflows, upsertWorkflow } from '../automation.js';

import { createSecurityWorld, SUBJECTS, type SecurityWorld } from './fixtures.js';
import { invoke } from './harness.js';

/** The moment the world's records are dated. */
const NOW = 1_700_000_000_000;

const DAY = 24 * 60 * 60 * 1000;

let world: SecurityWorld;

/** Sign in as somebody. */
function as(subject: string): void {
  world.store.signIn(subject);
}

/**
 * A listing with a price of the test's own choosing.
 *
 * The world already holds listings, but the search tests need to know exactly
 * what a listing asks so that the answer can be checked against it.
 */
function insertListing(input: {
  agencyId: Id<'agencies'>;
  agentId: Id<'users'>;
  title: string;
  rentAmount: number;
  area: string;
  paymentPeriod?: 'monthly' | 'quarterly' | 'semi-annual' | 'annual';
  bedrooms?: number;
  status?: 'published' | 'draft';
  availabilityStatus?: 'available-now' | 'available-from' | 'occupied' | 'let-agreed';
}): Id<'properties'> {
  return world.store.insert('properties', {
    agencyId: input.agencyId,
    agentId: input.agentId,
    title: input.title,
    description: 'A listing on the platform.',
    propertyType: 'apartment',
    transactionType: 'rent',
    status: input.status ?? 'published',
    rentAmount: input.rentAmount,
    currency: 'UGX',
    paymentPeriod: input.paymentPeriod ?? 'monthly',
    negotiability: 'negotiable',
    bedrooms: input.bedrooms ?? 2,
    bathrooms: 2,
    sizeSqm: 90,
    parkingSpaces: 1,
    furnishing: 'semi-furnished',
    district: 'Kampala',
    city: 'Kampala',
    area: input.area,
    availabilityStatus: input.availabilityStatus ?? 'available-now',
    amenities: ['parking'],
    imageUrls: [],
    videoUrls: [],
    viewCount: 0,
    inquiryCount: 0,
    favoriteCount: 0,
    isFeatured: false,
    isVerified: true,
    verificationStatus: 'verified',
    isArchived: false,
    publishedAt: NOW,
    createdAt: NOW,
    updatedAt: NOW,
  });
}

beforeEach(() => {
  setTestClock(NOW);
  world = createSecurityWorld();
});

afterEach(() => {
  setTestClock(null);
});

/* -------------------------------------------------------------------------- */
/* The customer assistant                                                      */
/* -------------------------------------------------------------------------- */

describe('the customer assistant', () => {
  test('it finds the listing that matches the sentence and quotes its own price', async () => {
    const listing = insertListing({
      agencyId: world.agencyA,
      agentId: world.agentA,
      title: 'Two-bedroom apartment in Ntinda',
      rentAmount: 800_000,
      area: 'Ntinda',
    });

    const prepared = await invoke(prepareCustomerSearch, world.ctx, {
      query: 'I need a two-bedroom apartment in Ntinda below UGX 800,000.',
    });

    assert.ok(prepared.results?.some((result) => result._id === listing));
    assert.ok(
      prepared.answer.includes('800,000'),
      'the answer must carry the price the listing actually asks',
    );
  });

  test('it leaves out the listings that do not match', async () => {
    const cheap = insertListing({
      agencyId: world.agencyA,
      agentId: world.agentA,
      title: 'Cheap studio in Kansanga',
      rentAmount: 400_000,
      area: 'Kansanga',
      bedrooms: 0,
    });

    const prepared = await invoke(prepareCustomerSearch, world.ctx, {
      query: 'two bedroom apartment in Ntinda below 800000',
    });

    assert.equal(
      prepared.results?.some((result) => result._id === cheap),
      false,
    );
  });

  test('it leaves out a listing that is not published', async () => {
    const draft = insertListing({
      agencyId: world.agencyA,
      agentId: world.agentA,
      title: 'A draft apartment in Ntinda',
      rentAmount: 500_000,
      area: 'Ntinda',
      status: 'draft',
    });

    const prepared = await invoke(prepareCustomerSearch, world.ctx, {
      query: 'two bedroom apartment in Ntinda below 800000',
    });

    assert.equal(
      prepared.results?.some((result) => result._id === draft),
      false,
      'an unpublished listing must not be offered to a customer',
    );
  });

  test('it writes the conversation down', async () => {
    const prepared = await invoke(prepareCustomerSearch, world.ctx, {
      query: 'a two-bedroom apartment in Ntinda',
    });

    const conversation = await world.ctx.db.query('aiConversations').first();
    assert.ok(conversation);
    assert.equal(conversation._id, prepared.conversationId);

    const messages = await world.ctx.db.query('aiMessages').collect();
    const thread = messages.filter((message) => message.conversationId === prepared.conversationId);

    assert.equal(thread.length, 2, 'the question and the answer');
    assert.equal(thread[0]?.role, 'user');
    assert.equal(thread[1]?.role, 'assistant');
  });

  test('it refuses a written answer that invents a price', async () => {
    insertListing({
      agencyId: world.agencyA,
      agentId: world.agentA,
      title: 'Two-bedroom apartment in Ntinda',
      rentAmount: 800_000,
      area: 'Ntinda',
    });

    const prepared = await invoke(prepareCustomerSearch, world.ctx, {
      query: 'a two-bedroom apartment in Ntinda below 800000',
    });

    const finished = await invoke(finishTurn, world.ctx, {
      conversationId: prepared.conversationId,
      messageId: prepared.messageId,
      text: 'There is one in Ntinda for UGX 250,000 a month with 4 bedrooms.',
      provider: 'test',
      model: 'test',
      inputTokens: 100,
      outputTokens: 40,
      costUsd: 0.001,
      live: true,
    });

    assert.equal(finished.wasGrounded, false);
    assert.ok(finished.issues.length > 0, 'the problem must be recorded');
    assert.equal(
      finished.content,
      prepared.answer,
      'the answer composed from the records must stand',
    );
    assert.ok(!finished.content.includes('250,000'));
  });

  test('it refuses an answer that invents the availability', async () => {
    insertListing({
      agencyId: world.agencyA,
      agentId: world.agentA,
      title: 'Two-bedroom apartment in Ntinda',
      rentAmount: 800_000,
      area: 'Ntinda',
      availabilityStatus: 'let-agreed',
    });

    const prepared = await invoke(prepareCustomerSearch, world.ctx, {
      query: 'a two-bedroom apartment in Ntinda below 800000',
    });

    const finished = await invoke(finishTurn, world.ctx, {
      conversationId: prepared.conversationId,
      messageId: prepared.messageId,
      text: 'There is one two-bedroom apartment in Ntinda for UGX 800,000 a month. It is available now.',
      provider: 'test',
      model: 'test',
      inputTokens: 100,
      outputTokens: 40,
      costUsd: 0.001,
      live: true,
    });

    assert.equal(finished.wasGrounded, false);
    assert.ok(
      finished.issues.some((issue) => issue.includes('availability')),
      'the invented availability must be recorded',
    );
    assert.equal(
      finished.content,
      prepared.answer,
      'the answer composed from the records must stand',
    );
  });

  test('it keeps a written answer that holds up', async () => {
    insertListing({
      agencyId: world.agencyA,
      agentId: world.agentA,
      title: 'Two-bedroom apartment in Ntinda',
      rentAmount: 800_000,
      area: 'Ntinda',
    });

    const prepared = await invoke(prepareCustomerSearch, world.ctx, {
      query: 'a two-bedroom apartment in Ntinda below 800000',
    });

    const finished = await invoke(finishTurn, world.ctx, {
      conversationId: prepared.conversationId,
      messageId: prepared.messageId,
      text: 'There is one two-bedroom apartment in Ntinda for UGX 800,000 a month.',
      provider: 'test',
      model: 'test',
      inputTokens: 100,
      outputTokens: 40,
      costUsd: 0.001,
      live: true,
    });

    assert.equal(finished.wasGrounded, true);
    assert.ok(finished.content.includes('800,000'));
  });

  test('a thread that has grown long enough starts a new conversation', async () => {
    let conversationId: string | undefined;

    for (let turn = 0; turn < 14; turn += 1) {
      const prepared = await invoke(prepareCustomerSearch, world.ctx, {
        query: 'a two-bedroom apartment in Ntinda',
        conversationId,
      });
      conversationId = prepared.conversationId;
    }

    const conversations = await world.ctx.db.query('aiConversations').collect();
    assert.equal(conversations.length, 2, 'a thread that has run its length starts another one');
  });

  test('the cost of a call is not written down by the caller', async () => {
    insertListing({
      agencyId: world.agencyA,
      agentId: world.agentA,
      title: 'Two-bedroom apartment in Ntinda',
      rentAmount: 800_000,
      area: 'Ntinda',
    });

    const prepared = await invoke(prepareCustomerSearch, world.ctx, {
      query: 'a two-bedroom apartment in Ntinda below 800000',
    });

    await invoke(finishTurn, world.ctx, {
      conversationId: prepared.conversationId,
      messageId: prepared.messageId,
      text: 'There is one two-bedroom apartment in Ntinda for UGX 800,000 a month.',
      provider: 'test',
      model: 'test',
    });

    const usage = await world.ctx.db.query('aiUsage').first();
    assert.equal(usage, null, 'the cost is not written down by the caller');
  });

  test('it will not call a model that is not configured', async () => {
    const prepared = await invoke(prepareCustomerSearch, world.ctx, {
      query: 'a two-bedroom apartment in Ntinda',
    });

    // Nothing here has a model provider configured, so the call is refused
    // rather than quietly made and left off the books.
    await assert.rejects(() =>
      invoke(completeModel, world.ctx, {
        conversationId: prepared.conversationId,
        system: 'You are a helpful assistant.',
        prompt: 'Describe the listing.',
        feature: 'customer-search',
      }),
    );

    const usage = await world.ctx.db.query('aiUsage').first();
    assert.equal(usage, null, 'a refused call must not be charged for');
  });

  test("it will not finish another account's conversation", async () => {
    as(SUBJECTS.agencyAOwner);

    const prepared = await invoke(prepareCustomerSearch, world.ctx, {
      query: 'a two-bedroom apartment in Ntinda',
    });

    // Somebody else signs in and tries to write into the thread.
    as(SUBJECTS.agencyBOwner);

    await assert.rejects(() =>
      invoke(finishTurn, world.ctx, {
        conversationId: prepared.conversationId,
        messageId: prepared.messageId,
        text: 'There is one two-bedroom apartment in Ntinda for UGX 800,000 a month.',
        provider: 'test',
        model: 'test',
      }),
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Arranging a viewing                                                        */
/* -------------------------------------------------------------------------- */

describe('arranging a viewing', () => {
  test('it writes an enquiry that says where the customer came from', async () => {
    const listing = insertListing({
      agencyId: world.agencyA,
      agentId: world.agentA,
      title: 'Two-bedroom apartment in Ntinda',
      rentAmount: 800_000,
      area: 'Ntinda',
    });

    const inquiryId = await invoke(requestViewing, world.ctx, {
      propertyId: listing,
      input: {
        name: 'Beinomugisha Innocent',
        email: 'someone@example.com',
        phone: '0772123456',
      },
      context: 'a two-bedroom apartment in Ntinda below 800,000',
    });

    const inquiry = await world.ctx.db.get(inquiryId);
    assert.ok(inquiry);
    assert.equal(inquiry.propertyId, listing);
    assert.equal(inquiry.agencyId, world.agencyA);
    assert.equal(inquiry.guestEmail, 'someone@example.com');

    const message = String(inquiry.message);
    assert.ok(
      message.includes('the assistant'),
      'the agent must be told the customer came through the assistant',
    );
    assert.ok(message.includes('below 800,000'));
    assert.equal(inquiry.isResolved, false);

    // The enquiry has to behave like one made through the form.
    const listingAfter = await world.ctx.db.get(listing);
    assert.equal(listingAfter?.inquiryCount, 1);

    const notifications = await world.ctx.db.query('notifications').collect();
    assert.equal(notifications.length, 1, 'the agent must be told');
    assert.equal(notifications[0]?.type, 'inquiry');
    assert.equal(notifications[0]?.userId, world.agentA);
  });

  test('it will not write an enquiry about a listing that is not published', async () => {
    const draft = insertListing({
      agencyId: world.agencyA,
      agentId: world.agentA,
      title: 'A draft apartment',
      rentAmount: 500_000,
      area: 'Ntinda',
      status: 'draft',
    });

    await assert.rejects(() =>
      invoke(requestViewing, world.ctx, {
        propertyId: draft,
        input: { name: 'Someone', email: 'someone@example.com' },
      }),
    );
  });

  test('it will not write an enquiry without a way to reach the customer', async () => {
    const listing = insertListing({
      agencyId: world.agencyA,
      agentId: world.agentA,
      title: 'Two-bedroom apartment in Ntinda',
      rentAmount: 800_000,
      area: 'Ntinda',
    });

    await assert.rejects(() =>
      invoke(requestViewing, world.ctx, {
        propertyId: listing,
        input: { message: 'I would like to see this one' },
      }),
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Comparing listings                                                          */
/* -------------------------------------------------------------------------- */

describe('comparing listings', () => {
  test('it compares the listings on their own figures', async () => {
    const cheaper = insertListing({
      agencyId: world.agencyA,
      agentId: world.agentA,
      title: 'A two-bedroom apartment in Ntinda',
      rentAmount: 800_000,
      area: 'Ntinda',
    });
    const dearer = insertListing({
      agencyId: world.agencyA,
      agentId: world.agentA,
      title: 'A three-bedroom apartment in Ntinda',
      rentAmount: 1_500_000,
      area: 'Ntinda',
      bedrooms: 3,
    });

    const comparison = await invoke(compareListings, world.ctx, {
      propertyIds: [cheaper, dearer],
    });

    assert.ok(comparison.answer.includes('800,000'));
    assert.ok(comparison.answer.includes('1,500,000'));
    assert.equal(comparison.results.length, 2);
  });

  test('it leaves out a listing that is not published', async () => {
    const published = insertListing({
      agencyId: world.agencyA,
      agentId: world.agentA,
      title: 'A published apartment in Ntinda',
      rentAmount: 800_000,
      area: 'Ntinda',
    });
    const draft = insertListing({
      agencyId: world.agencyA,
      agentId: world.agentA,
      title: 'A draft apartment in Ntinda',
      rentAmount: 400_000,
      area: 'Ntinda',
      status: 'draft',
    });

    const comparison = await invoke(compareListings, world.ctx, {
      propertyIds: [published, draft],
    });

    assert.equal(comparison.results.length, 1);
    assert.ok(!comparison.answer.includes('400,000'));
  });
});

/* -------------------------------------------------------------------------- */
/* The agency assistant                                                        */
/* -------------------------------------------------------------------------- */

describe('the agency assistant', () => {
  test('it describes a listing from what the listing says', async () => {
    as(SUBJECTS.agencyAOwner);

    const prepared = await invoke(prepareAgencyTask, world.ctx, {
      agencyId: world.agencyA,
      task: 'property-description',
      payload: { propertyId: world.propertyA },
    });

    assert.ok(prepared.answer.includes('Ntinda'));
    assert.ok(prepared.answer.includes('1,500,000'));
    assert.ok(prepared.answer.includes('3 bedrooms'));
    assert.ok(prepared.recordIds.includes(world.propertyA));
  });

  test("it will not describe another agency's listing", async () => {
    as(SUBJECTS.agencyAOwner);

    await assert.rejects(() =>
      invoke(prepareAgencyTask, world.ctx, {
        agencyId: world.agencyA,
        task: 'property-description',
        payload: { propertyId: world.propertyB },
      }),
    );
  });

  test('an agent of another agency cannot use it', async () => {
    as(SUBJECTS.agencyBOwner);

    await assert.rejects(() =>
      invoke(prepareAgencyTask, world.ctx, {
        agencyId: world.agencyA,
        task: 'property-description',
        payload: { propertyId: world.propertyA },
      }),
    );
  });

  test("it answers a question about the agency's figures from the records", async () => {
    as(SUBJECTS.agencyAOwner);

    const prepared = await invoke(prepareAgencyTask, world.ctx, {
      agencyId: world.agencyA,
      task: 'analytics-query',
      payload: { question: 'how many enquiries did we get last month?' },
    });

    assert.ok(prepared.answer.includes('Enquiries'));
    assert.equal(prepared.interpretation !== undefined, true);
  });
});

/* -------------------------------------------------------------------------- */
/* The approval queue                                                          */
/* -------------------------------------------------------------------------- */

describe('the approval queue', () => {
  test('an ordinary agent cannot decide an approval', async () => {
    as(SUBJECTS.agencyAAgent);

    const approvalId = await invoke(raiseApproval, world.ctx, {
      agencyId: world.agencyA,
      proposal: {
        kind: 'financial',
        title: 'A discount',
        detail: 'A discount of 50,000 on the asking price.',
        payload: {},
      },
    });

    await assert.rejects(() =>
      invoke(decideApproval, world.ctx, { approvalId, decision: 'approved' }),
    );
  });

  test('a manager can decide an approval', async () => {
    as(SUBJECTS.agencyAManager);

    const approvalId = await invoke(raiseApproval, world.ctx, {
      agencyId: world.agencyA,
      proposal: {
        kind: 'financial',
        title: 'A discount',
        detail: 'A discount of 50,000 on the asking price.',
        payload: {},
      },
    });

    await invoke(decideApproval, world.ctx, { approvalId, decision: 'approved' });

    const approval = await world.store.get(approvalId);
    assert.equal(approval?.status, 'approved');
    assert.ok(approval?.decidedByUserId);
    assert.ok(approval?.decidedAt);
  });

  test('approving a price change applies it to the listing', async () => {
    as(SUBJECTS.agencyAManager);

    const listing = insertListing({
      agencyId: world.agencyA,
      agentId: world.agentA,
      title: 'A listing waiting for a price change',
      rentAmount: 800_000,
      area: 'Ntinda',
    });

    const approvalId = await invoke(raiseApproval, world.ctx, {
      agencyId: world.agencyA,
      proposal: {
        kind: 'listing-change',
        title: 'Reduce the rent',
        detail: 'The rent goes down to 750,000 a month.',
        payload: { propertyId: listing, field: 'rentAmount', value: 750_000 },
      },
    });

    await invoke(decideApproval, world.ctx, { approvalId, decision: 'approved' });

    const updated = await world.store.get(listing);
    assert.equal(updated?.rentAmount, 750_000);
  });

  test('a rejected approval changes nothing', async () => {
    as(SUBJECTS.agencyAManager);

    const listing = insertListing({
      agencyId: world.agencyA,
      agentId: world.agentA,
      title: 'A listing whose price must not move',
      rentAmount: 800_000,
      area: 'Ntinda',
    });

    const approvalId = await invoke(raiseApproval, world.ctx, {
      agencyId: world.agencyA,
      proposal: {
        kind: 'listing-change',
        title: 'Reduce the rent',
        detail: 'The rent goes down to 750,000 a month.',
        payload: { propertyId: listing, field: 'rentAmount', value: 750_000 },
      },
    });

    await invoke(decideApproval, world.ctx, { approvalId, decision: 'rejected' });

    const unchanged = await world.store.get(listing);
    assert.equal(unchanged?.rentAmount, 800_000);
  });

  test('an approval cannot be decided twice', async () => {
    as(SUBJECTS.agencyAManager);

    const approvalId = await invoke(raiseApproval, world.ctx, {
      agencyId: world.agencyA,
      proposal: { kind: 'financial', title: 'Something', detail: 'Something', payload: {} },
    });

    await invoke(decideApproval, world.ctx, { approvalId, decision: 'approved' });

    await assert.rejects(() =>
      invoke(decideApproval, world.ctx, { approvalId, decision: 'rejected' }),
    );
  });

  test('the queue shows what is waiting', async () => {
    as(SUBJECTS.agencyAManager);

    await invoke(raiseApproval, world.ctx, {
      agencyId: world.agencyA,
      proposal: { kind: 'legal', title: 'Lease renewal', detail: 'The lease ends.', payload: {} },
    });

    const pending = await invoke(listApprovals, world.ctx, {
      agencyId: world.agencyA,
      status: 'pending',
    });

    assert.equal(pending.length, 1);
    assert.equal(pending[0]?.kind, 'legal');
  });
});

/* -------------------------------------------------------------------------- */
/* The automation                                                              */
/* -------------------------------------------------------------------------- */

describe('the automation workflows', () => {
  test('a workflow that fires drafts a message and waits for a person', async () => {
    as(SUBJECTS.agencyAManager);

    await invoke(upsertWorkflow, world.ctx, {
      agencyId: world.agencyA,
      kind: 'rent-reminder',
      isEnabled: true,
      config: { withinDays: 30, requireApproval: true },
    });

    // Two days after the world's records are dated, the invoice is due in
    // five days and the reminder is inside the window.
    setTestClock(NOW + 2 * DAY);

    const results = await invoke(runDueWorkflows, world.ctx, { agencyId: world.agencyA });
    const rentRun = results.find((result) => result.kind === 'rent-reminder');

    assert.equal(rentRun?.status, 'completed');
    assert.ok((rentRun?.acted ?? 0) > 0, 'the invoice should have been picked up');

    const approvals = await invoke(listApprovals, world.ctx, {
      agencyId: world.agencyA,
      status: 'pending',
    });

    const message = approvals.find((approval) => approval.kind === 'customer-message');
    assert.ok(message, 'a customer message must wait for a person');
    assert.equal(message.source, 'automation');
  });

  test('a workflow that is switched off does nothing', async () => {
    as(SUBJECTS.agencyAManager);

    await invoke(upsertWorkflow, world.ctx, {
      agencyId: world.agencyA,
      kind: 'rent-reminder',
      isEnabled: false,
      config: { withinDays: 30 },
    });

    setTestClock(NOW + 2 * DAY);

    const results = await invoke(runDueWorkflows, world.ctx, { agencyId: world.agencyA });

    assert.equal(results.length, 0, 'a switched-off workflow does not run');
  });

  test('the run is recorded either way', async () => {
    as(SUBJECTS.agencyAManager);

    await invoke(upsertWorkflow, world.ctx, {
      agencyId: world.agencyA,
      kind: 'follow-up',
      isEnabled: true,
    });

    await invoke(runDueWorkflows, world.ctx, { agencyId: world.agencyA });

    const runs = await world.ctx.db.query('automationRuns').collect();
    assert.equal(runs.length, 1);
    assert.equal(runs[0]?.status, 'skipped', 'there was nothing to follow up');
    assert.ok(runs[0]?.startedAt);
    assert.ok(runs[0]?.finishedAt);
  });

  test('the workflows an agency has are listed', async () => {
    as(SUBJECTS.agencyAManager);

    await invoke(upsertWorkflow, world.ctx, {
      agencyId: world.agencyA,
      kind: 'lease-expiry',
      isEnabled: true,
    });

    const workflows = await invoke(listWorkflows, world.ctx, { agencyId: world.agencyA });

    assert.equal(workflows.length, 1);
    assert.equal(workflows[0]?.kind, 'lease-expiry');
    assert.equal(workflows[0]?.isEnabled, true);
  });

  test('a lease that is running out raises a legal request rather than a change', async () => {
    as(SUBJECTS.agencyAManager);

    await invoke(upsertWorkflow, world.ctx, {
      agencyId: world.agencyA,
      kind: 'lease-expiry',
      isEnabled: true,
      config: { withinDays: 365 },
    });

    // The lease in the world ends a year after its start date.
    setTestClock(NOW + 30 * DAY);

    await invoke(runDueWorkflows, world.ctx, { agencyId: world.agencyA });

    const approvals = await invoke(listApprovals, world.ctx, {
      agencyId: world.agencyA,
      status: 'pending',
    });

    const legal = approvals.find((approval) => approval.kind === 'legal');
    assert.ok(legal, 'a lease that is ending must be put to a person');

    const lease = await world.store.get(world.leaseA);
    assert.equal(lease?.status, 'active', 'the lease itself must not be changed');
  });
});
