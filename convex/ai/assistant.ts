/**
 * The customer assistant and the agency assistant.
 *
 * Both work the same way. The question is read against the records, the
 * records are searched, and an answer is composed from what was found. When a
 * language model is configured it may rewrite that answer — but only after it
 * has been checked against the records, and only if it holds up.
 *
 * The turn is deliberately split in three.
 *
 *  - `prepareCustomerSearch` and `prepareAgencyTask` read the records, work out
 *    the answer and write the question into the conversation.
 *  - `completeModel` makes the model call, on the server, with the key.
 *  - `finishTurn` checks whatever came back against the records and records
 *    what the call cost.
 *
 * Splitting it this way keeps the model call out of the database transaction —
 * a slow provider cannot hold a write open — and it means the deterministic
 * answer exists before any model is involved. If the model fails, times out or
 * says something the records do not support, the deterministic answer stands.
 */

import { ConvexError } from 'convex/values';
import { v } from 'convex/values';

import {
  AI_SYSTEM_PROMPT,
  buildGrounding,
  composeAnalyticsAnswer,
  composeComparisonAnswer,
  composeLeadQualification,
  composePropertyDescription,
  composeReportSummary,
  composeSearchAnswer,
  composeSupportAnswer,
  filterProperties,
  parseAnalyticsIntent,
  parseSearchIntent,
  qualifyLead,
  suggestFollowUps,
  verifyGroundedText,
  type AiFeature,
  type SearchIntent,
} from '@webinfo-net/business-logic';
import type { Property } from '@webinfo-net/shared';

import { getOptionalUser, now, requireUser } from '../lib/session.js';
import { requireAgencyAccess } from '../lib/authorization.js';
import { action, mutation, query } from '../lib/types.js';
import type { Ctx, Doc, Id, MutationCtx } from '../lib/types.js';

import type { PropertySummary } from '../properties.js';

import { callModel, checkModelCallAllowed } from './provider.js';
import { authorizeModelCallRef, conversationUser, recordModelUsageRef } from './internal.js';

type PropertyDoc = Doc<'properties'>;

/* -------------------------------------------------------------------------- */
/* Shared pieces                                                               */
/* -------------------------------------------------------------------------- */

/**
 * The instructions every model call is given.
 *
 * The text lives in the shared package so that the web layer hands the model
 * exactly the same instructions the backend would.
 */
const SYSTEM_PROMPT = AI_SYSTEM_PROMPT;

/** The largest answer the platform will accept. */
const MAX_OUTPUT_TOKENS = 900;

/**
 * A turn that is ready to be answered.
 *
 * This is what the caller gets back from the prepare step, and what the
 * finish step needs in order to check the answer.
 */
export interface PreparedTurn {
  conversationId: Id<'aiConversations'>;
  /** The message holding the assistant's answer. */
  messageId: Id<'aiMessages'>;
  /** The answer composed from the records. Always correct. */
  answer: string;
  /** How the question was read, for the interface to show as chips. */
  interpretation?: unknown;
  /** Questions worth putting back to the customer. */
  clarifications?: string[];
  /** The records the answer is about. */
  recordIds: string[];
  /** The matching listings, for the interface to render. */
  results?: PropertySummary[];
  /** How many listings matched in total. */
  total?: number;
  /** Whether a model may be called. */
  modelAllowed: boolean;
  /** Why not, when it may not. */
  modelBlockedReason?: string;
  /** The prompt to send, when a model may be called. */
  prompt?: string;
  /** The feature this turn belongs to, for the cost report. */
  feature: AiFeature;
}

/**
 * The most turns one conversation may hold.
 *
 * A thread that has grown this long is a new search rather than a
 * continuation of an old one, so a new conversation is started. This keeps a
 * single thread from growing without bound.
 */
const MAX_TURNS_PER_CONVERSATION = 24;

/**
 * Find a conversation, or start one.
 *
 * A conversation belongs to whoever started it. A caller who supplies the id
 * of somebody else's conversation gets a new one instead, because a
 * conversation is private to the person having it.
 */
async function openConversation(
  ctx: MutationCtx,
  args: {
    surface: 'customer' | 'agency';
    agencyId?: Id<'agencies'>;
    userId?: Id<'users'>;
    conversationId?: string;
    title: string;
    task?: string;
    recordIds?: string[];
  },
): Promise<Id<'aiConversations'>> {
  if (args.conversationId) {
    const existing = await ctx.db.get(args.conversationId as Id<'aiConversations'>);
    if (
      existing &&
      existing.surface === args.surface &&
      (existing.userId ?? undefined) === (args.userId ?? undefined) &&
      (existing.agencyId ?? undefined) === (args.agencyId ?? undefined)
    ) {
      const turns = await ctx.db
        .query('aiMessages')
        .withIndex('by_conversation', (q) => q.eq('conversationId', existing._id))
        .collect();

      if (turns.length < MAX_TURNS_PER_CONVERSATION) {
        return existing._id;
      }
    }
  }

  const timestamp = now();
  return ctx.db.insert('aiConversations', {
    surface: args.surface,
    agencyId: args.agencyId,
    userId: args.userId,
    title: args.title.slice(0, 120),
    task: args.task,
    recordIds: args.recordIds,
    createdAt: timestamp,
    updatedAt: timestamp,
  });
}

/**
 * Write the customer's question into the conversation.
 */
async function writeUserMessage(
  ctx: MutationCtx,
  conversationId: Id<'aiConversations'>,
  content: string,
  interpretation?: unknown,
): Promise<void> {
  await ctx.db.insert('aiMessages', {
    conversationId,
    role: 'user',
    content,
    interpretation,
    createdAt: now(),
  });
}

