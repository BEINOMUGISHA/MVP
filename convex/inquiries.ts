import { v } from 'convex/values';

import { createInquirySchema, publicInquirySchema } from '@webinfo-net/validation';

import { getOptionalUser, now, requireUser } from './lib/auth';
import { normalizeEmail } from './lib/crypto';
import { assertPublicWriteAllowed, recordPublicWrite } from './lib/publicLimit';
import { mutation, query } from './lib/types';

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
      href: `/dashboard/inquiries/${inquiryId}`,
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
      href: `/dashboard/inquiries/${inquiryId}`,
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
