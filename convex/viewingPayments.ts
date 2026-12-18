/**
 * The viewing journey: arrange a viewing, and pay for it.
 *
 * This module carries the whole of the customer's last two minutes. The
 * customer picks a slot, gives their details, and pays the flat UGX 5,000
 * fee by mobile money. A viewing code is not generated until the provider
 * confirms payment; the code and directions expire at the end of the slot.
 *
 * Two rules shape everything here:
 *
 *  - **The platform fixes the price.** The customer cannot change the amount.
 *  - **The slot is held from the moment the customer starts paying.** The
 *    booking is written before the money moves, so the agent's time belongs to
 *    that customer while the payment is in flight, and is given back if the
 *    payment fails.
 *
 * Payment settlement confirms the viewing and grants its time-limited access.
 */
import { ConvexError, v } from 'convex/values';
import { makeFunctionReference } from 'convex/server';

import {
  isGuestEntitledToExactDirections,
  localDateKey,
  slotPeriod,
  type ViewingPaymentState,
} from '@webinfo-net/business-logic';
import { hashToHex } from '@webinfo-net/payments';
import { startViewingSchema, viewingAccessSchema } from '@webinfo-net/validation';
import { CURRENCY, VIEWING_FEE_UGX, type Currency } from '@webinfo-net/shared';

import { getOptionalUser, now } from './lib/auth';
import { notify } from './lib/notifications';
import { assertAgentIsFree, viewingPaymentState, type BookingDoc } from './lib/viewingBookings';
import {
  action,
  asId,
  internalMutation,
  mutation,
  query,
  type Id,
  type MutationCtx,
  type QueryCtx,
} from './lib/types';
import { isScheduledRun } from './lib/sweeps';
import { findAdapter } from './lib/payments/registry';
import { buildSandboxCallback } from './lib/payments/sandbox';
import {
  beginPaymentTransaction,
  presentTransaction,
  recordCompletedPaymentInitiation,
  recordFailedPaymentInitiation,
  applyProviderCallback,
  type ReadyPaymentInitiation,
} from './payments';

/**
 * The key that makes a journey idempotent.
 *
 * The client's key is joined to the listing's id, so that the same key used
 * for two different listings is two different journeys. The listing's id
 * carries characters an idempotency key may not hold, so the pair is hashed
 * into one: the same journey always lands on the same key, and two different
 * journeys never do.
 */
function journeyKey(requestId: string, propertyId: string): string {
  return `journey-${hashToHex(`${requestId}:${propertyId}`, 24)}`;
}

/** What the customer is told once the journey has been completed. */
interface ViewingJourneyResult {
  /** The booking that was written. */
  bookingId: string;
  /** The reference the customer shows at the gate. */
  accessCode: string;
  /** The viewing code and directions stop working at this time. */
  accessExpiresAt: number | null;
  /** Whether the viewing is confirmed and the address is known. */
  confirmed: boolean;
  /** Whether the money for this viewing has arrived. */
  paymentState: ViewingPaymentState;
  /** Whether the directions are unlocked for this customer. */
  directionsUnlocked: boolean;
  /** What the viewing cost. */
  fee: number;
  currency: string;
  /** Whether the viewing was free. */
  isFree: boolean;
  /** The slot that was taken. */
  slot: {
    scheduledFor: number;
    slotEnd: number;
    period: string;
    date: string;
  };
  /** The listing. */
  property: { id: string; title: string };
  /** The agent who will host the viewing. */
  agent: { id: string; name: string; phone: string | null };
  /** The payment, when there was one. */
  payment: ReturnType<typeof presentTransaction> | null;
  /** The confirmed payment receipt, when the viewing payment has settled. */
  receipt: {
    receiptNumber: string;
    reference: string;
    providerLabel: string;
    amount: number;
    currency: string;
    paidAt: number;
  } | null;
}

/**
 * Present a booking to a customer.
 *
 * The customer sees the address only when they are entitled to it: a signed-in
 * customer who owns the booking, or a guest holding the booking's reference
 * code.
 */