/**
 * Write the assistant's answer into the conversation.
 *
 * The answer is written before any model is called, so the conversation always
 * holds a true answer. A later step may replace it with a generated one that
 * passed the check.
 */
async function writeAssistantMessage(
  ctx: MutationCtx,
  conversationId: Id<'aiConversations'>,
  content: string,
  recordIds: string[],
  interpretation?: unknown,
): Promise<Id<'aiMessages'>> {
  return ctx.db.insert('aiMessages', {
    conversationId,
    role: 'assistant',
    content,
    interpretation,
    recordIds,
    wasGenerated: false,
    wasGrounded: true,
    createdAt: now(),
  });
}

/**
 * The vocabulary the search parser is allowed to match against.
 *
 * The areas and cities come from the listings that are actually published,
 * so the parser can never filter on a place no listing uses.
 */
async function buildVocabulary(ctx: Ctx): Promise<{
  areas: string[];
  cities: string[];
}> {
  const published = await ctx.db
    .query('properties')
    .withIndex('by_status', (q) => q.eq('status', 'published'))
    .collect();

  const areas = new Set<string>();
  const cities = new Set<string>();

  for (const property of published) {
    if (property.area) areas.add(property.area);
    if (property.city) cities.add(property.city);
  }

  return { areas: [...areas], cities: [...cities] };
}

/**
 * Reduce a listing document to the shape the interface renders.
 */
function toSummary(property: PropertyDoc): PropertySummary {
  return {
    _id: property._id,
    slug: property.slug,
    reference: property.reference,
    title: property.title,
    description: property.description,
    propertyType: property.propertyType,
    transactionType: property.transactionType,
    status: property.status,
    price: property.price,
    rentAmount: property.rentAmount,
    currency: property.currency,
    paymentPeriod: property.paymentPeriod,
    negotiability: property.negotiability,
    bedrooms: property.bedrooms,
    bathrooms: property.bathrooms,
    sizeSqm: property.sizeSqm,
    plotSizeSqm: property.plotSizeSqm,
    parkingSpaces: property.parkingSpaces,
    furnishing: property.furnishing,
    district: property.district,
    city: property.city,
    area: property.area,
    address: property.address,
    latitude: property.latitude,
    longitude: property.longitude,
    availabilityStatus: property.availabilityStatus,
    availableFrom: property.availableFrom,
    landlord: property.landlord,
    amenities: property.amenities,
    imageUrls: property.imageUrls,
    videoUrls: property.videoUrls,
    viewCount: property.viewCount,
    inquiryCount: property.inquiryCount,
    favoriteCount: property.favoriteCount,
    isFeatured: property.isFeatured,
    isVerified: property.isVerified,
    verificationStatus: property.verificationStatus,
    isArchived: property.isArchived,
    publishedAt: property.publishedAt,
    expiresAt: property.expiresAt,
    createdAt: property.createdAt,
    updatedAt: property.updatedAt,
    agencyId: property.agencyId,
    agentId: property.agentId,
  };
}

/**
 * Whether a model may be called for this turn.
 *
 * The budget is checked before the call, and the check happens here so the
 * caller learns straight away that the platform will answer from the records
 * alone.
 */
async function prepareModelCall(
  ctx: Ctx,
  agencyId: Id<'agencies'> | undefined,
  feature: AiFeature,
  system: string,
  prompt: string,
): Promise<{ allowed: boolean; reason?: string }> {
  return checkModelCallAllowed(ctx, agencyId, feature, system, prompt, MAX_OUTPUT_TOKENS);
}

/* -------------------------------------------------------------------------- */
/* The customer assistant                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Ask the customer assistant a question in your own words.
 *
 * The question is read against the published listings, the matching listings
 * are found, and the answer is composed from what they actually say.
 */
export const prepareCustomerSearch = mutation({
  args: {
    token: v.optional(v.string()),
    query: v.string(),
    conversationId: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args): Promise<PreparedTurn> => {
    const question = args.query.trim().slice(0, 500);
    const user = await getOptionalUser(ctx, args.token);
    const limit = Math.min(Math.max(args.limit ?? 6, 1), 12);

    const vocabulary = await buildVocabulary(ctx);
    const intent = parseSearchIntent(question, vocabulary);

    const candidates = await ctx.db
      .query('properties')
      .withIndex('by_status', (q) => q.eq('status', 'published'))
      .collect();

    const published = candidates.filter((property) => !property.isArchived);

    const matched = filterProperties(published as unknown as Property[], intent.filters as never);

    const records = matched.slice(0, limit) as unknown as Property[];
    const total = matched.length;

    const answer = composeSearchAnswer(intent, records, total).text;

    const conversationId = await openConversation(ctx, {
      surface: 'customer',
      userId: user?._id,
      conversationId: args.conversationId,
      title: question,
      task: 'customer-search',
      recordIds: records.map((record) => record._id),
    });

    await writeUserMessage(ctx, conversationId, question, intent.interpretation);
    const messageId = await writeAssistantMessage(
      ctx,
      conversationId,
      answer,
      records.map((record) => record._id),
      intent.interpretation,
    );

    await ctx.db.patch(conversationId, { updatedAt: now() });

    const prompt = buildSearchPrompt(intent, records, total);
    const model = await prepareModelCall(ctx, undefined, 'customer-search', SYSTEM_PROMPT, prompt);

    return {
      conversationId,
      messageId,
      answer,
      interpretation: intent.interpretation,
      clarifications: intent.clarifications.map((clarification) => clarification.question),
      recordIds: records.map((record) => record._id),
      results: (matched.slice(0, limit) as unknown as PropertyDoc[]).map(toSummary),
      total,
      modelAllowed: model.allowed,
      modelBlockedReason: model.reason,
      prompt: model.allowed ? prompt : undefined,
      feature: 'customer-search',
    };
  },
});

