import { v } from 'convex/values';

import { createInquirySchema } from '@webinfo-net/validation';

import { getOptionalUser, now, requireUser } from './lib/auth';
import { mutation, query } from './lib/types';

/** A customer inquiry against a listing. */
export const createInquiry = mutation({
  args: {
    propertyId: v.id('properties'),
    input: v.any(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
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
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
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
  args: { inquiryId: v.id('inquiries') },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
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
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const user = await getOptionalUser(ctx);
    if (!user) return [];

    return ctx.db
      .query('notifications')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .order('desc')
      .take(args.limit ?? 50);
  },
});