async function presentJourney(
  ctx: QueryCtx | MutationCtx,
  booking: BookingDoc,
  options: { viewerId?: string; accessCode?: string },
): Promise<ViewingJourneyResult> {
  const property = await ctx.db.get(booking.propertyId as Id<'properties'>);
  const agent = booking.agentId ? await ctx.db.get(booking.agentId as Id<'users'>) : null;

  const payment = booking.paymentId
    ? await ctx.db.get(booking.paymentId as Id<'paymentTransactions'>)
    : null;

  const storedReceipt =
    payment && payment.status === 'succeeded'
      ? await ctx.db
          .query('paymentReceipts')
          .withIndex('by_transaction', (q) => q.eq('transactionId', payment._id))
          .first()
      : null;

  const presentedPayment = payment ? presentTransaction(payment) : null;

  const ownsBooking = Boolean(options.viewerId) && booking.userId === options.viewerId;
  const guestEntitled = isGuestEntitledToExactDirections(
    { status: booking.status as never, accessCode: booking.accessCode },
    options.accessCode,
  );

  const confirmed = booking.status === 'confirmed' || booking.status === 'in-progress';

  // The money has to have arrived before the directions are unlocked. A paid
  // viewing whose payment is still in flight keeps its address to itself,
  // however the booking itself is marked.
  const paymentState = await viewingPaymentState(ctx, booking);
  const accessExpiresAt = booking.accessExpiresAt ?? booking.slotEnd ?? booking.scheduledFor + 30 * 60_000;
  const accessIsLive = accessExpiresAt > now();

  return {
    bookingId: booking._id as string,
    accessCode: booking.accessCode ?? '',
    accessExpiresAt,
    confirmed,
    paymentState,
    directionsUnlocked:
      accessIsLive &&
      confirmed &&
      paymentState !== 'unpaid' &&
      (ownsBooking || guestEntitled),
    fee: booking.viewingFee ?? 0,
    currency: payment?.currency ?? property?.currency ?? 'UGX',
    isFree: (booking.viewingFee ?? 0) === 0,
    slot: {
      scheduledFor: booking.scheduledFor,
      slotEnd: booking.slotEnd ?? booking.scheduledFor + 30 * 60_000,
      period: slotPeriod(booking.scheduledFor),
      date: localDateKey(booking.scheduledFor),
    },
    property: {
      id: booking.propertyId as string,
      title: property?.title ?? 'the property',
    },
    agent: {
      id: (booking.agentId as string) ?? '',
      name: agent?.fullName ?? 'the agent',
      phone: agent?.phone ?? null,
    },
    payment: presentedPayment,
    receipt:
      presentedPayment && payment?.status === 'succeeded'
        ? {
            receiptNumber:
              storedReceipt?.receiptNumber ?? `REC-${payment.reference.replace(/^WIN-/, '')}`,
            reference: payment.reference,
            providerLabel: presentedPayment.providerLabel,
            amount: payment.amount,
            currency: payment.currency,
            paidAt: storedReceipt?.paidAt ?? payment.settledAt ?? payment.updatedAt,
          }
        : null,
  };
}

/**
 * Arrange a viewing, and pay for it where the listing charges a fee.
 *
 * This is the whole journey in one call. The customer is never asked to make
 * an account, and the amount is never taken from the request.
 */
const prepareViewingStartRef = makeFunctionReference<'mutation'>(
  'viewingPayments:prepareViewingStart',
);
const failViewingPaymentStartRef = makeFunctionReference<'mutation'>(
  'viewingPayments:failViewingPaymentStart',
);
const completeViewingPaymentStartRef = makeFunctionReference<'mutation'>(
  'viewingPayments:completeViewingPaymentStart',
);