/**
 * Build the prompt for a search answer.
 *
 * The records are given to the model as a factual digest. The model is asked
 * to write about those records and about nothing else.
 */
function buildSearchPrompt(
  intent: SearchIntent,
  records: readonly Property[],
  total: number,
): string {
  const digest = records
    .map((record) => {
      const parts: string[] = [`Title: ${record.title}`];
      const place = [record.area, record.city, record.district].filter(Boolean).join(', ');
      if (place) parts.push(`Location: ${place}`);
      if (record.price !== undefined) {
        parts.push(`Asking price: ${record.currency} ${record.price.toLocaleString('en-UG')}`);
      }
      if (record.rentAmount !== undefined) {
        const period = record.paymentPeriod ? ` per ${record.paymentPeriod}` : '';
        parts.push(
          `Rent: ${record.currency} ${record.rentAmount.toLocaleString('en-UG')}${period}`,
        );
      }
      parts.push(`Type: ${record.propertyType}`);
      parts.push(`Rooms: ${record.bedrooms} bedrooms, ${record.bathrooms} bathrooms`);
      if (record.sizeSqm !== undefined) parts.push(`Size: ${record.sizeSqm} m²`);
      parts.push(`Availability: ${record.availabilityStatus}`);
      parts.push(`Amenities: ${record.amenities.join(', ') || 'none listed'}`);
      return parts.join('\n');
    })
    .join('\n\n');

  const understood = intent.summary.length > 0 ? intent.summary.join('; ') : 'nothing specific';

  return [
    `The customer asked: "${intent.interpretation.location ?? 'anywhere in Uganda'} — ${understood}".`,
    total === 0
      ? 'No listings matched. Explain that plainly and suggest what they could change.'
      : `${total} listing(s) matched. Here are the first ${records.length}:\n\n${digest}`,
    'Write a short reply to the customer. Name the listings by title and give the figures exactly as they appear above.',
  ].join('\n\n');
}

/**
 * Ask about a listing and arrange a viewing.
 *
 * The assistant cannot book a viewing itself. A viewing needs a time, an
 * agent and the customer's entitlement to the address, and none of those are
 * the assistant's to decide. What it can do is start the conversation: an
 * enquiry is written with what the customer was looking for, and the agent
 * arranges the viewing from there.
 *
 * The enquiry says plainly that it came from the assistant and what the
 * customer was looking for, so the agent is not left guessing why they have
 * been contacted about a listing.
 */
export const requestViewing = mutation({
  args: {
    token: v.optional(v.string()),
    propertyId: v.id('properties'),
    input: v.any(),
    context: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const property = await ctx.db.get(args.propertyId);
    if (!property || property.status !== 'published' || property.isArchived) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That listing is no longer available.',
      });
    }

    const user = await getOptionalUser(ctx, args.token);
    const raw = (args.input ?? {}) as {
      name?: string;
      email?: string;
      phone?: string;
      message?: string;
      contactPreference?: 'phone' | 'email' | 'whatsapp';
    };

    const name = user?.fullName ?? raw.name;
    const email = user?.email ?? raw.email;
    const phone = user?.phone ?? raw.phone;

    if (!name || !email) {
      throw new ConvexError({
        code: 'validation-failed',
        message: 'We need a name and an email address before an agent can arrange a viewing.',
      });
    }

    const said = (raw.message ?? '').trim();
    const message =
      said.length >= 10
        ? `${said}\n\nI found this through the assistant${args.context ? ` while looking for ${args.context}` : ''}.`
        : `I would like to arrange a viewing of "${property.title}"${args.context ? `. I found it through the assistant while looking for ${args.context}` : ''}.`;

    const inquiryId = await ctx.db.insert('inquiries', {
      propertyId: property._id,
      agencyId: property.agencyId,
      agentId: property.agentId,
      userId: user?._id,
      guestName: name,
      guestPhone: phone,
      guestEmail: email,
      message,
      contactPreference: raw.contactPreference ?? 'phone',
      isRead: false,
      isResolved: false,
      createdAt: now(),
      updatedAt: now(),
    });

    // The enquiry has to behave exactly like one made through the form: the
    // counter moves, and the agent who owns the listing is told. An enquiry
    // that nobody was told about would be the same as no enquiry at all.
    await ctx.db.patch(property._id, { inquiryCount: property.inquiryCount + 1 });

    await ctx.db.insert('notifications', {
      userId: property.agentId,
      agencyId: property.agencyId,
      type: 'inquiry',
      title: 'New enquiry received',
      body: `${name} would like to arrange a viewing of "${property.title}".`,
      href: `/dashboard/inquiries/${inquiryId}`,
      isRead: false,
      createdAt: now(),
    });

    return inquiryId;
  },
});

/**
 * Compare two or three listings.
 */
export const compareListings = query({
  args: {
    token: v.optional(v.string()),
    propertyIds: v.array(v.id('properties')),
  },
  handler: async (ctx, args) => {
    const records: PropertyDoc[] = [];

    for (const id of args.propertyIds.slice(0, 3)) {
      const property = await ctx.db.get(id);
      if (!property || property.status !== 'published' || property.isArchived) continue;
      records.push(property);
    }

    return {
      answer: composeComparisonAnswer(records as unknown as Property[]),
      results: records.map(toSummary),
    };
  },
});

