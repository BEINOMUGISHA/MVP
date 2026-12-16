import { ConvexError, v } from 'convex/values';

import type { AgentEnquiry } from '@webinfo-net/shared/catalogue';
import { createInquirySchema, publicInquirySchema } from '@webinfo-net/validation';

import { getOptionalUser, now, requireAgencyAccess, requireUser } from './lib/auth';
import { normalizeEmail } from './lib/crypto';
import { assertPublicWriteAllowed, recordPublicWrite } from './lib/publicLimit';
import { landlordOfProperty, notifyLandlordOfInterest } from './lib/interests';
import { mutation, query, type Doc, type QueryCtx } from './lib/types';

/**
 * An enquiry sent without an account.
 *
 * The public site must never put a login wall in front of an enquiry — a
 * visitor who wants to know about a property should be able to ask without
 * registering. The agent's contact details are taken from the form instead.
 */
export const createPublicInquiry = mutation({
  args: {
    token: v.optional(v.string()),
    propertyId: v.id('properties'),
    input: v.any(),
    ipAddress: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const input = publicInquirySchema.parse({
      ...args.input,
      propertyId: args.propertyId,
    });

    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new Error('Listing not found');
    }
    if (property.status !== 'published') {
      throw new Error('This listing is not available for enquiries.');
    }

    // The enquiry is open to anybody, so it is counted. The email address
    // is the identity it is counted against, and the address the request
    // came from is the second counter beside it.
    const identifier = normalizeEmail(input.email);

    await assertPublicWriteAllowed(ctx, {
      kind: 'inquiry',
      identifier,
      ipAddress: args.ipAddress,
    });

    const timestamp = now();
    const inquiryId = await ctx.db.insert('inquiries', {
      propertyId: property._id,
      agencyId: property.agencyId,
      agentId: property.agentId,
      guestName: input.name,
      guestPhone: input.phone,
      guestEmail: input.email,
      message: input.message,
      contactPreference: input.contactPreference,
      isRead: false,
      isResolved: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await ctx.db.patch(args.propertyId, { inquiryCount: property.inquiryCount + 1 });

    // Notify the agent who owns the listing.
    await ctx.db.insert('notifications', {
      userId: property.agentId,
      agencyId: property.agencyId,
      type: 'inquiry',
      title: 'New enquiry received',
      body: `${input.name} enquired about "${property.title}".`,
      href: `/dashboard/enquiries/${inquiryId}`,
      isRead: false,
      createdAt: timestamp,
    });

    await recordPublicWrite(ctx, {
      kind: 'inquiry',
      identifier,
      ipAddress: args.ipAddress,
    });

    return inquiryId;
  },
});

/** A customer inquiry against a listing. */
export const createInquiry = mutation({
  args: {
    token: v.optional(v.string()),
    propertyId: v.id('properties'),
    input: v.any(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const input = createInquirySchema.parse({
      ...args.input,
      propertyId: args.propertyId,
    });

    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new Error('Listing not found');
    }
    if (property.status !== 'published') {
      throw new Error('This listing is not available for enquiries.');
    }

    const timestamp = now();
    const inquiryId = await ctx.db.insert('inquiries', {
      propertyId: args.propertyId,
      agencyId: property.agencyId,
      agentId: property.agentId,
      userId: user._id,
      message: input.message,
      contactPreference: input.contactPreference,
      isRead: false,
      isResolved: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await ctx.db.patch(args.propertyId, { inquiryCount: property.inquiryCount + 1 });

    // Notify the agent who owns the listing.
    await ctx.db.insert('notifications', {
      userId: property.agentId,
      agencyId: property.agencyId,
      type: 'inquiry',
      title: 'New enquiry received',
      body: `${user.fullName} enquired about "${property.title}".`,
      href: `/dashboard/enquiries/${inquiryId}`,
      isRead: false,
      createdAt: timestamp,
    });

    return inquiryId;
  },
});

/** The inquiries addressed to the signed-in agent. */
export const listMyInquiries = query({
  args: {
    token: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const limit = args.limit ?? 50;

    if (user.role === 'platform-admin') {
      return ctx.db.query('inquiries').take(limit);
    }

    return ctx.db
      .query('inquiries')
      .withIndex('by_agent', (q) => q.eq('agentId', user._id))
      .take(limit);
  },
});

/** Mark an inquiry as read. */
export const markInquiryRead = mutation({
  args: {
    token: v.optional(v.string()),
    inquiryId: v.id('inquiries'),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const inquiry = await ctx.db.get(args.inquiryId);
    if (!inquiry) {
      throw new Error('Enquiry not found');
    }
    if (inquiry.agentId !== user._id && user.role !== 'platform-admin') {
      throw new Error('You cannot update this enquiry');
    }

    await ctx.db.patch(args.inquiryId, { isRead: true, updatedAt: now() });
    return args.inquiryId;
  },
});

/** The signed-in user's notifications, newest first. */
export const listMyNotifications = query({
  args: {
    token: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const user = await getOptionalUser(ctx, args.token);
    if (!user) return [];

    return ctx.db
      .query('notifications')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .order('desc')
      .take(args.limit ?? 50);
  },
});

/**
 * One enquiry, as the agency's staff see it.
 *
 * The shape is the one the shared package publishes, so the website and the
 * phone describe an enquiry in the same words.
 */
export type InquiryRow = AgentEnquiry;

/**
 * The agency's enquiries.
 *
 * An ordinary agent sees the enquiries on their own listings and nobody
 * else's; anybody else who may respond to enquiries sees the whole agency's.
 * The agency is the boundary either way — a caller with no membership in the
 * agency that owns the enquiry never reaches this far.
 */
export const listEnquiries = query({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
    limit: v.optional(v.number()),
    includeResolved: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const access = await requireAgencyAccess(ctx, user, args.agencyId, 'inquiry:respond');

    const enquiries = await ctx.db
      .query('inquiries')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .order('desc')
      .take(args.limit ?? 100);

    const mineOnly = access.membership?.agencyRole === 'agent';

    const visible = enquiries.filter((enquiry) => !mineOnly || enquiry.agentId === user._id);

    const wanted =
      args.includeResolved === false ? visible.filter((enquiry) => !enquiry.isResolved) : visible;

    return await toRows(ctx, wanted);
  },
});

/**
 * One enquiry, for the agent who is dealing with it.
 */
export const getEnquiry = query({
  args: {
    inquiryId: v.id('inquiries'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const inquiry = await ctx.db.get(args.inquiryId);

    if (!inquiry) {
      throw new ConvexError({ code: 'not-found', message: 'That enquiry does not exist.' });
    }

    await requireAgencyAccess(ctx, user, inquiry.agencyId, 'inquiry:respond');

    const [row] = await toRows(ctx, [inquiry]);

    return row ?? null;
  },
});

/**
 * Turn enquiries into the rows the screens show.
 */
async function toRows(ctx: QueryCtx, enquiries: Array<Doc<'inquiries'>>): Promise<InquiryRow[]> {
  const rows: InquiryRow[] = [];

  for (const inquiry of enquiries) {
    const property = await ctx.db.get(inquiry.propertyId);
    const agent = await ctx.db.get(inquiry.agentId);
    const landlord = await landlordOfProperty(ctx, inquiry.propertyId);

    rows.push({
      id: inquiry._id,
      guestName: inquiry.guestName ?? 'A customer',
      guestPhone: inquiry.guestPhone ?? '',
      guestEmail: inquiry.guestEmail,
      message: inquiry.message,
      contactPreference: inquiry.contactPreference,
      propertyId: inquiry.propertyId,
      propertyTitle: property?.title ?? 'A listing',
      agentName: agent?.fullName ?? 'An agent',
      landlordName: landlord?.fullName,
      landlordNotifiedAt: inquiry.landlordNotifiedAt,
      isRead: inquiry.isRead,
      isResolved: inquiry.isResolved,
      createdAt: inquiry.createdAt,
    });
  }

  return rows;
}

/**
 * Tell the landlord that somebody is interested in their property.
 *
 * This is the agent's decision, and it is the second half of the conversation:
 * the agent was told the moment the enquiry arrived, and the landlord is told
 * here, when the agent says so. The agent is never told *after* the landlord —
 * that order is the whole point.
 */
export const notifyLandlordOfInquiry = mutation({
  args: {
    inquiryId: v.id('inquiries'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const inquiry = await ctx.db.get(args.inquiryId);

    if (!inquiry) {
      throw new ConvexError({ code: 'not-found', message: 'That enquiry does not exist.' });
    }

    await requireAgencyAccess(ctx, user, inquiry.agencyId, 'inquiry:respond');

    if (inquiry.landlordNotifiedAt) {
      throw new ConvexError({
        code: 'already-exists',
        message: 'The landlord has already been told about this enquiry.',
      });
    }

    const property = await ctx.db.get(inquiry.propertyId);
    const agent = await ctx.db.get(inquiry.agentId);

    const result = await notifyLandlordOfInterest(ctx, {
      propertyId: inquiry.propertyId,
      agencyId: inquiry.agencyId,
      agentId: inquiry.agentId,
      agentName: agent?.fullName ?? user.fullName,
      kind: 'enquiry',
      customerName: inquiry.guestName ?? 'A customer',
      propertyTitle: property?.title ?? 'your property',
      href: `/dashboard/enquiries/${inquiry._id}`,
      timestamp: now(),
    });

    if (!result.notified) {
      throw new ConvexError({
        code: 'failed-precondition',
        message:
          result.reason === 'no-account'
            ? `${result.landlordName ?? 'That landlord'} has no account on WEB INFO-NET yet, so there is nowhere to send the message. Call them on ${result.phone ?? 'the number on their record'}.`
            : 'This listing has no landlord on file yet, so there is nobody to tell. Add the owner to the listing first.',
      });
    }

    await ctx.db.patch(args.inquiryId, {
      landlordNotifiedAt: now(),
      updatedAt: now(),
    });

    return { landlordName: result.landlordName ?? 'The landlord' };
  },
});

/**
 * Close an enquiry.
 */
export const resolveInquiry = mutation({
  args: {
    inquiryId: v.id('inquiries'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const inquiry = await ctx.db.get(args.inquiryId);

    if (!inquiry) {
      throw new ConvexError({ code: 'not-found', message: 'That enquiry does not exist.' });
    }

    await requireAgencyAccess(ctx, user, inquiry.agencyId, 'inquiry:respond');

    await ctx.db.patch(args.inquiryId, {
      isRead: true,
      isResolved: true,
      updatedAt: now(),
    });

    return args.inquiryId;
  },
});
