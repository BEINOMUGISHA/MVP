/**
 * The internal functions the assistant's action calls.
 *
 * An action cannot read or write the database — it runs outside the
 * transaction — so the parts of the assistant that need the database live
 * here and are reached through `ctx.runQuery` and `ctx.runMutation`.
 *
 * They are internal, which means a browser cannot call them. That is the
 * point: the cost of a model call is worked out on the server, from what the
 * provider actually charged, and it is written down by a function the client
 * cannot reach. A caller who wanted the platform to pay for their own model
 * calls had to be able to tell the platform what the call cost; now it does
 * not listen.
 */
import { ConvexError, v } from 'convex/values';
import { makeFunctionReference } from 'convex/server';

import { AI_FEATURES, type AiFeature } from '@webinfo-net/business-logic';

import { requireAgencyAccess } from '../lib/authorization.js';
import { requireUser } from '../lib/session.js';
import { internalMutation, internalQuery } from '../lib/types.js';
import type { Ctx, Doc, Id } from '../lib/types.js';

import { checkModelCallAllowed, recordUsage } from './provider.js';

/**
 * The reference to the internal authorisation query.
 *
 * The name is written out rather than taken from the generated API module, so
 * the backend still type-checks on a fresh clone with no code generation.
 */
export const authorizeModelCallRef = makeFunctionReference<'query'>(
  'ai/internal:authorizeModelCall',
);

/** The reference to the internal usage recorder. */
export const recordModelUsageRef = makeFunctionReference<'mutation'>(
  'ai/internal:recordModelUsage',
);

/**
 * The feature a call is for.
 *
 * The list is the one the platform knows; anything else is treated as the
 * customer search, which is the cheapest thing to run.
 */
function featureOf(feature: string): AiFeature {
  return (AI_FEATURES as readonly string[]).includes(feature)
    ? (feature as AiFeature)
    : 'customer-search';
}

/**
 * The person a conversation belongs to, if the caller is that person.
 *
 * A conversation that belongs to an account belongs to the person who started
 * it, and nobody else may continue it. A conversation that belongs to nobody
 * is a capability: the visitor on the public site may ask a question without
 * an account, and the id of the thread is the only thing that says which
 * thread it is — the same way a visitor holding a booking reference may.
 *
 * An agency conversation belongs to the agency, and anyone in it may ask.
 */
export async function conversationUser(
  ctx: Ctx,
  token: string | undefined,
  conversation: Doc<'aiConversations'>,
): Promise<Id<'users'> | undefined> {
  if (!conversation.userId) return undefined;

  const user = await requireUser(ctx, token);

  if (user._id === conversation.userId) return conversation.userId;

  if (conversation.agencyId) {
    await requireAgencyAccess(ctx, user, conversation.agencyId, 'ai:use');
    return conversation.userId;
  }

  throw new ConvexError({
    code: 'forbidden',
    message: 'That conversation belongs to another account.',
  });
}

/**
 * Whether the caller may make this call.
 *
 * This is where the budget is enforced and where the caller is identified. The
 * agency is read from the conversation on the server, never taken from the
 * request, so a caller cannot ask a question against somebody else's
 * allowance.
 */
export const authorizeModelCall = internalQuery({
  args: {
    token: v.optional(v.string()),
    conversationId: v.id('aiConversations'),
    system: v.string(),
    prompt: v.string(),
    feature: v.string(),
    maxOutputTokens: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const conversation = await ctx.db.get(args.conversationId);
    if (!conversation) {
      throw new ConvexError({ code: 'not-found', message: 'That conversation does not exist.' });
    }

    await conversationUser(ctx, args.token, conversation);

    const decision = await checkModelCallAllowed(
      ctx,
      conversation.agencyId,
      featureOf(args.feature),
      args.system,
      args.prompt,
      args.maxOutputTokens ?? 900,
    );

    if (!decision.allowed) {
      return { allowed: false, reason: decision.reason };
    }

    return { allowed: true };
  },
});

/**
 * Write down what a model call cost.
 *
 * The figures are the ones the provider reported and the server priced. The
 * row is written whether the call succeeded or failed, because a failed call
 * still costs money and a cost report that hides the failures is not a cost
 * report.
 */
export const recordModelUsage = internalMutation({
  args: {
    token: v.optional(v.string()),
    conversationId: v.id('aiConversations'),
    feature: v.string(),
    provider: v.string(),
    model: v.string(),
    inputTokens: v.number(),
    outputTokens: v.number(),
    costUsd: v.number(),
    wasLive: v.boolean(),
  },
  handler: async (ctx, args) => {
    const conversation = await ctx.db.get(args.conversationId);
    if (!conversation) {
      throw new ConvexError({ code: 'not-found', message: 'That conversation does not exist.' });
    }

    const userId = await conversationUser(ctx, args.token, conversation);

    return recordUsage(ctx, {
      agencyId: conversation.agencyId,
      userId,
      feature: featureOf(args.feature),
      provider: args.provider,
      model: args.model,
      usage: { inputTokens: args.inputTokens, outputTokens: args.outputTokens },
      costUsd: args.costUsd,
      wasLive: args.wasLive,
    });
  },
});