/* -------------------------------------------------------------------------- */
/* The agency assistant                                                        */
/* -------------------------------------------------------------------------- */

/** The jobs the agency assistant can do. */
export const AGENCY_TASKS = [
  'property-description',
  'lead-qualification',
  'follow-up-suggestions',
  'report-summary',
  'analytics-query',
  'support-assistance',
] as const;

/**
 * Ask the agency assistant to do something.
 *
 * Every task reads the agency's own records and answers from them. Nothing
 * is asked of a customer and nothing is said to one.
 */
export const prepareAgencyTask = mutation({
  args: {
    token: v.optional(v.string()),
    agencyId: v.id('agencies'),
    task: v.string(),
    payload: v.optional(v.any()),
    conversationId: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<PreparedTurn> => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'ai:use');

    const task = AGENCY_TASKS.find((candidate) => candidate === args.task);
    if (!task) {
      throw new Error(`Unknown task: ${args.task}`);
    }

    const built = await buildAgencyTask(ctx, args.agencyId, task, args.payload ?? {});
    const feature = task as AiFeature;

    const conversationId = await openConversation(ctx, {
      surface: 'agency',
      agencyId: args.agencyId,
      userId: user._id,
      conversationId: args.conversationId,
      title: built.title,
      task,
      recordIds: built.recordIds,
    });

    await writeUserMessage(ctx, conversationId, built.question, built.interpretation);
    const messageId = await writeAssistantMessage(
      ctx,
      conversationId,
      built.answer,
      built.recordIds,
      built.interpretation,
    );

    await ctx.db.patch(conversationId, { updatedAt: now() });

    const model = await prepareModelCall(ctx, args.agencyId, feature, SYSTEM_PROMPT, built.prompt);

    return {
      conversationId,
      messageId,
      answer: built.answer,
      interpretation: built.interpretation,
      recordIds: built.recordIds,
      modelAllowed: model.allowed,
      modelBlockedReason: model.reason,
      prompt: model.allowed ? built.prompt : undefined,
      feature,
    };
  },
});

/** What an agency task produced. */
interface AgencyTaskResult {
  title: string;
  question: string;
  answer: string;
  prompt: string;
  recordIds: string[];
  interpretation?: unknown;
}

/**
 * Build the answer for one agency task.
 *
 * Each branch reads the records it needs and hands them to the shared rule
 * that knows how to talk about them.
 */
async function buildAgencyTask(
  ctx: Ctx,
  agencyId: Id<'agencies'>,
  task: (typeof AGENCY_TASKS)[number],
  payload: Record<string, unknown>,
): Promise<AgencyTaskResult> {
  switch (task) {
    case 'property-description':
      return buildPropertyDescriptionTask(ctx, agencyId, payload);
    case 'lead-qualification':
      return buildLeadQualificationTask(ctx, agencyId, payload);
    case 'follow-up-suggestions':
      return buildFollowUpTask(ctx, agencyId);
    case 'report-summary':
      return buildReportSummaryTask(ctx, agencyId, payload);
    case 'analytics-query':
      return buildAnalyticsTask(ctx, agencyId, payload);
    case 'support-assistance':
      return buildSupportTask(ctx, agencyId, payload);
  }
}

/**
 * Write a description for one of the agency's listings.
 */
async function buildPropertyDescriptionTask(
  ctx: Ctx,
  agencyId: Id<'agencies'>,
  payload: Record<string, unknown>,
): Promise<AgencyTaskResult> {
  const propertyId = payload['propertyId'];
  if (typeof propertyId !== 'string') {
    throw new Error('A property is needed to write a description.');
  }

  const property = await ctx.db.get(propertyId as Id<'properties'>);
  if (!property || property.agencyId !== agencyId) {
    throw new Error('That listing does not belong to your agency.');
  }

  const draft = composePropertyDescription(property as unknown as Property);
  const facts = draft.facts.join('\n');

  const prompt = [
    `Write the description for this listing.`,
    '',
    facts,
    '',
    'Write two or three sentences a customer would want to read. Use only the facts above.',
    'Do not add a selling point that is not in the facts, and do not describe the surroundings.',
  ].join('\n');

  return {
    title: `Description for ${property.title}`,
    question: `Write a description for ${property.title}`,
    answer: draft.text,
    prompt,
    recordIds: [property._id],
    interpretation: { propertyId: property._id, facts: draft.facts },
  };
}

/**
 * Score a lead and say what to do about it.
 */
async function buildLeadQualificationTask(
  ctx: Ctx,
  agencyId: Id<'agencies'>,
  payload: Record<string, unknown>,
): Promise<AgencyTaskResult> {
  const customerId = payload['customerId'];
  if (typeof customerId !== 'string') {
    throw new Error('A customer is needed to qualify a lead.');
  }

  const customer = await ctx.db.get(customerId as Id<'customers'>);
  if (!customer || customer.agencyId !== agencyId) {
    throw new Error('That customer does not belong to your agency.');
  }

  const inquiries = await ctx.db
    .query('inquiries')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();

  const customerInquiries = inquiries.filter(
    (inquiry) => customer.userId !== undefined && inquiry.userId === customer.userId,
  );

  const bookings = await ctx.db
    .query('viewingBookings')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();

  const customerViewings = bookings.filter(
    (booking) =>
      booking.userId !== undefined &&
      customer.userId !== undefined &&
      booking.userId === customer.userId,
  );

  const published = await ctx.db
    .query('properties')
    .withIndex('by_agency_status', (q) => q.eq('agencyId', agencyId).eq('status', 'published'))
    .collect();

  const qualification = qualifyLead({
    customer: customer as never,
    inquiries: customerInquiries as never,
    viewings: customerViewings as never,
    publishedListings: published.length,
    now: now(),
  });

  const answer = composeLeadQualification(qualification);

  const prompt = [
    'Write a short note for the agent about this lead.',
    '',
    `Score: ${qualification.score}/100 (${qualification.band})`,
    `Supported by:\n${qualification.reasons.map((reason) => `- ${reason}`).join('\n')}`,
    `Missing:\n${qualification.gaps.map((gap) => `- ${gap}`).join('\n')}`,
    `Next steps:\n${qualification.nextSteps.map((step) => `- ${step}`).join('\n')}`,
    '',
    'Rewrite that as three or four sentences for an agent. Keep every fact as it is.',
  ].join('\n');

  return {
    title: `Lead review: ${customer.fullName}`,
    question: `Qualify the lead ${customer.fullName}`,
    answer,
    prompt,
    recordIds: [customer._id],
    interpretation: qualification,
  };
}

