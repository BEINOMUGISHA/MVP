import { v } from 'convex/values';

import { bookViewingSchema } from '@webinfo-net/validation';

import { getOptionalUser, now, requireAgencyAccess, requireUser } from './lib/auth';
import { createRandomCode } from './lib/crypto';
import { assertPublicWriteAllowed, recordPublicWrite } from './lib/publicLimit';
import { mutation, query, asId } from './lib/types';

/**
 * Characters used to build a viewing-pass reference.
 *
 * Ambiguous glyphs (0/O, 1/I) are left out so a code read over the phone is
 * never misheard.
 */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** How long a confirmed pass stays valid. */
const PASS_VALIDITY_MS = 7 * 24 * 60 * 60 * 1000;

/** Build a readable reference such as `VP-7K2M-9QX4`. */
function buildCode(): string {
  return `VP-${createRandomCode(CODE_ALPHABET, 4)}-${createRandomCode(CODE_ALPHABET, 4)}`;
}

/**
 * Request a viewing pass for a listing.
 *
 * This is the public site's most important write: it is how a visitor who has
 * never signed in arranges to see a property. No account is required, and the
 * agency confirms the slot afterwards.
 */
export const requestViewingPass = mutation({
  args: {
    token: v.optional(v.string()),
    input: v.any(),
  },
  handler: async (ctx, args) => {
    const input = bookViewingSchema.parse(args.input);

    const property = await ctx.db.get(asId<'properties'>(input.propertyId));
    if (!property) {
      throw new Error('That listing is no longer available.');
    }

    if (property.status !== 'published') {
      throw new Error('That listing is no longer available for viewings.');
    }

    await assertPublicWriteAllowed(ctx, {
      kind: 'viewing-pass',
      identifier: input.phone,
    });

    const viewer = await getOptionalUser(ctx, args.token);
    const timestamp = now();

    // A reference must be unique — retry on the vanishingly unlikely clash.
    let code = buildCode();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const clash = await ctx.db
        .query('viewingPasses')
        .withIndex('by_code', (q) => q.eq('code', code))
        .first();

      if (!clash) break;
      code = buildCode();
    }

    const passId = await ctx.db.insert('viewingPasses', {
      code,
      propertyId: property._id,
      agencyId: property.agencyId,
      agentId: property.agentId,
      userId: viewer?._id,
      guestName: input.name,
      guestPhone: input.phone,
      guestEmail: input.email,
      preferredDate: input.preferredDate,
      preferredSlot: input.preferredSlot,
      notes: input.notes,
      status: 'requested',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await recordPublicWrite(ctx, {
      kind: 'viewing-pass',
      identifier: input.phone,
    });

    // Tell the agent that owns the listing that a pass was requested.
    await ctx.db.insert('notifications', {
      userId: property.agentId,
      agencyId: property.agencyId,
      type: 'inquiry',
      title: 'Viewing pass requested',
      body: `${input.name} requested a viewing pass for "${property.title}" on ${input.preferredDate}.`,
      href: `/dashboard/viewing-passes/${passId}`,
      isRead: false,
      createdAt: timestamp,
    });

    return { id: passId, code, status: 'requested' as const };
  },
});

/**
 * Look up a pass by its reference code.
 *
 * The visitor can check their pass from any device without an account, which
 * is why this is keyed on the code rather than a user id.
 */
export const getViewingPass = query({
  args: {
    token: v.optional(v.string()),
    code: v.string(),
  },
  handler: async (ctx, args) => {
    const pass = await ctx.db
      .query('viewingPasses')
      .withIndex('by_code', (q) => q.eq('code', args.code.toUpperCase()))
      .first();

    if (!pass) return null;

    const property = await ctx.db.get(pass.propertyId);

    return {
      code: pass.code,
      status: pass.status,
      preferredDate: pass.preferredDate,
      preferredSlot: pass.preferredSlot,
      confirmedAt: pass.confirmedAt,
      validUntil: pass.validUntil,
      createdAt: pass.createdAt,
      propertyTitle: property?.title ?? 'a listing',
      agencyId: pass.agencyId,
    };
  },
});

/**
 * Confirm a pass and set its validity window.
 *
 * Only the agency that owns the listing may confirm it. The agency is read
 * from the pass itself rather than taken from the caller, so a request cannot
 * name an agency it does not belong to.
 */
export const confirmViewingPass = mutation({
  args: {
    passId: v.id('viewingPasses'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const pass = await ctx.db.get(args.passId);
    if (!pass) {
      throw new Error('Viewing pass not found');
    }

    await requireAgencyAccess(ctx, user, pass.agencyId, 'viewing:manage');

    const timestamp = now();

    await ctx.db.patch(args.passId, {
      status: 'confirmed',
      confirmedAt: timestamp,
      validUntil: timestamp + PASS_VALIDITY_MS,
      updatedAt: timestamp,
    });

    return args.passId;
  },
});
