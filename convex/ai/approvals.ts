/**
 * The approval queue.
 *
 * The assistant may draft anything. It may not commit anything that moves
 * money, says something binding, or speaks to a customer. Those proposals
 * land here, and a person with the right permission decides.
 *
 * What happens on approval depends on the kind of decision, and the
 * differences are deliberate:
 *
 *  - A price change is applied to the listing. It is a field on a record, it
 *    is reversible, and the person who approved it has seen the figure.
 *  - A message to a customer is cleared and handed to the agent. It is not
 *    sent by the platform, because the platform has no way to unsend it.
 *  - A legal change is recorded as approved and handed to the agency owner.
 *    It is deliberately *not* written into a lease or an agreement, because
 *    putting words into a contract is not something a draft should be able
 *    to do on its own.
 */

import { ConvexError } from 'convex/values';
import { v } from 'convex/values';

import { now, requireUser } from '../lib/session.js';
import { requireAgencyAccess } from '../lib/authorization.js';
import { mutation, query } from '../lib/types.js';
import type { Id, MutationCtx } from '../lib/types.js';

/* -------------------------------------------------------------------------- */
/* Raising a request                                                           */
/* -------------------------------------------------------------------------- */

/** What a proposal asks for. */
export interface ApprovalProposal {
  kind: 'financial' | 'legal' | 'customer-message' | 'listing-change';
  title: string;
  detail: string;
  payload?: Record<string, unknown>;
  recordIds?: string[];
  source?: 'assistant' | 'automation' | 'agency';
  runId?: Id<'automationRuns'>;
}

/**
 * Put a proposal in front of a person.
 *
 * The proposal is not applied. It is written down and waited for.
 */
export const raiseApproval = mutation({
  args: {
    token: v.optional(v.string()),
    agencyId: v.id('agencies'),
    proposal: v.any(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'ai:use');

    const proposal = args.proposal as ApprovalProposal;

    const kind = proposal.kind;
    if (
      kind !== 'financial' &&
      kind !== 'legal' &&
      kind !== 'customer-message' &&
      kind !== 'listing-change'
    ) {
      throw new ConvexError({
        code: 'validation-failed',
        message: 'That is not a kind of decision that can be approved.',
      });
    }

    const approvalId = await ctx.db.insert('aiApprovals', {
      agencyId: args.agencyId,
      kind,
      title: proposal.title.slice(0, 200),
      detail: proposal.detail.slice(0, 2000),
      payload: proposal.payload ?? {},
      recordIds: proposal.recordIds ?? [],
      source: proposal.source ?? 'assistant',
      runId: proposal.runId,
      requestedByUserId: user._id,
      status: 'pending',
      createdAt: now(),
    });

    return approvalId;
  },
});

/* -------------------------------------------------------------------------- */
/* Reading the queue                                                           */
/* -------------------------------------------------------------------------- */

/**
 * The agency's approval queue, newest first.
 */
export const listApprovals = query({
  args: {
    token: v.optional(v.string()),
    agencyId: v.id('agencies'),
    status: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'ai:approve');

    const status = args.status as 'pending' | 'approved' | 'rejected' | 'expired' | undefined;

    const rows = await ctx.db
      .query('aiApprovals')
      .withIndex('by_agency_status', (q) =>
        status
          ? q.eq('agencyId', args.agencyId).eq('status', status)
          : q.eq('agencyId', args.agencyId),
      )
      .collect();

    // Newest first. The sort is done here rather than by the index so that
    // the queue reads the same way whatever index it was asked for.
    rows.sort((a, b) => b.createdAt - a.createdAt);

    return rows.slice(0, Math.min(args.limit ?? 50, 200));
  },
});

/**
 * How many decisions are waiting.
 */
export const countPendingApprovals = query({
  args: {
    token: v.optional(v.string()),
    agencyId: v.id('agencies'),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'ai:approve');

    const rows = await ctx.db
      .query('aiApprovals')
      .withIndex('by_agency_status', (q) => q.eq('agencyId', args.agencyId).eq('status', 'pending'))
      .collect();

    return rows.length;
  },
});

/* -------------------------------------------------------------------------- */
/* Deciding                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Approve or reject a proposal.
 *
 * The decision, and the person who made it, are written onto the record.
 * Approving a price change applies it; approving a message clears it for the
 * agent to send; approving a legal change records the decision without
 * touching any contract.
 */
export const decideApproval = mutation({
  args: {
    token: v.optional(v.string()),
    approvalId: v.id('aiApprovals'),
    decision: v.union(v.literal('approved'), v.literal('rejected')),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const approval = await ctx.db.get(args.approvalId);

    if (!approval) {
      throw new ConvexError({ code: 'not-found', message: 'That request no longer exists.' });
    }

    await requireAgencyAccess(ctx, user, approval.agencyId, 'ai:approve');

    if (approval.status !== 'pending') {
      throw new ConvexError({
        code: 'conflict',
        message: 'That request has already been decided.',
      });
    }

    const timestamp = now();

    await ctx.db.patch(args.approvalId, {
      status: args.decision,
      decidedByUserId: user._id,
      decidedAt: timestamp,
      decisionNote: args.note?.slice(0, 1000),
    });

    if (args.decision === 'approved') {
      await applyApprovedProposal(ctx, approval, user._id);
    }

    return args.approvalId;
  },
});

/**
 * Carry out an approved proposal.
 *
 * Only the safe part is carried out. A price change is a field on a record
 * and is applied. Everything else is handed to a person, because the
 * platform cannot take back a sent message and must not write into a
 * contract on the strength of a draft.
 */
async function applyApprovedProposal(
  ctx: MutationCtx,
  approval: {
    _id: string;
    agencyId: Id<'agencies'>;
    kind: 'financial' | 'legal' | 'customer-message' | 'listing-change';
    title: string;
    detail: string;
    payload?: Record<string, unknown>;
  },
  decidedByUserId: Id<'users'>,
): Promise<void> {
  const payload = approval.payload ?? {};
  const timestamp = now();

  const propertyId = payload['propertyId'];
  const field = payload['field'];
  const value = payload['value'];

  const appliesPriceChange =
    approval.kind === 'listing-change' ||
    (approval.kind === 'financial' && typeof propertyId === 'string');

  if (appliesPriceChange && typeof propertyId === 'string') {
    const property = await ctx.db.get(propertyId as Id<'properties'>);

    if (property && property.agencyId === approval.agencyId) {
      if (field === 'price' && typeof value === 'number') {
        await ctx.db.patch(property._id, { price: value, updatedAt: timestamp });
      } else if (field === 'rentAmount' && typeof value === 'number') {
        await ctx.db.patch(property._id, { rentAmount: value, updatedAt: timestamp });
      }
    }
  }

  // The owner of the property is told, so that a decision made in the
  // approval queue does not happen silently.
  const property =
    typeof propertyId === 'string' ? await ctx.db.get(propertyId as Id<'properties'>) : undefined;

  const recipient = property?.agentId;

  if (recipient) {
    await ctx.db.insert('notifications', {
      userId: recipient,
      agencyId: approval.agencyId,
      type: 'system',
      title: `Approved: ${approval.title}`,
      body: `${approval.detail}\n\nApproved by the person who owns the approval queue.`,
      href: `/dashboard/approvals/${approval._id}`,
      isRead: false,
      createdAt: timestamp,
    });
  } else {
    await ctx.db.insert('notifications', {
      userId: decidedByUserId,
      agencyId: approval.agencyId,
      type: 'system',
      title: `Approved: ${approval.title}`,
      body: `${approval.detail}`,
      isRead: false,
      createdAt: timestamp,
    });
  }
}