export const prepareViewingStart = internalMutation({
  args: {
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const input = startViewingSchema.parse(args.input);
    const viewer = await getOptionalUser(ctx, args.token);

    const property = await ctx.db.get(asId<'properties'>(input.propertyId));

    if (!property) {
      throw new ConvexError({ code: 'not-found', message: 'That property does not exist.' });
    }

    if (property.status !== 'published' || property.isArchived) {
      throw new ConvexError({
        code: 'unavailable',
        message: 'That property is not open for viewings at the moment.',
      });
    }

    const fee = VIEWING_FEE_UGX;
    const currency = CURRENCY.code;
    const agentId = property.agentId;

    // The same request key means the same journey, so a customer who taps
    // twice does not end up with two bookings and two payments.
    const requestId = journeyKey(input.requestId, property._id);

    const existing = await ctx.db
      .query('viewingBookings')
      .withIndex('by_request', (q) => q.eq('requestId', requestId))
      .first();

    if (existing) {
      // The same key means the same journey — but only for the customer who
      // made it. A key that belongs to somebody else is a different customer,
      // and the slot is taken either way.
      const sameCustomer =
        (viewer && existing.userId === viewer._id) ||
        (existing.guestPhone && existing.guestPhone === input.phone);

      if (sameCustomer) {
        return {
          kind: 'done' as const,
          journey: await presentJourney(ctx, existing, {
            viewerId: viewer?._id,
            accessCode: existing.accessCode,
          }),
        };
      }

      throw new ConvexError({
        code: 'conflict',
        message: 'That viewing has already been booked.',
      });
    }

    // The slot has to be free, and it has to be one the agency actually
    // offers. The check is the same one the signed-in booking flow makes, so
    // a customer cannot book a slot that another customer is holding.
    await assertAgentIsFree(ctx, agentId, input.scheduledFor, input.slotEnd);

    const timestamp = now();
    const bookingId = await ctx.db.insert('viewingBookings', {
      agencyId: property.agencyId,
      propertyId: property._id,
      agentId,
      userId: viewer?._id,
      status: 'requested',
      scheduledFor: input.scheduledFor,
      slotStart: input.scheduledFor,
      slotEnd: input.slotEnd,
      slot: input.slot,
      viewingFee: fee,
      guestName: input.name,
      guestPhone: input.phone,
      guestEmail: input.email,
      notes: input.notes,
      creditState: 'none',
      requestId,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await notify(ctx, {
      userId: agentId,
      agencyId: property.agencyId,
      type: 'viewing',
      title: 'New viewing booking',
      body: `${input.name} has reserved a viewing on ${property.title}. Payment is pending.`,
      href: `/dashboard/viewings/${bookingId}`,
    });

    const provider = 'flutterwave';
    const method = 'mobile-money';

    // The payment is started after the booking is written, so the slot is
    // held while the money is in flight. If the payment fails, the booking is
    // cancelled and the slot goes back to the agency.
    const begun = await beginPaymentTransaction(ctx, {
      purpose: 'viewing-fee',
      provider: provider as never,
      method,
      payer: {
        userId: viewer?._id,
        name: input.name,
        phone: input.phone,
        email: input.email,
        key: `guest:${bookingId}`,
      },
      idempotencyKey: requestId,
      quote: async () => ({
        amount: fee,
        currency: currency as Currency,
        agencyId: property.agencyId,
        relatedType: 'viewingBooking',
        relatedId: bookingId as string,
        narration: `Viewing fee: ${property.title}`,
      }),
    });

    if (begun.kind === 'existing') {
      await ctx.db.patch(bookingId, {
        paymentId: begun.transaction._id,
        viewingFee: fee,
        updatedAt: timestamp,
      });

      const booking = await ctx.db.get(bookingId);

      return {
        kind: 'done' as const,
        journey: await presentJourney(ctx, booking!, {
          viewerId: viewer?._id,
          accessCode: booking?.accessCode,
        }),
      };
    }

    await ctx.db.patch(bookingId, {
      paymentId: begun.transactionId,
      viewingFee: fee,
      updatedAt: timestamp,
    });

    return {
      kind: 'initiate' as const,
      bookingId,
      viewerId: viewer?._id,
      begin: begun,
    };
  },
});

export const failViewingPaymentStart = internalMutation({
  args: {
    bookingId: v.id('viewingBookings'),
    transactionId: v.id('paymentTransactions'),
    provider: v.string(),
    reference: v.string(),
    reason: v.string(),
  },
  handler: async (ctx, args) => {
    const timestamp = now();
    await recordFailedPaymentInitiation(ctx, {
      transactionId: args.transactionId,
      provider: args.provider,
      reference: args.reference,
      reason: args.reason,
    });

    await ctx.db.patch(args.bookingId, {
      status: 'cancelled',
      cancelledAt: timestamp,
      cancellationReason: args.reason,
      updatedAt: timestamp,
    });
  },
});

export const completeViewingPaymentStart = internalMutation({
  args: {
    bookingId: v.id('viewingBookings'),
    transactionId: v.id('paymentTransactions'),
    viewerId: v.optional(v.id('users')),
    providerReference: v.optional(v.string()),
    instruction: v.optional(v.any()),
  },
  handler: async (ctx, args) => {
    await recordCompletedPaymentInitiation(ctx, {
      transactionId: args.transactionId,
      providerReference: args.providerReference,
      instruction: args.instruction,
    });

    const booking = await ctx.db.get(args.bookingId);

    return presentJourney(ctx, booking!, {
      viewerId: args.viewerId,
      accessCode: booking?.accessCode,
    });
  },
});

export const startViewing = action({
  args: {
    input: v.any(),
    /** The session token, when the customer happens to have an account. */
    token: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<ViewingJourneyResult> => {
    const prep = (await ctx.runMutation(prepareViewingStartRef, args)) as
      | { kind: 'done'; journey: ViewingJourneyResult }
      | {
          kind: 'initiate';
          bookingId: Id<'viewingBookings'>;
          viewerId?: Id<'users'>;
          begin: ReadyPaymentInitiation;
        };

    if (prep.kind === 'done') {
      return prep.journey;
    }

    const adapter = findAdapter(prep.begin.provider);

    if (!adapter) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That payment method is not available.',
      });
    }

    let initiation;

    try {
      initiation = await adapter.initiate({
        reference: prep.begin.reference,
        amount: prep.begin.amount,
        currency: prep.begin.currency as never,
        method: prep.begin.method,
        payerId: prep.begin.payer.key,
        payerName: prep.begin.payer.name,
        payerPhone: prep.begin.payer.phone,
        payerEmail: prep.begin.payer.email,
        narration: prep.begin.narration ?? 'Viewing fee',
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);

      await ctx.runMutation(failViewingPaymentStartRef, {
        bookingId: prep.bookingId,
        transactionId: prep.begin.transactionId,
        provider: adapter.key,
        reference: prep.begin.reference,
        reason,
      });

      throw new ConvexError({
        code: 'unavailable',
        message: `The payment could not be started: ${reason}`,
      });
    }

    return (await ctx.runMutation(completeViewingPaymentStartRef, {
      bookingId: prep.bookingId,
      transactionId: prep.begin.transactionId,
      viewerId: prep.viewerId,
      providerReference: initiation.providerReference,
      instruction: initiation.instruction,
    })) as ViewingJourneyResult;
  },
});

/**
 * Finish a viewing payment in the provider sandbox for a guided demonstration.
 * The transaction reference is random, and the signed sandbox callback still
 * goes through the normal payment reconciliation path. Live transactions and
 * payments for other purposes are refused.
 */
export const simulateSandboxViewingPayment = mutation({
  args: { reference: v.string() },
  handler: async (ctx, args) => {
    const provider = findAdapter('flutterwave');
    const transaction = await ctx.db
      .query('paymentTransactions')
      .withIndex('by_reference', (q) => q.eq('reference', args.reference))
      .unique();

    if (
      !transaction ||
      !provider ||
      provider.mode !== 'sandbox' ||
      transaction.purpose !== 'viewing-fee' ||
      transaction.provider !== 'flutterwave' ||
      transaction.method !== 'mobile-money' ||
      transaction.mode !== 'sandbox'
    ) {
      throw new ConvexError({
        code: 'unavailable',
        message: 'Sandbox payment confirmation is available only for viewing demonstrations.',
      });
    }

    if (transaction.status === 'succeeded') return { accepted: true, status: 'succeeded' };

    const callback = await buildSandboxCallback({
      provider: 'flutterwave',
      reference: transaction.reference,
      status: 'succeeded',
      amount: transaction.amount,
      currency: transaction.currency,
    });

    return applyProviderCallback._handler(ctx as never, {
      provider: 'flutterwave',
      rawBody: callback.rawBody,
      headers: callback.headers,
    });
  },
});

/**
 * How long a payment may stay in flight before the slot goes back.
 *
 * A customer who starts paying and then walks away must not hold the agent's
 * time. Mobile money usually settles in a minute or two; half an hour is
 * generous, and it is long enough for a customer on a slow connection.
 */
const PAYMENT_GRACE_MS = 30 * 60 * 1000;

/**
 * Give back the slots that nobody paid for.
 *
 * A booking holds the agent's time from the moment the customer starts
 * paying. If the money never arrives — the customer closed the tab, the
 * network dropped, the phone ran out of battery — that time has to go back,
 * or the agency loses a slot to somebody who was never coming.
 *
 * The sweep is safe to run as often as one likes: a booking that has already
 * been given back is not given back twice.
 *
 * It gives an agency's time back, so it is closed to the public. The scheduled
 * job is the only caller, and it proves itself with the deployment's
 * `SWEEP_SECRET`.
 */
export const expireUnpaidViewings = mutation({
  args: {
    /** The moment to run the sweep for. Defaults to now. */
    at: v.optional(v.number()),
    /**
     * Must match the `SWEEP_SECRET` environment variable on the deployment.
     */
    cronToken: v.string(),
  },
  handler: async (ctx, args) => {
    if (!isScheduledRun(args.cronToken)) {
      throw new ConvexError({
        code: 'unauthenticated',
        message: 'This sweep is run by the scheduled job, which holds the deployment secret.',
      });
    }

    const timestamp = args.at ?? now();
    const cutoff = timestamp - PAYMENT_GRACE_MS;

    // The payments that are still in flight. The two scans are awaited one
    // after the other: a transaction may only hold one database query at a
    // time.
    const pending = await ctx.db
      .query('paymentTransactions')
      .withIndex('by_status', (q) => q.eq('status', 'pending'))
      .take(200);

    const processing = await ctx.db
      .query('paymentTransactions')
      .withIndex('by_status', (q) => q.eq('status', 'processing'))
      .take(200);

    const inFlight = [...pending, ...processing]
      .filter((transaction) => transaction.purpose === 'viewing-fee')
      .filter((transaction) => transaction.createdAt < cutoff);

    let released = 0;

    for (const transaction of inFlight) {
      if (!transaction.relatedId) continue;

      const booking = await ctx.db.get(transaction.relatedId as Id<'viewingBookings'>);
      if (!booking) continue;

      // A booking that has been confirmed, cancelled or moved is not the
      // sweep's business.
      if (booking.status !== 'requested') continue;

      await ctx.db.patch(booking._id, {
        status: 'cancelled',
        cancelledAt: timestamp,
        cancellationReason: 'The viewing fee was not paid in time.',
        updatedAt: timestamp,
      });

      await ctx.db.patch(transaction._id, {
        status: 'failed',
        failureReason: 'The payment was not completed in time.',
        updatedAt: timestamp,
      });

      released += 1;
    }

    return { released, considered: inFlight.length };
  },
});

/**
 * Look up a viewing by the reference the customer was given.
 *
 * A customer who paid without signing in has no account to sign into, so the
 * reference is what they have. This is the query that turns it back into the
 * booking, the directions entitlement and the receipt.
 */
export const getViewingAccess = query({
  args: {
    input: v.any(),
    /** The session token, when the customer happens to have an account. */
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const input = viewingAccessSchema.parse(args.input);
    const viewer = await getOptionalUser(ctx, args.token);

    let booking = input.code
      ? await ctx.db
          .query('viewingBookings')
          .withIndex('by_access_code', (q) => q.eq('accessCode', input.code))
          .first()
      : null;

    if (!booking && input.paymentReference) {
      const payment = await ctx.db
        .query('paymentTransactions')
        .withIndex('by_reference', (q) => q.eq('reference', input.paymentReference!))
        .first();

      if (
        payment?.purpose === 'viewing-fee' &&
        payment.relatedType === 'viewingBooking' &&
        payment.relatedId
      ) {
        const candidate = await ctx.db.get(payment.relatedId as Id<'viewingBookings'>);
        if (candidate?.paymentId === payment._id) booking = candidate;
      }
    }

    if (!booking) {
      throw new ConvexError({
        code: 'not-found',
        message: 'We could not find a viewing with that reference.',
      });
    }

    if (input.propertyId && booking.propertyId !== input.propertyId) {
      throw new ConvexError({
        code: 'not-found',
        message: 'We could not find a viewing with that reference.',
      });
    }

    // A signed-in customer may look up their own booking without the code.
    const owns = Boolean(viewer) && booking.userId === viewer!._id;

    if (!owns && booking.accessCode !== input.code && !input.paymentReference) {
      throw new ConvexError({
        code: 'forbidden',
        message: 'That reference does not match this viewing.',
      });
    }

    return presentJourney(ctx, booking, {
      viewerId: viewer?._id,
      accessCode: owns || input.paymentReference ? booking.accessCode : input.code,
    });
  },
});