/**
 * Say what the agency should follow up.
 */
async function buildFollowUpTask(ctx: Ctx, agencyId: Id<'agencies'>): Promise<AgencyTaskResult> {
  const timestamp = now();
  const day = 24 * 60 * 60 * 1000;

  const followUps = await ctx.db
    .query('viewingFollowUps')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();

  const pendingFollowUps = followUps.filter((followUp) => followUp.status === 'pending');

  const bookings = await ctx.db
    .query('viewingBookings')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();

  const bookingById = new Map(bookings.map((booking) => [booking._id, booking]));
  const properties = await ctx.db
    .query('properties')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();
  const propertyById = new Map(properties.map((property) => [property._id, property]));

  const viewingsAwaitingFeedback = pendingFollowUps
    .map((followUp) => {
      const booking = bookingById.get(followUp.bookingId);
      if (!booking) return undefined;
      const property = propertyById.get(booking.propertyId);
      return {
        id: followUp._id as string,
        propertyTitle: property?.title ?? 'the property',
        scheduledFor: booking.scheduledFor,
      };
    })
    .filter(
      (entry): entry is { id: string; propertyTitle: string; scheduledFor: number } =>
        entry !== undefined,
    );

  const inquiries = await ctx.db
    .query('inquiries')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();
  const openEnquiries = inquiries.filter((inquiry) => !inquiry.isResolved);

  const invoices = await ctx.db
    .query('rentInvoices')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();
  const rentDue = invoices
    .filter(
      (invoice) =>
        invoice.status !== 'paid' &&
        invoice.status !== 'void' &&
        invoice.dueDate >= timestamp &&
        invoice.dueDate <= timestamp + 7 * day,
    )
    .map((invoice) => ({
      id: invoice._id,
      label: invoice.invoiceNumber,
      dueAt: invoice.dueDate,
      amount: invoice.amount,
    }));

  const leases = await ctx.db
    .query('leases')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();
  const leasesEnding = leases
    .filter(
      (lease) =>
        lease.status === 'active' &&
        lease.endDate >= timestamp &&
        lease.endDate <= timestamp + 60 * day,
    )
    .map((lease) => ({
      id: lease._id,
      label: propertyById.get(lease.propertyId)?.title ?? 'the property',
      endsAt: lease.endDate,
    }));

  const payments = await ctx.db
    .query('payments')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();
  const unconfirmedPayments = payments
    .filter((payment) => payment.status === 'pending')
    .map((payment) => ({
      id: payment._id,
      label: payment.reference ?? payment.method,
      amount: payment.amount,
    }));

  const subscriptions = await ctx.db
    .query('subscriptions')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();
  const subscriptionsRenewing = subscriptions
    .filter(
      (subscription) =>
        subscription.status === 'active' &&
        subscription.currentPeriodEnd >= timestamp &&
        subscription.currentPeriodEnd <= timestamp + 30 * day,
    )
    .map((subscription) => ({
      id: subscription._id,
      label: subscription.planName,
      renewsAt: subscription.currentPeriodEnd,
    }));

  const suggestions = suggestFollowUps({
    viewingsAwaitingFeedback,
    openEnquiries,
    rentDue,
    leasesEnding,
    unconfirmedPayments,
    subscriptionsRenewing,
    now: timestamp,
  });

  const answer = [
    `There ${suggestions.length === 1 ? 'is' : 'are'} ${suggestions.length} thing${suggestions.length === 1 ? '' : 's'} to follow up.`,
    '',
    ...suggestions.map(
      (suggestion) => `- [${suggestion.priority}] ${suggestion.subject} — ${suggestion.detail}`,
    ),
  ].join('\n');

  const prompt = [
    'Write a short list for the agency about what needs following up.',
    '',
    suggestions
      .map(
        (suggestion) => `- (${suggestion.priority}) ${suggestion.subject} — ${suggestion.detail}`,
      )
      .join('\n'),
    '',
    'Rewrite that as a short paragraph for the agency. Keep every figure as it is.',
  ].join('\n');

  return {
    title: 'Follow-ups',
    question: 'What needs following up?',
    answer,
    prompt,
    recordIds: suggestions.map((suggestion) => suggestion.recordId),
    interpretation: suggestions,
  };
}

/**
 * Summarise how the agency is doing.
 */
