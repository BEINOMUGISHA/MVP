import { v } from 'convex/values';

import { contactMessageSchema } from '@webinfo-net/validation';

import { now, requirePlatformPermission, requireUser } from './lib/auth';
import { normalizeEmail } from './lib/crypto';
import { assertPublicWriteAllowed, recordPublicWrite } from './lib/publicLimit';
import { mutation, query } from './lib/types';

/**
 * A message sent through one of the public contact forms.
 *
 * The public site accepts messages from anyone — no account, no verification.
 * That is the whole point of a contact form, so this mutation deliberately
 * does not require a signed-in caller.
 */
export const createContactMessage = mutation({
  args: {
    input: v.any(),
    ipAddress: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const input = contactMessageSchema.parse(args.input);

    // The form is open to anybody, so it is counted. The email address is
    // the identity the message is counted against, and the address the
    // request came from is the second counter beside it.
    const identifier = normalizeEmail(input.email);

    await assertPublicWriteAllowed(ctx, {
      kind: 'contact',
      identifier,
      ipAddress: args.ipAddress,
    });

    const messageId = await ctx.db.insert('contactMessages', {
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

    await recordPublicWrite(ctx, {
      kind: 'contact',
      identifier,
      ipAddress: args.ipAddress,
    });

    return messageId;
  },
});

/**
 * The messages that have arrived, newest first.
 *
 * This is the support team's inbox, and the inbox holds what everybody who
 * used a public form wrote: a name, an email address, a phone number and a
 * message. That is personal information, so the list is not a public one.
 *
 * It used to be a public query with no session at all, which meant anybody
 * who asked for it received every message the platform had received. The
 * list is now read the way every other list of records is read: the caller
 * signs in, and platform staff are the only people who may open the inbox.
 */
export const listContactMessages = query({
  args: {
    kind: v.optional(v.string()),
    limit: v.optional(v.number()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requirePlatformPermission(user, 'platform:read');

    // The limit belongs to the caller, so it is clamped rather than trusted:
    // there is no reason for one read to pull the whole inbox into memory.
    const limit = Math.min(Math.max(Math.trunc(args.limit ?? 100), 1), 200);

    const messages = await ctx.db.query('contactMessages').collect();

    return messages
      .filter((message) => (args.kind ? message.kind === args.kind : true))
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit);
  },
});
