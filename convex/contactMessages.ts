import { v } from 'convex/values';

import { contactMessageSchema } from '@webinfo-net/validation';

import { now } from './lib/auth';
import { mutation, query } from './lib/types';

/**
 * A message sent through one of the public contact forms.
 *
 * The public site accepts messages from anyone — no account, no verification.
 * That is the whole point of a contact form, so this mutation deliberately
 * does not require a signed-in caller.
 */
export const createContactMessage = mutation({
  args: { input: v.any() },
  handler: async (ctx, args) => {
    const input = contactMessageSchema.parse(args.input);

    return ctx.db.insert('contactMessages', {
      kind: input.kind,
      name: input.name,
      email: input.email,
      phone: input.phone,
      subject: input.subject,
      message: input.message,
      context: input.context,
      isRead: false,
      createdAt: now(),
    });
  },
});

/**
 * The messages that have arrived, newest first.
 *
 * Used by the support team's inbox view.
 */
export const listContactMessages = query({
  args: { kind: v.optional(v.string()), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const messages = await ctx.db.query('contactMessages').collect();

    return messages
      .filter((message) => (args.kind ? message.kind === args.kind : true))
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, args.limit ?? 100);
  },
});