async function buildReportSummaryTask(
  ctx: Ctx,
  agencyId: Id<'agencies'>,
  payload: Record<string, unknown>,
): Promise<AgencyTaskResult> {
  const timestamp = now();
  const days = typeof payload['days'] === 'number' ? Math.max(1, payload['days']) : 30;
  const since = timestamp - days * 24 * 60 * 60 * 1000;

  const properties = await ctx.db
    .query('properties')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();

  const inquiries = await ctx.db
    .query('inquiries')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();
  const periodInquiries = inquiries.filter((inquiry) => inquiry.createdAt >= since);

  const bookings = await ctx.db
    .query('viewingBookings')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();
  const periodBookings = bookings.filter((booking) => booking.scheduledFor >= since);

  const invoices = await ctx.db
    .query('rentInvoices')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();
  const periodInvoices = invoices.filter((invoice) => invoice.periodStart >= since);
  const collected = periodInvoices.reduce((total, invoice) => total + invoice.amountPaid, 0);
  const arrears = invoices
    .filter((invoice) => invoice.status === 'overdue')
    .reduce((total, invoice) => total + invoice.balance, 0);

  const published = properties.filter(
    (property) => property.status === 'published' && !property.isArchived,
  );

  const metrics = [
    { label: 'Published listings', value: String(published.length) },
    { label: 'Enquiries', value: String(periodInquiries.length) },
    { label: 'Viewings booked', value: String(periodBookings.length) },
    { label: 'Rent collected', value: `UGX ${collected.toLocaleString('en-UG')}` },
    { label: 'Rent in arrears', value: `UGX ${arrears.toLocaleString('en-UG')}` },
  ];

  const highlights: string[] = [];
  if (periodInquiries.length > 0) {
    highlights.push(`${periodInquiries.length} enquiries came in over the last ${days} days.`);
  }
  if (published.length > 0) {
    highlights.push(
      `${published.length} listings are published and looking for tenants or buyers.`,
    );
  }

  const concerns: string[] = [];
  if (arrears > 0) {
    concerns.push(`UGX ${arrears.toLocaleString('en-UG')} of rent is overdue.`);
  }
  const unanswered = inquiries.filter((inquiry) => !inquiry.isResolved).length;
  if (unanswered > 0) {
    concerns.push(`${unanswered} enquiries have not been answered.`);
  }

  const answer = composeReportSummary({
    periodLabel: `the last ${days} days`,
    metrics,
    highlights,
    concerns,
  });

  const prompt = [
    `Summarise how the agency has done over the last ${days} days.`,
    '',
    metrics.map((metric) => `- ${metric.label}: ${metric.value}`).join('\n'),
    '',
    'Write a short paragraph for the agency owner. Use only these figures.',
  ].join('\n');

  return {
    title: 'Period summary',
    question: `How has the agency done over the last ${days} days?`,
    answer,
    prompt,
    recordIds: [],
    interpretation: { metrics, highlights, concerns },
  };
}

/**
 * Answer a question about the agency's figures.
 *
 * The question is read first, then the figure is computed from the records.
 * The wording comes after the arithmetic, never before it.
 */
async function buildAnalyticsTask(
  ctx: Ctx,
  agencyId: Id<'agencies'>,
  payload: Record<string, unknown>,
): Promise<AgencyTaskResult> {
  const question = typeof payload['question'] === 'string' ? payload['question'] : '';
  if (!question.trim()) {
    throw new Error('A question is needed.');
  }

  const intent = parseAnalyticsIntent(question);
  const timestamp = now();
  const days =
    intent.period === 'all'
      ? undefined
      : intent.period === 'today'
        ? 1
        : intent.period === 'week'
          ? 7
          : intent.period === 'month'
            ? 30
            : intent.period === 'quarter'
              ? 91
              : 365;
  const since = days === undefined ? 0 : timestamp - days * 24 * 60 * 60 * 1000;

  const properties = await ctx.db
    .query('properties')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();
  const scoped = intent.district
    ? properties.filter((property) => property.district === intent.district)
    : properties;

  const inquiries = await ctx.db
    .query('inquiries')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();
  const scopedInquiries = inquiries.filter((inquiry) => inquiry.createdAt >= since);

  const bookings = await ctx.db
    .query('viewingBookings')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();
  const scopedBookings = bookings.filter((booking) => booking.scheduledFor >= since);

  const invoices = await ctx.db
    .query('rentInvoices')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();
  const scopedInvoices = invoices.filter((invoice) => invoice.periodStart >= since);

  const published = scoped.filter(
    (property) => property.status === 'published' && !property.isArchived,
  );
  const rentals = published.filter((property) => property.rentAmount !== undefined);
  const sales = published.filter((property) => property.price !== undefined);

  const averageRent =
    rentals.length > 0
      ? Math.round(
          rentals.reduce((total, property) => total + (property.rentAmount ?? 0), 0) /
            rentals.length,
        )
      : 0;
  const averagePrice =
    sales.length > 0
      ? Math.round(
          sales.reduce((total, property) => total + (property.price ?? 0), 0) / sales.length,
        )
      : 0;
  const portfolioValue = published.reduce(
    (total, property) => total + (property.price ?? property.rentAmount ?? 0),
    0,
  );
  const collected = scopedInvoices.reduce((total, invoice) => total + invoice.amountPaid, 0);
  const arrears = invoices
    .filter((invoice) => invoice.status === 'overdue')
    .reduce((total, invoice) => total + invoice.balance, 0);

  const areaCounts = new Map<string, number>();
  for (const property of published) {
    const key = property.area ?? property.district;
    areaCounts.set(key, (areaCounts.get(key) ?? 0) + 1);
  }
  const topAreas = [...areaCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([area, count]) => `${area}: ${count} listing${count === 1 ? '' : 's'}`);

  let value = 'No figure to report.';
  let detail: string[] = [];

  switch (intent.metric) {
    case 'inquiry-count':
      value = `${scopedInquiries.length}`;
      break;
    case 'listing-count':
      value = `${published.length}`;
      break;
    case 'viewing-count':
      value = `${scopedBookings.length}`;
      break;
    case 'average-rent':
      value =
        rentals.length > 0
          ? `UGX ${averageRent.toLocaleString('en-UG')} a month`
          : 'No published rentals';
      break;
    case 'average-price':
      value =
        sales.length > 0
          ? `UGX ${averagePrice.toLocaleString('en-UG')}`
          : 'No published sale prices';
      break;
    case 'total-portfolio-value':
      value = `UGX ${portfolioValue.toLocaleString('en-UG')}`;
      break;
    case 'rent-collected':
      value = `UGX ${collected.toLocaleString('en-UG')}`;
      break;
    case 'rent-arrears':
      value = `UGX ${arrears.toLocaleString('en-UG')}`;
      break;
    case 'occupancy': {
      const active = scoped.filter((property) => property.availabilityStatus === 'occupied').length;
      value =
        published.length > 0
          ? `${Math.round((active / published.length) * 100)}%`
          : 'No published listings';
      break;
    }
    case 'lead-pipeline': {
      const customers = await ctx.db
        .query('customers')
        .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
        .collect();
      const stages = new Map<string, number>();
      for (const customer of customers) {
        const stage = customer.stage ?? 'unclassified';
        stages.set(stage, (stages.get(stage) ?? 0) + 1);
      }
      value = `${customers.length} customer${customers.length === 1 ? '' : 's'}`;
      detail = [...stages.entries()].map(([stage, count]) => `${stage}: ${count}`);
      break;
    }
    case 'top-areas':
      value = topAreas.length > 0 ? (topAreas[0] ?? '') : 'No published listings';
      detail = topAreas.slice(1);
      break;
    default:
      break;
  }

  const answer = composeAnalyticsAnswer(intent, { value, detail });

  const prompt = [
    `The agency asked: "${question}".`,
    '',
    `The figure is: ${value}.`,
    detail.length > 0 ? `Supporting detail:\n${detail.map((line) => `- ${line}`).join('\n')}` : '',
    '',
    'Write one or two sentences for the agency. Use the figure exactly as given.',
  ]
    .filter(Boolean)
    .join('\n\n');

  return {
    title: question,
    question,
    answer,
    prompt,
    recordIds: [],
    interpretation: intent,
  };
}

/**
 * Answer a support question from the platform's own policies.
 */
async function buildSupportTask(
  ctx: Ctx,
  agencyId: Id<'agencies'>,
  payload: Record<string, unknown>,
): Promise<AgencyTaskResult> {
  void ctx;
  void agencyId;

  const question = typeof payload['question'] === 'string' ? payload['question'] : '';
  if (!question.trim()) {
    throw new Error('A question is needed.');
  }

  const policies = SUPPORT_POLICIES;
  const answer = composeSupportAnswer(question, { policies });

  const prompt = [
    `A customer asked: "${question}".`,
    '',
    policies.map((policy) => `Q: ${policy.question}\nA: ${policy.answer}`).join('\n\n'),
    '',
    'Answer the customer using only the policy text above. If it does not cover the question, say so.',
  ].join('\n\n');

  return {
    title: question,
    question,
    answer,
    prompt,
    recordIds: [],
    interpretation: { question },
  };
}

/**
 * The platform's own answers.
 *
 * These are the policies the support team works to. They are written here
 * rather than read from a table so that the assistant and the human team
 * answer from the same words.
 */
const SUPPORT_POLICIES = [
  {
    question: 'How do I book a viewing?',
    answer:
      'Viewings are booked through the listing page. Pick a time that suits you from the agent’s availability and pay for a viewing pass; the pass gives you the credits for the visit.',
  },
  {
    question: 'What does a viewing pass cost?',
    answer:
      'Viewing passes are sold in packages of three, five and ten properties, and the price depends on the package you choose. The cost is shown before you pay anything.',
  },
  {
    question: 'How do I pay rent?',
    answer:
      'Rent is paid through the platform by mobile money, bank transfer or card. The agency’s account details are on the invoice, and the money is recorded against your lease as soon as it arrives.',
  },
  {
    question: 'My landlord wants to raise my rent. What can I do?',
    answer:
      'A rent increase has to be agreed with the landlord and recorded on your lease before it takes effect. If you have not been told in writing, contact the agency and ask them to confirm the new amount and the date it starts.',
  },
  {
    question: 'How do I report a problem with a listing?',
    answer:
      'Send the agency a message from the listing page with the reference number. If the listing is misleading, report it through the support page and the platform will look at it.',
  },
  {
    question: 'Can I list my property?',
    answer:
      'Yes. Register as an agency, add your listings and publish them. Listing a property is free, and you only pay when a deal completes.',
  },
] as const;

/* -------------------------------------------------------------------------- */
/* The model call                                                              */
/* -------------------------------------------------------------------------- */

/**
 * Make the model call.
 *
 * This runs on the server. The key is read from the environment here and
 * never travels in an argument, so no caller can redirect the call or borrow
 * the deployment’s credentials.
 */
export const completeModel = action({
  args: {
    /** The turn this call belongs to. The agency is read from it on the server. */
    conversationId: v.id('aiConversations'),
    system: v.string(),
    prompt: v.string(),
    feature: v.string(),
    maxOutputTokens: v.optional(v.number()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const feature = (
      AGENCY_TASKS.includes(args.feature as never) ? args.feature : 'customer-search'
    ) as AiFeature;

    // The caller is identified and the allowance is measured before the model
    // is called. Both happen on the server, in a function the browser cannot
    // reach, so a call that the allowance does not cover is refused here
    // rather than explained afterwards.
    const decision = (await ctx.runQuery(authorizeModelCallRef, {
      token: args.token,
      conversationId: args.conversationId,
      system: args.system,
      prompt: args.prompt,
      feature,
      maxOutputTokens: args.maxOutputTokens ?? MAX_OUTPUT_TOKENS,
    })) as { allowed: boolean; reason?: string };

    if (!decision.allowed) {
      throw new ConvexError({
        code: 'forbidden',
        message: decision.reason ?? 'The model may not be called for this turn.',
      });
    }

    const completion = await callModel({
      system: args.system,
      prompt: args.prompt,
      feature,
      maxOutputTokens: args.maxOutputTokens ?? MAX_OUTPUT_TOKENS,
    });

    // What the call cost is worked out from what the provider reported and
    // written down by the server. The caller does not get to say what it was.
    const usageId = await ctx.runMutation(recordModelUsageRef, {
      token: args.token,
      conversationId: args.conversationId,
      feature,
      provider: completion.provider,
      model: completion.model,
      inputTokens: completion.usage.inputTokens,
      outputTokens: completion.usage.outputTokens,
      costUsd: completion.costUsd,
      wasLive: completion.live,
    });

    return {
      text: completion.text,
      provider: completion.provider,
      model: completion.model,
      inputTokens: completion.usage.inputTokens,
      outputTokens: completion.usage.outputTokens,
      costUsd: completion.costUsd,
      live: completion.live,
      usageId,
    };
  },
});

/* -------------------------------------------------------------------------- */
/* Finishing a turn                                                            */
/* -------------------------------------------------------------------------- */

/**
 * Finish a turn: check the generated answer and record what it cost.
 *
 * The check is the point of the whole arrangement. A generated answer that
 * states a price, a room count, a place or an availability the records do not
 * support is discarded, the deterministic answer stands, and the failure is
 * recorded so that it can be looked at.
 */
export const finishTurn = mutation({
  args: {
    token: v.optional(v.string()),
    conversationId: v.id('aiConversations'),
    messageId: v.id('aiMessages'),
    text: v.optional(v.string()),
    provider: v.optional(v.string()),
    model: v.optional(v.string()),
    /** The usage row the server wrote when the call was made. */
    usageId: v.optional(v.id('aiUsage')),
  },
  handler: async (ctx, args) => {
    const conversation = await ctx.db.get(args.conversationId);
    if (!conversation) {
      throw new Error('That conversation does not exist.');
    }

    // The check belongs to the person who asked the question. A conversation
    // that belongs to nobody is a capability — the visitor who holds the id
    // may continue it.
    const userId = await conversationUser(ctx, args.token, conversation);

    const message = await ctx.db.get(args.messageId);
    if (!message || message.conversationId !== args.conversationId) {
      throw new Error('That message does not exist.');
    }

    const recordIds = message.recordIds ?? [];

    // The records are read again here, so the check is against what is on
    // file now rather than what was on file when the question was asked.
    const records: PropertyDoc[] = [];
    for (const id of recordIds) {
      const property = await ctx.db.get(id as Id<'properties'>);
      if (property) records.push(property);
    }

    let content = message.content;
    let wasGrounded = true;
    let issues: string[] = [];

    const generated = args.text?.trim();

    if (generated) {
      const vocabulary = await buildVocabulary(ctx);
      const grounding = buildGrounding(records as unknown as Property[], [], vocabulary);
      const verdict = verifyGroundedText(generated, grounding);

      if (verdict.grounded) {
        content = generated;
        await ctx.db.patch(args.messageId, {
          content,
          wasGenerated: true,
          wasGrounded: true,
        });
      } else {
        wasGrounded = false;
        issues = [
          ...verdict.unsupportedPrices.map((figure) => `unsupported price ${figure}`),
          ...verdict.unsupportedRoomCounts.map((count) => `unsupported room count ${count}`),
          ...verdict.unsupportedSizes.map((size) => `unsupported size ${size}`),
          ...verdict.unsupportedPlaces.map((place) => `unsupported place ${place}`),
          ...verdict.unsupportedAvailability.map((status) => `unsupported availability ${status}`),
        ];
        await ctx.db.patch(args.messageId, {
          wasGenerated: false,
          wasGrounded: false,
          groundingIssues: issues,
        });
      }
    }

    // The cost of the call was worked out and written down by the server when
    // the call was made. What is left to record is whether the answer held
    // up, and that is all this step adds.
    if (args.usageId) {
      const usage = await ctx.db.get(args.usageId);

      if (usage && usage.userId === userId) {
        await ctx.db.patch(args.usageId, { wasGrounded });
      }
    }

    return { content, wasGrounded, issues };
  },
});

/* -------------------------------------------------------------------------- */
/* Reading a conversation                                                      */
/* -------------------------------------------------------------------------- */

/**
 * The messages in a conversation.
 *
 * A caller only sees their own conversations.
 */
export const listConversation = query({
  args: {
    token: v.optional(v.string()),
    conversationId: v.id('aiConversations'),
  },
  handler: async (ctx, args) => {
    const user = await getOptionalUser(ctx, args.token);
    const conversation = await ctx.db.get(args.conversationId);

    if (!conversation) return [];

    const ownsConversation =
      (conversation.userId !== undefined && conversation.userId === user?._id) ||
      (conversation.userId === undefined && user === null);

    if (!ownsConversation) {
      throw new Error('That conversation does not belong to you.');
    }

    return ctx.db
      .query('aiMessages')
      .withIndex('by_conversation', (q) => q.eq('conversationId', args.conversationId))
      .collect();
  },
});
