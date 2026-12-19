import { ConvexError, v } from 'convex/values';
import { makeFunctionReference } from 'convex/server';

import { availableCredits } from '@webinfo-net/business-logic';
import { isUgandanMobile, normalizeUgandanPhone, type Currency } from '@webinfo-net/shared';
import {
  buildReceipt,
  canTransition,
  contentDigest,
  deriveIdempotencyKey,
  generatePaymentReference,
  generateReceiptNumber,
  isValidPaymentAmount,
  providerEventKey,
  settlementKey,
  type PaymentProviderKey,
  type PaymentMethod,
  type PaymentPurpose,
  type PaymentStatus,
  type ProviderEvent,
} from '@webinfo-net/payments';
import { initiatePaymentSchema, refundPaymentSchema } from '@webinfo-net/validation';

import { writeAudit } from './lib/audit';
import { applyCreditMovement } from './lib/credits';
import { now, requireAgencyAccess, requirePlatformPermission, requireUser } from './lib/auth';
import { createViewingAccessCode } from './lib/crypto';
import { issueViewingPassEntitlement } from './lib/passSettlement';
import { findAdapter, listProviderDescriptors } from './lib/payments/registry';
import { buildSandboxCallback } from './lib/payments/sandbox';
import { settleSubscriptionPayment } from './subscriptions';
import {
  action,
  internalMutation,
  internalQuery,
  mutation,
  query,
  type Ctx,
  type Doc,
  type Id,
  type MutationCtx,
} from './lib/types';

/**
 * The payment gateway.
 *
 * Every payment the platform takes goes through this module, whatever it is
 * for: a viewing pass, rent, an agency subscription, a property management
 * fee, an authorised transaction. The providers differ — MTN and Airtel and
 * banks and cards all speak their own dialect — but the rules do not, because
 * the providers are behind adapters and this module never sees a provider's
 * vocabulary.
 *
 * The rules this module enforces are the ones that matter:
 *
 *  1. **The server decides the price.** A client may ask for a payment; it
 *     may not say what the payment is worth. The amount comes from the
 *     package, the invoice or the subscription being paid for.
 *  2. **Only the server may settle a payment.** A payment reaches `succeeded`
 *     when a *verified* provider callback or a server-side status check says
 *     so. Nothing a browser says can move it there.
 *  3. **One request is one payment.** The idempotency key makes a repeated
 *     request return the payment that already exists.
 *  4. **One callback is one change.** The digest of the callback body makes a
 *     redelivered notification a no-op, while a notification that says
 *     something new is applied.
 *  5. **Credits follow money, never the other way round.** A viewing pass
 *     grants its credits inside the settlement, and only after the provider's
 *     amount has been checked against the amount that was asked for.
 */

/** A payment transaction document. */
type TransactionDoc = Doc<'paymentTransactions'>;

/**
 * The public shape of a payment.
 *
 * Nothing here is a credential. The provider is named, its mode is stated and
 * the payer is told what to do — but no secret ever leaves the backend.
 */
export function presentTransaction(transaction: TransactionDoc) {
  const adapter = findAdapter(transaction.provider);

  return {
    id: transaction._id as string,
    reference: transaction.reference,
    purpose: transaction.purpose,
    provider: transaction.provider,
    providerLabel: adapter?.label ?? transaction.provider,
    mode: transaction.mode,
    method: transaction.method,
    status: transaction.status,
    amount: transaction.amount,
    currency: transaction.currency,
    payerName: transaction.payerName,
    payerPhone: transaction.payerPhone,
    instruction: transaction.instruction,
    failureReason: transaction.failureReason,
    entitlementId: transaction.entitlementId as string | undefined,
    refundedAmount: transaction.refundedAmount,
    reconciled: transaction.reconciled,
    initiatedAt: transaction.initiatedAt,
    settledAt: transaction.settledAt,
    createdAt: transaction.createdAt,
    updatedAt: transaction.updatedAt,
  };
}

/**
 * What a payment should cost, worked out on the server.
 */
interface Quote {
  amount: number;
  currency: Currency;
  agencyId?: Id<'agencies'>;
  relatedType?: string;
  relatedId?: string;
  narration: string;
}

/* -------------------------------------------------------------------------- */
/* Starting a payment                                                            */
/* -------------------------------------------------------------------------- */

/**
 * A payer.
 *
 * Most payers are an account. A customer who pays for a viewing without signing
 * in is not one, so the payer is described by what the platform knows about them
 * rather than by an account id.
 */
export interface Payer {
  /** The account paying, when there is one. */
  userId?: Id<'users'>;
  /** The name shown on the receipt. */
  name?: string;
  /** The number the money comes from. */
  phone?: string;
  /** The payer's email, for card payments and for receipts. */
  email?: string;
  /**
   * A stable identifier for the payer.
   *
   * It is the account id when there is one and a generated key when there is
   * not — the same key in every sense that matters, because it names the payer
   * on the provider's statement and it keys their payments.
   */
  key: string;
}

/**
 * Start a payment for a payer.
 *
 * This is the one place a payment is created. Whoever calls it decides *what*
 * the payment is for — the price is always worked out on the server, by the
 * `quote` it is handed — and this function decides *how* it is taken.
 *
 * The request is idempotent: the same idempotency key returns the payment
 * that already exists rather than raising a second one.
 */
export interface ReadyPaymentInitiation {
  kind: 'ready';
  transactionId: Id<'paymentTransactions'>;
  reference: string;
  provider: PaymentProviderKey;
  method: PaymentMethod;
  amount: number;
  currency: string;
  narration?: string;
  payer: {
    key: string;
    name?: string;
    phone?: string;
    email?: string;
  };
}

export type BeginPaymentResult =
  { kind: 'existing'; transaction: TransactionDoc } | ReadyPaymentInitiation;

/**
 * Reserve a payment transaction row in the database before calling the external
 * payment provider. No network calls happen inside this mutation.
 */
export async function beginPaymentTransaction(
  ctx: MutationCtx,
  input: {
    purpose: PaymentPurpose;
    provider: PaymentProviderKey;
    method: PaymentMethod;
    payer: Payer;
    idempotencyKey?: string;
    quote: () => Promise<Quote>;
  },
): Promise<BeginPaymentResult> {
  const adapter = findAdapter(input.provider);

  if (!adapter) {
    throw new ConvexError({
      code: 'not-found',
      message: 'That payment method is not available.',
    });
  }

  if (adapter.mode === 'disabled') {
    throw new ConvexError({
      code: 'unavailable',
      message: `${adapter.label} is not available on this deployment right now.`,
    });
  }

  if (!adapter.capabilities.methods.includes(input.method)) {
    throw new ConvexError({
      code: 'invalid-argument',
      message: `${adapter.label} does not take payments by that method.`,
    });
  }

  const quote = await input.quote();

  if (!isValidPaymentAmount(quote.amount)) {
    throw new ConvexError({
      code: 'invalid-argument',
      message: 'There is no valid amount to pay for that.',
    });
  }

  const { idempotencyKey, existing } = await resolveIdempotency(
    ctx,
    input.payer,
    { purpose: input.purpose, idempotencyKey: input.idempotencyKey },
    quote,
  );

  // A request that has already been made is the same payment.
  if (existing) {
    if (existing.userId !== input.payer.userId) {
      throw new ConvexError({
        code: 'forbidden',
        message: 'That payment request belongs to another account.',
      });
    }

    return { kind: 'existing', transaction: existing };
  }

  const timestamp = now();
  const reference = generatePaymentReference({ purpose: input.purpose });

  const transactionId = await ctx.db.insert('paymentTransactions', {
    reference,
    idempotencyKey,
    purpose: input.purpose,
    provider: adapter.key,
    method: input.method,
    mode: adapter.mode,
    status: 'pending',
    amount: quote.amount,
    currency: quote.currency,
    userId: input.payer.userId,
    agencyId: quote.agencyId,
    payerName: input.payer.name,
    payerPhone: input.payer.phone,
    relatedType: quote.relatedType,
    relatedId: quote.relatedId,
    refundedAmount: 0,
    reconciled: false,
    initiatedAt: timestamp,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  await recordEvent(ctx, {
    transactionId,
    reference,
    provider: adapter.key,
    type: 'initiation',
    outcome: 'accepted',
    status: 'pending',
    payload: { amount: quote.amount, currency: quote.currency, method: input.method },
    receivedAt: timestamp,
  });

  return {
    kind: 'ready',
    transactionId,
    reference,
    provider: adapter.key,
    method: input.method,
    amount: quote.amount,
    currency: quote.currency,
    narration: quote.narration,
    payer: {
      key: input.payer.key,
      name: input.payer.name,
      phone: input.payer.phone,
      email: input.payer.email,
    },
  };
}

/** Mark a pending payment transaction failed when gateway initiation fails. */
export async function recordFailedPaymentInitiation(
  ctx: MutationCtx,
  args: {
    transactionId: Id<'paymentTransactions'>;
    provider: string;
    reference: string;
    reason: string;
  },
): Promise<void> {
  const timestamp = now();

  await ctx.db.patch(args.transactionId, {
    status: 'failed',
    failureReason: args.reason,
    updatedAt: timestamp,
  });

  await recordEvent(ctx, {
    transactionId: args.transactionId,
    reference: args.reference,
    provider: args.provider,
    type: 'initiation',
    outcome: 'rejected',
    reason: args.reason,
    receivedAt: timestamp,
  });
}

/** Move a pending payment transaction to `processing` after gateway initiation succeeds. */
export async function recordCompletedPaymentInitiation(
  ctx: MutationCtx,
  args: {
    transactionId: Id<'paymentTransactions'>;
    providerReference?: string;
    instruction?: TransactionDoc['instruction'];
  },
): Promise<TransactionDoc> {
  const timestamp = now();

  await ctx.db.patch(args.transactionId, {
    providerReference: args.providerReference,
    instruction: args.instruction,
    status: 'processing',
    updatedAt: timestamp,
  });

  const transaction = await ctx.db.get(args.transactionId);
  return transaction!;
}

const preparePaymentInitiationRef = makeFunctionReference<'mutation'>(
  'payments:preparePaymentInitiation',
);
const failPaymentInitiationRef = makeFunctionReference<'mutation'>(
  'payments:failPaymentInitiation',
);
const completePaymentInitiationRef = makeFunctionReference<'mutation'>(
  'payments:completePaymentInitiation',
);

export const preparePaymentInitiation = internalMutation({
  args: {
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const input = initiatePaymentSchema.parse(args.input);
    const payerPhone = input.payerPhone ?? user.phone;
    const normalizedPhone = payerPhone ? normalizeUgandanPhone(payerPhone) : null;

    if (
      input.method === 'mobile-money' &&
      (!normalizedPhone || !isUgandanMobile(normalizedPhone))
    ) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'Add a valid Ugandan mobile number to continue with mobile money.',
      });
    }

    const begun = await beginPaymentTransaction(ctx, {
      purpose: input.purpose,
      provider: input.provider,
      method: input.method,
      payer: {
        userId: user._id,
        name: input.payerName ?? user.fullName,
        phone: normalizedPhone ?? payerPhone,
        email: user.email,
        key: user._id,
      },
      idempotencyKey: input.idempotencyKey,
      quote: () => quotePayment(ctx, user, input),
    });

    if (begun.kind === 'existing') {
      return {
        kind: 'existing' as const,
        transaction: presentTransaction(begun.transaction),
      };
    }

    return begun;
  },
});

export const failPaymentInitiation = internalMutation({
  args: {
    transactionId: v.id('paymentTransactions'),
    provider: v.string(),
    reference: v.string(),
    reason: v.string(),
  },
  handler: async (ctx, args) => {
    await recordFailedPaymentInitiation(ctx, args);
  },
});

export const completePaymentInitiation = internalMutation({
  args: {
    transactionId: v.id('paymentTransactions'),
    providerReference: v.optional(v.string()),
    instruction: v.optional(v.any()),
  },
  handler: async (ctx, args) => {
    const transaction = await recordCompletedPaymentInitiation(ctx, {
      transactionId: args.transactionId,
      providerReference: args.providerReference,
      instruction: args.instruction,
    });
    return presentTransaction(transaction);
  },
});

/**
 * Start a payment.
 *
 * The client says what it wants to pay for and how it wants to pay. The
 * server says how much that is, and refuses to take the client's word for it.
 *
 * The request is idempotent: the same idempotency key returns the payment
 * that already exists rather than raising a second one.
 */
export const initiatePayment = action({
  args: {
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<ReturnType<typeof presentTransaction>> => {
    const prep = (await ctx.runMutation(preparePaymentInitiationRef, args)) as
      | { kind: 'existing'; transaction: ReturnType<typeof presentTransaction> }
      | ReadyPaymentInitiation;

    if (prep.kind === 'existing') {
      return prep.transaction;
    }

    const adapter = findAdapter(prep.provider);

    if (!adapter) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That payment method is not available.',
      });
    }

    let initiation;

    try {
      initiation = await adapter.initiate({
        reference: prep.reference,
        amount: prep.amount,
        currency: prep.currency as never,
        method: prep.method,
        payerId: prep.payer.key,
        payerName: prep.payer.name,
        payerPhone: prep.payer.phone,
        payerEmail: prep.payer.email,
        narration: prep.narration ?? 'Payment',
      });
    } catch (error) {
      const reason = describe(error);

      await ctx.runMutation(failPaymentInitiationRef, {
        transactionId: prep.transactionId,
        provider: adapter.key,
        reference: prep.reference,
        reason,
      });

      throw new ConvexError({
        code: 'unavailable',
        message: `The payment could not be started: ${reason}`,
      });
    }

    return (await ctx.runMutation(completePaymentInitiationRef, {
      transactionId: prep.transactionId,
      providerReference: initiation.providerReference,
      instruction: initiation.instruction,
    })) as ReturnType<typeof presentTransaction>;
  },
});

/**
 * Work out which payment a request is for.
 *
 * A client that supplies an idempotency key gets exactly what it asked for:
 * the same key always finds the same payment, however long ago it was made
 * and whatever became of it. That is the only way to tell a retry apart from
 * a deliberate second purchase, so a client that cares should always send
 * one.
 *
 * A client that supplies no key gets the next best thing. The key is derived
 * from what the payment *is* — who is paying, how much, for what — so a
 * retry of the same logical request cannot raise two payments. But a
 * customer who buys the same thing twice is not retrying: once the first
 * payment has settled or failed, the second purchase is given a key of its
 * own, and the customer is never locked out of buying again.
 */
async function resolveIdempotency(
  ctx: MutationCtx,
  payer: Payer,
  input: { purpose: PaymentPurpose; idempotencyKey?: string },
  quote: Quote,
): Promise<{ idempotencyKey: string; existing: TransactionDoc | null }> {
  const base = deriveIdempotencyKey({
    provided: input.idempotencyKey,
    purpose: input.purpose,
    payerId: payer.key,
    amount: quote.amount,
    currency: quote.currency,
    relatedId: quote.relatedId,
  });

  const existing = await ctx.db
    .query('paymentTransactions')
    .withIndex('by_idempotency_key', (q) => q.eq('idempotencyKey', base))
    .unique();

  if (!existing) return { idempotencyKey: base, existing: null };

  // A client-supplied key always finds its own payment, settled or not.
  if (input.idempotencyKey) return { idempotencyKey: base, existing };

  // A derived key finds its payment only while that payment is still in
  // flight. Once it has settled or failed, the customer is buying again.
  if (existing.status === 'pending' || existing.status === 'processing') {
    return { idempotencyKey: base, existing };
  }

  // A payer with no account has no purchase history to count, so every
  // attempt of theirs is the first — which is why a payer's own key carries
  // the request it belongs to.
  const purchases = payer.userId
    ? await ctx.db
        .query('paymentTransactions')
        .withIndex('by_user', (q) => q.eq('userId', payer.userId!))
        .collect()
    : [];

  const attempt =
    purchases.filter((transaction) => transaction.purpose === input.purpose).length + 1;

  return { idempotencyKey: `${base}-${attempt}`, existing: null };
}

/**
 * Work out what a payment is for and what it costs.
 *
 * This is where the client stops being trusted. For everything the platform
 * can price by itself — a pass, an invoice, a subscription — the amount comes
 * from the record. The only purpose the client may price is an authorised
 * transaction, and that one is gated on the agency permission that allows an
 * agency to take money at all.
 */
async function quotePayment(
  ctx: Ctx,
  user: Doc<'users'>,
  input: {
    purpose: PaymentPurpose;
    relatedId?: string;
    agencyId?: string;
    amount?: number;
    currency: string;
    narration?: string;
  },
): Promise<Quote> {
  switch (input.purpose) {
    case 'viewing-fee': {
      // A viewing fee is priced from the listing, and only the viewing journey
      // may price it: the fee belongs to the listing, not to a payment
      // endpoint a client can point at any amount it likes.
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'A viewing fee can only be paid while arranging a viewing.',
      });
    }

    case 'viewing-pass': {
      if (!input.relatedId) {
        throw new ConvexError({
          code: 'invalid-argument',
          message: 'Choose which viewing pass to buy.',
        });
      }

      const pkg = await ctx.db.get(input.relatedId as Id<'viewingPackages'>);

      if (!pkg) {
        throw new ConvexError({ code: 'not-found', message: 'That viewing pass does not exist.' });
      }

      if (!pkg.isActive || !pkg.isPublished) {
        throw new ConvexError({
          code: 'unavailable',
          message: 'That viewing pass is not on sale.',
        });
      }

      return {
        amount: pkg.price,
        currency: pkg.currency,
        agencyId: pkg.agencyId,
        relatedType: 'viewingPackage',
        relatedId: pkg._id,
        narration: input.narration ?? `Viewing pass: ${pkg.name}`,
      };
    }

    case 'rent':
    case 'property-management-fee': {
      if (!input.relatedId) {
        throw new ConvexError({ code: 'invalid-argument', message: 'Choose the bill to pay.' });
      }

      const invoice = await ctx.db.get(input.relatedId as Id<'rentInvoices'>);

      if (!invoice) {
        throw new ConvexError({ code: 'not-found', message: 'That bill does not exist.' });
      }

      await authoriseInvoicePayment(ctx, user, invoice);

      if (invoice.status === 'void' || invoice.status === 'paid') {
        throw new ConvexError({ code: 'conflict', message: 'That bill has already been settled.' });
      }

      if (invoice.balance <= 0) {
        throw new ConvexError({
          code: 'conflict',
          message: 'That bill has nothing left to pay.',
        });
      }

      // A tenant pays what is left on the bill; the server decides the price
      // from the invoice record rather than trusting the client amount.
      const amount = invoice.balance;

      return {
        amount,
        currency: invoice.currency,
        agencyId: invoice.agencyId,
        relatedType: 'rentInvoice',
        relatedId: invoice._id,
        narration:
          input.purpose === 'rent'
            ? `Rent for ${invoice.invoiceNumber}`
            : `Property management fee for ${invoice.invoiceNumber}`,
      };
    }

    case 'agency-subscription': {
      if (!input.relatedId) {
        throw new ConvexError({
          code: 'invalid-argument',
          message: 'Choose the subscription to pay for.',
        });
      }

      const subscription = await ctx.db.get(input.relatedId as Id<'subscriptions'>);

      if (!subscription) {
        throw new ConvexError({ code: 'not-found', message: 'That subscription does not exist.' });
      }

      await requireAgencyAccess(ctx, user, subscription.agencyId, 'subscription:manage');

      // The bill is what the agency is actually being asked for, so the bill
      // is what the gateway prices — a plan priced monthly and invoiced
      // yearly would otherwise be charged the wrong sum.
      const invoices = await ctx.db
        .query('subscriptionInvoices')
        .withIndex('by_subscription', (q) => q.eq('subscriptionId', subscription._id))
        .collect();

      const unpaid = invoices
        .filter((invoice) => invoice.status === 'issued')
        .sort((a, b) => a.createdAt - b.createdAt);

      const invoice = unpaid[0];

      return {
        amount: invoice?.amount ?? subscription.amount,
        currency: invoice?.currency ?? subscription.currency,
        agencyId: subscription.agencyId,
        relatedType: 'subscription',
        relatedId: subscription._id,
        narration: `WEB INFO-NET ${subscription.planName} subscription`,
      };
    }

    case 'authorized-transaction': {
      // When paying for an existing deal's scheduled/due transactionPayment,
      // allow either the customer on the deal or agency staff, and price from
      // the remaining balance on the deal payment item.
      if (input.relatedId) {
        const scheduled = await ctx.db.get(input.relatedId as Id<'transactionPayments'>);

        if (!scheduled) {
          throw new ConvexError({
            code: 'not-found',
            message: 'That scheduled payment does not exist.',
          });
        }

        const deal = await ctx.db.get(scheduled.transactionId);

        if (!deal) {
          throw new ConvexError({
            code: 'not-found',
            message: 'The transaction for this payment no longer exists.',
          });
        }

        let authorisedCustomer = false;
        if (deal.customerId) {
          const customer = await ctx.db.get(deal.customerId);
          authorisedCustomer = customer?.userId === user._id;
        }

        if (!authorisedCustomer) {
          await requireAgencyAccess(ctx, user, scheduled.agencyId, 'payment:record');
        }

        const remaining = Math.max(0, scheduled.amount - scheduled.amountPaid);

        if (remaining <= 0) {
          throw new ConvexError({
            code: 'conflict',
            message: 'That deal payment has already been paid.',
          });
        }

        return {
          amount: remaining,
          currency: scheduled.currency as Currency,
          agencyId: scheduled.agencyId,
          relatedType: 'transactionPayment',
          relatedId: scheduled._id as string,
          narration: input.narration ?? scheduled.notes ?? `Final payment: ${deal.title}`,
        };
      }

      if (!input.agencyId) {
        throw new ConvexError({
          code: 'invalid-argument',
          message: 'Choose the agency this payment is for.',
        });
      }

      // This is the one purpose the client prices, because the platform has no
      // record of the amount — so the client has to say what it is, and it has
      // to have the permission to take money for the agency at all.
      if (!input.amount) {
        throw new ConvexError({
          code: 'invalid-argument',
          message: 'Enter the amount to charge.',
        });
      }

      await requireAgencyAccess(ctx, user, input.agencyId as Id<'agencies'>, 'payment:record');

      return {
        amount: input.amount,
        currency: input.currency as Currency,
        agencyId: input.agencyId as Id<'agencies'>,
        relatedType: 'authorizedTransaction',
        narration: input.narration ?? 'Authorised transaction',
      };
    }
  }
}

/**
 * Whether the caller may pay a particular bill.
 *
 * The tenant may pay their own bill. Anyone else needs the agency's
 * `payment:record` permission, which is how an agency records a payment that
 * arrived by a route the platform cannot see.
 */
async function authoriseInvoicePayment(
  ctx: Ctx,
  user: Doc<'users'>,
  invoice: Doc<'rentInvoices'>,
): Promise<void> {
  if (invoice.tenantId) {
    const tenant = await ctx.db.get(invoice.tenantId);

    if (tenant?.userId === user._id) return;
  }

  await requireAgencyAccess(ctx, user, invoice.agencyId, 'payment:record');
}

/* -------------------------------------------------------------------------- */
/* Reading                                                                       */
/* -------------------------------------------------------------------------- */

/**
 * The providers the platform can take money through, and how each one is
 * running.
 *
 * This is the honest answer to "which providers are operational": a provider
 * is operational only when its credentials are present, and the list says so
 * either way.
 */
export const listPaymentProviders = query({
  args: {},
  handler: async () => {
    return {
      providers: listProviderDescriptors(),
    };
  },
});

/**
 * Where a payment has got to.
 *
 * The payer may ask about their own payment, and so may the agency it is for.
 * Nobody else gets an answer.
 */
export const getPaymentStatus = query({
  args: {
    reference: v.string(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const transaction = await findByReference(ctx, args.reference);

    if (!transaction) {
      throw new ConvexError({ code: 'not-found', message: 'That payment does not exist.' });
    }

    await authoriseTransactionAccess(ctx, user, transaction);

    const receipt = await ctx.db
      .query('paymentReceipts')
      .withIndex('by_transaction', (q) => q.eq('transactionId', transaction._id))
      .first();

    return {
      ...presentTransaction(transaction),
      receiptNumber: receipt?.receiptNumber,
    };
  },
});

/**
 * Complete a viewing-pass purchase in a provider's sandbox mode. The caller
 * must own the transaction; the server builds and verifies a signed sandbox
 * callback through the same settlement path used by provider notifications.
 */
export const simulateSandboxPassPayment = mutation({
  args: { reference: v.string(), token: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const transaction = await findByReference(ctx, args.reference);
    const provider = transaction ? findAdapter(transaction.provider) : undefined;

    if (
      !transaction ||
      transaction.userId !== user._id ||
      transaction.purpose !== 'viewing-pass' ||
      transaction.mode !== 'sandbox' ||
      provider?.mode !== 'sandbox'
    ) {
      throw new ConvexError({
        code: 'unavailable',
        message: 'Test completion is available only for your sandbox viewing-pass payment.',
      });
    }

    if (transaction.status === 'succeeded') {
      return { accepted: true, status: 'succeeded' };
    }
    if (!['pending', 'processing'].includes(transaction.status)) {
      throw new ConvexError({
        code: 'conflict',
        message: 'This payment can no longer be completed.',
      });
    }

    const callback = await buildSandboxCallback({
      provider: provider.key,
      reference: transaction.reference,
      status: 'succeeded',
      amount: transaction.amount,
      currency: transaction.currency,
    });

    return applyProviderCallback._handler(ctx as never, {
      provider: provider.key,
      rawBody: callback.rawBody,
      headers: callback.headers,
    });
  },
});

/**
 * The payments a person or an agency has made or is waiting on.
 */
export const listPaymentHistory = query({
  args: {
    agencyId: v.optional(v.id('agencies')),
    status: v.optional(v.string()),
    limit: v.optional(v.number()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const limit = Math.min(Math.max(args.limit ?? 50, 1), 200);

    let transactions: TransactionDoc[];

    if (args.agencyId) {
      await requireAgencyAccess(ctx, user, args.agencyId, 'payment:record');
      transactions = await ctx.db
        .query('paymentTransactions')
        .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId!))
        .collect();
    } else {
      transactions = await ctx.db
        .query('paymentTransactions')
        .withIndex('by_user', (q) => q.eq('userId', user._id))
        .collect();
    }

    const filtered = transactions
      .filter((transaction) => (args.status ? transaction.status === args.status : true))
      .sort((left, right) => right.createdAt - left.createdAt)
      .slice(0, limit);

    return filtered.map((transaction) => presentTransaction(transaction));
  },
});

/**
 * The receipt for a payment.
 *
 * A receipt only exists for a payment the provider confirmed.
 */
export const getPaymentReceipt = query({
  args: {
    reference: v.string(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const transaction = await findByReference(ctx, args.reference);

    if (!transaction) {
      throw new ConvexError({ code: 'not-found', message: 'That payment does not exist.' });
    }

    await authoriseTransactionAccess(ctx, user, transaction);

    if (transaction.status !== 'succeeded') {
      throw new ConvexError({
        code: 'conflict',
        message: 'A receipt is only issued for a payment that has been confirmed.',
      });
    }

    const stored = await ctx.db
      .query('paymentReceipts')
      .withIndex('by_transaction', (q) => q.eq('transactionId', transaction._id))
      .first();

    const receipt = buildReceipt({
      reference: transaction.reference,
      purpose: transaction.purpose,
      provider: transaction.provider,
      amount: transaction.amount,
      currency: transaction.currency as never,
      payerName: transaction.payerName,
      payerPhone: transaction.payerPhone,
      paidAt: transaction.settledAt ?? transaction.createdAt,
    });

    return {
      ...receipt,
      receiptNumber: stored?.receiptNumber ?? receipt.receiptNumber,
    };
  },
});

/** Verify a receipt from its public receipt number. Only platform auditors may use this lookup. */
export const verifyPaymentReceipt = query({
  args: { receiptNumber: v.string(), token: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requirePlatformPermission(user, 'audit:read');

    const receipt = await ctx.db
      .query('paymentReceipts')
      .withIndex('by_number', (q) => q.eq('receiptNumber', args.receiptNumber.trim()))
      .first();
    if (!receipt) return { valid: false as const };

    const transaction = await ctx.db.get(receipt.transactionId);
    const valid =
      transaction?.status === 'succeeded' && transaction.reference === receipt.reference;
    return {
      valid,
      receiptNumber: receipt.receiptNumber,
      reference: receipt.reference,
      purpose: receipt.purpose,
      provider: receipt.provider,
      amount: receipt.amount,
      currency: receipt.currency,
      paidAt: receipt.paidAt,
      status: transaction?.status ?? 'missing',
    };
  },
});

/* -------------------------------------------------------------------------- */
/* Callbacks                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * What the gateway says about a callback.
 *
 * Every path returns the same shape, so a caller never has to ask which kind
 * of answer it got before it can read it.
 */
export interface CallbackOutcome {
  /** Whether the callback was applied to the payment. */
  accepted: boolean;
  /** Whether this callback had already been delivered. */
  duplicate: boolean;
  /** The payment the callback was about. */
  reference: string;
  /** Where the payment is now. */
  status: PaymentStatus;
  /** Why the callback was refused, when it was. */
  reason?: string;
  /** The entitlement a settled viewing pass created. */
  entitlementId?: string;
  /** How many credits that pass granted. */
  credits?: number;
}

/**
 * Receive a provider's callback.
 *
 * This function is public — a provider on the internet has to be able to reach
 * it — and it is protected by the signature rather than by a session. The
 * signature is checked here, on the server, against the secret the provider
 * signs with. A callback without a valid signature changes nothing, and the
 * attempt is recorded.
 *
 * Nothing about the *content* of the callback is trusted beyond its
 * signature. The amount is checked against what was asked for, and the state
 * the payment may move to is checked against the state machine.
 */
// Verify provider state outside the database transaction; settle atomically.
export const handleProviderCallback = action({
  args: {
    provider: v.string(),
    rawBody: v.string(),
    headers: v.optional(v.record(v.string(), v.string())),
  },
  handler: async (ctx, args): Promise<CallbackOutcome> => {
    const adapter = findAdapter(args.provider);
    if (!adapter)
      throw new ConvexError({
        code: 'not-found',
        message: 'That payment provider is not known to this platform.',
      });
    const verification = await adapter.verifyCallback({
      rawBody: args.rawBody,
      headers: normaliseHeaders(args.headers),
    });
    let verifiedStatus;
    if (
      verification.ok &&
      adapter.key === 'flutterwave' &&
      adapter.mode === 'live' &&
      verification.event.status === 'succeeded'
    ) {
      verifiedStatus = await adapter.query({
        reference: verification.event.reference,
        providerReference: verification.event.providerReference,
      });
      if (verifiedStatus.status !== 'succeeded') {
        throw new ConvexError({
          code: 'unavailable',
          message: 'Flutterwave has not verified this payment as successful.',
        });
      }
    }
    return ctx.runMutation(makeFunctionReference<'mutation'>('payments:applyProviderCallback'), {
      ...args,
      ...(verifiedStatus ? { verifiedStatus } : {}),
    });
  },
});

export const applyProviderCallback = internalMutation({
  args: {
    provider: v.string(),
    /** The body exactly as it arrived. */
    rawBody: v.string(),
    /** The headers that came with it, keyed by lower-case name. */
    headers: v.optional(v.record(v.string(), v.string())),
    verifiedStatus: v.optional(v.any()),
  },
  handler: async (ctx, args): Promise<CallbackOutcome> => {
    const adapter = findAdapter(args.provider);

    if (!adapter) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That payment provider is not known to this platform.',
      });
    }

    const timestamp = now();
    const headers = normaliseHeaders(args.headers);

    const verification = await adapter.verifyCallback({
      rawBody: args.rawBody,
      headers,
    });

    if (!verification.ok) {
      await recordEvent(ctx, {
        transactionId: undefined,
        reference: '',
        provider: adapter.key,
        type: 'callback',
        outcome: 'rejected',
        reason: verification.reason,
        payload: { bodyLength: args.rawBody.length },
        receivedAt: timestamp,
      });

      throw new ConvexError({
        code: 'unauthorized',
        message: verification.reason,
      });
    }

    const event = verification.event;
    if (adapter.key === 'flutterwave' && adapter.mode === 'live' && event.status === 'succeeded') {
      if (args.verifiedStatus?.status !== 'succeeded') {
        throw new ConvexError({
          code: 'unauthorized',
          message: 'Server-side payment verification is required.',
        });
      }
      event.amount = args.verifiedStatus.amount;
      event.currency = args.verifiedStatus.currency;
      event.providerReference = args.verifiedStatus.providerReference;
    }
    // A redelivered callback is the same bytes, so the digest of the body is
    // the same. A notification that says something new differs in at least one
    // byte. The provider's own event id is kept for the record, but the body
    // is what decides whether this is a repeat — some providers reuse one
    // identifier across every notification about the same payment.
    const key = providerEventKey(adapter.key, contentDigest(args.rawBody));

    // A callback the provider has already delivered changes nothing.
    const seen = await ctx.db
      .query('paymentEvents')
      .withIndex('by_event_key', (q) => q.eq('eventKey', key))
      .first();

    if (seen) {
      await recordEvent(ctx, {
        transactionId: seen.transactionId,
        reference: seen.reference,
        provider: adapter.key,
        type: 'callback',
        outcome: 'duplicate',
        reason: `The provider already delivered this event as "${seen.providerEventId}".`,
        status: seen.status,
        receivedAt: timestamp,
      });

      return {
        accepted: false,
        duplicate: true,
        reference: seen.reference,
        status: (seen.status as PaymentStatus | undefined) ?? 'pending',
      };
    }

    const transaction = await findByReference(ctx, event.reference);

    if (!transaction) {
      await recordEvent(ctx, {
        transactionId: undefined,
        reference: event.reference,
        provider: adapter.key,
        type: 'callback',
        outcome: 'ignored',
        reason: 'The callback names a payment this platform has no record of.',
        providerEventId: event.eventId,
        eventKey: key,
        status: event.status,
        receivedAt: timestamp,
      });

      return {
        accepted: false,
        duplicate: false,
        reference: event.reference,
        status: event.status,
        reason: 'unknown-payment',
      };
    }

    if (transaction.provider !== adapter.key) {
      await recordEvent(ctx, {
        transactionId: transaction._id,
        reference: transaction.reference,
        provider: adapter.key,
        type: 'callback',
        outcome: 'rejected',
        reason: 'The callback provider does not match the payment provider.',
        receivedAt: timestamp,
      });
      return {
        accepted: false,
        duplicate: false,
        reference: transaction.reference,
        status: transaction.status,
        reason: 'provider-mismatch',
      };
    }

    const outcome = await applyProviderEvent(ctx, transaction, event, {
      providerEventId: event.eventId,
      eventKey: key,
      receivedAt: timestamp,
    });

    return outcome;
  },
});

/* -------------------------------------------------------------------------- */
/* Server-side checks                                                            */
/* -------------------------------------------------------------------------- */

/**
 * Ask the provider what happened to a payment, and apply the answer.
 *
 * This is the answer to "the browser says it paid". The browser's claim is
 * never used: the server asks the provider, and the provider's answer — which
 * is checked in the same way a callback is — is what moves the payment.
 */
const preparePaymentStatusSyncRef = makeFunctionReference<'query'>(
  'payments:preparePaymentStatusSync',
);
const applyPaymentStatusSyncRef = makeFunctionReference<'mutation'>(
  'payments:applyPaymentStatusSync',
);
const preparePaymentRefundRef = makeFunctionReference<'query'>('payments:preparePaymentRefund');
const commitPaymentRefundRef = makeFunctionReference<'mutation'>('payments:commitPaymentRefund');

export const preparePaymentStatusSync = internalQuery({
  args: {
    reference: v.string(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const transaction = await findByReference(ctx, args.reference);

    if (!transaction) {
      throw new ConvexError({ code: 'not-found', message: 'That payment does not exist.' });
    }

    await authoriseTransactionAccess(ctx, user, transaction);

    const adapter = findAdapter(transaction.provider);

    if (!adapter) {
      throw new ConvexError({ code: 'not-found', message: 'That payment provider is not known.' });
    }

    if (!adapter.capabilities.statusChecks) {
      throw new ConvexError({
        code: 'unavailable',
        message: `${adapter.label} cannot be asked about a payment. It confirms payments by callback.`,
      });
    }

    return {
      reference: transaction.reference,
      provider: transaction.provider,
      providerReference: transaction.providerReference,
    };
  },
});

export const applyPaymentStatusSync = internalMutation({
  args: {
    reference: v.string(),
    status: v.string(),
    amount: v.optional(v.number()),
    currency: v.optional(v.string()),
    providerReference: v.optional(v.string()),
    reason: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const transaction = await findByReference(ctx, args.reference);

    if (!transaction) {
      throw new ConvexError({ code: 'not-found', message: 'That payment does not exist.' });
    }

    await authoriseTransactionAccess(ctx, user, transaction);

    const timestamp = now();
    const event: ProviderEvent = {
      eventId: `sync-${transaction.reference}-${timestamp}`,
      reference: transaction.reference,
      status: args.status as ProviderEvent['status'],
      amount: args.amount,
      currency: args.currency as Currency | undefined,
      providerReference: args.providerReference,
      reason: args.reason,
    };

    return applyProviderEvent(ctx, transaction, event, {
      providerEventId: undefined,
      eventKey: undefined,
      receivedAt: timestamp,
      type: 'status-check',
    });
  },
});

/**
 * Ask the provider what happened to a payment, and apply the answer.
 *
 * This is the answer to "the browser says it paid". The browser's claim is
 * never used: the server asks the provider, and the provider's answer — which
 * is checked in the same way a callback is — is what moves the payment.
 */
export const syncPaymentStatus = action({
  args: {
    reference: v.string(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const prep = (await ctx.runQuery(preparePaymentStatusSyncRef, args)) as {
      reference: string;
      provider: PaymentProviderKey;
      providerReference?: string;
    };

    const adapter = findAdapter(prep.provider);

    if (!adapter || !adapter.capabilities.statusChecks) {
      throw new ConvexError({
        code: 'unavailable',
        message: 'That payment provider cannot be asked about a payment.',
      });
    }

    const outcome = await adapter.query({
      reference: prep.reference,
      providerReference: prep.providerReference,
    });

    return ctx.runMutation(applyPaymentStatusSyncRef, {
      reference: prep.reference,
      status: outcome.status,
      amount: outcome.amount,
      currency: outcome.currency,
      providerReference: outcome.providerReference,
      reason: outcome.reason,
      token: args.token,
    });
  },
});

/* -------------------------------------------------------------------------- */
/* Refunds                                                                        */
/* -------------------------------------------------------------------------- */

export const preparePaymentRefund = internalQuery({
  args: {
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const input = refundPaymentSchema.parse(args.input);

    const transaction = await findByReference(ctx, input.reference);

    if (!transaction) {
      throw new ConvexError({ code: 'not-found', message: 'That payment does not exist.' });
    }

    await authoriseTransactionAccess(ctx, user, transaction);

    if (!transaction.agencyId) {
      throw new ConvexError({
        code: 'forbidden',
        message: 'This payment does not belong to an agency that can refund it.',
      });
    }

    await requireAgencyAccess(ctx, user, transaction.agencyId, 'payment:record');

    if (transaction.status !== 'succeeded' && transaction.status !== 'partially-refunded') {
      throw new ConvexError({
        code: 'conflict',
        message: 'Only a settled payment can be refunded.',
      });
    }

    const outstanding = transaction.amount - transaction.refundedAmount;
    const amount = input.amount ?? outstanding;

    if (amount <= 0 || amount > outstanding) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: `That payment has ${outstanding} left to refund.`,
      });
    }

    const adapter = findAdapter(transaction.provider);

    if (!adapter) {
      throw new ConvexError({ code: 'not-found', message: 'That payment provider is not known.' });
    }

    return {
      reference: transaction.reference,
      provider: transaction.provider,
      providerReference: transaction.providerReference,
      amount,
      currency: transaction.currency,
      reason: input.reason,
    };
  },
});

export const commitPaymentRefund = internalMutation({
  args: {
    input: v.any(),
    outcome: v.object({
      status: v.union(v.literal('pending'), v.literal('succeeded'), v.literal('failed')),
      providerReference: v.optional(v.string()),
      reason: v.optional(v.string()),
    }),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const input = refundPaymentSchema.parse(args.input);

    const transaction = await findByReference(ctx, input.reference);

    if (!transaction) {
      throw new ConvexError({ code: 'not-found', message: 'That payment does not exist.' });
    }

    await authoriseTransactionAccess(ctx, user, transaction);

    if (!transaction.agencyId) {
      throw new ConvexError({
        code: 'forbidden',
        message: 'This payment does not belong to an agency that can refund it.',
      });
    }

    await requireAgencyAccess(ctx, user, transaction.agencyId, 'payment:record');

    if (transaction.status !== 'succeeded' && transaction.status !== 'partially-refunded') {
      throw new ConvexError({
        code: 'conflict',
        message: 'Only a settled payment can be refunded.',
      });
    }

    const outstanding = transaction.amount - transaction.refundedAmount;
    const amount = input.amount ?? outstanding;

    if (amount <= 0 || amount > outstanding) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: `That payment has ${outstanding} left to refund.`,
      });
    }

    const timestamp = now();
    const refundReference = `RFD-${transaction.reference}-${transaction.refundedAmount + amount}`;
    const outcome = args.outcome;

    const refundId = await ctx.db.insert('paymentRefunds', {
      transactionId: transaction._id,
      reference: transaction.reference,
      provider: transaction.provider,
      refundReference,
      providerReference: outcome.providerReference,
      amount,
      currency: transaction.currency,
      status: outcome.status,
      kind: 'refund',
      reason: input.reason,
      requestedByUserId: user._id,
      initiatedAt: timestamp,
      settledAt: outcome.status === 'succeeded' ? timestamp : undefined,
      createdAt: timestamp,
    });

    if (outcome.status === 'failed') {
      await writeAudit(ctx, {
        actorUserId: user._id,
        agencyId: transaction.agencyId,
        action: 'payment.refund-failed',
        entityType: 'paymentTransaction',
        entityId: transaction._id,
        metadata: { amount, reason: outcome.reason },
        severity: 'warning',
        outcome: 'failure',
      });

      throw new ConvexError({
        code: 'unavailable',
        message: outcome.reason ?? 'The refund could not be started.',
      });
    }

    const refundedAmount = transaction.refundedAmount + amount;
    const fullyRefunded = refundedAmount >= transaction.amount;

    await ctx.db.patch(transaction._id, {
      refundedAmount,
      status: fullyRefunded ? 'refunded' : 'partially-refunded',
      updatedAt: timestamp,
    });

    // A refunded pass gives its credits back, so the credits and the money
    // tell the same story.
    if (transaction.purpose === 'viewing-pass' && transaction.entitlementId) {
      await revokeViewingPassEntitlement(ctx, transaction, user._id, { amount, force: false });
    }

    await recordEvent(ctx, {
      transactionId: transaction._id,
      reference: transaction.reference,
      provider: transaction.provider,
      type: 'refund',
      outcome: 'accepted',
      reason: outcome.reason,
      receivedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: transaction.agencyId,
      action: 'payment.refund',
      entityType: 'paymentTransaction',
      entityId: transaction._id,
      metadata: { amount, refundId, manual: outcome.status === 'pending' },
    });

    return {
      refundId: refundId as string,
      refundReference,
      amount,
      status: outcome.status,
      manual: outcome.status === 'pending',
      reason: outcome.reason,
    };
  },
});

/**
 * Return money.
 *
 * Where the provider can do it itself, the refund is asked for. Where it
 * cannot — MTN and Airtel have no refund call in their collection API — the
 * refund is recorded as one an administrator has to complete, because the
 * customer is owed the money either way.
 */
export const requestRefund = action({
  args: {
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const prep = (await ctx.runQuery(preparePaymentRefundRef, args)) as {
      reference: string;
      provider: PaymentProviderKey;
      providerReference?: string;
      amount: number;
      currency: string;
      reason?: string;
    };

    const adapter = findAdapter(prep.provider);

    if (!adapter) {
      throw new ConvexError({ code: 'not-found', message: 'That payment provider is not known.' });
    }

    let outcome: {
      status: 'pending' | 'succeeded' | 'failed';
      providerReference?: string;
      reason?: string;
    };

    if (adapter.capabilities.refunds) {
      try {
        outcome = await adapter.refund({
          reference: prep.reference,
          providerReference: prep.providerReference,
          amount: prep.amount,
          currency: prep.currency as never,
          reason: prep.reason ?? 'Refund requested',
        });
      } catch (error) {
        outcome = { status: 'failed', reason: describe(error) };
      }
    } else {
      outcome = {
        status: 'pending',
        reason:
          `${adapter.label} cannot return money through this gateway. ` +
          'The refund has been recorded and an administrator must complete it.',
      };
    }

    return ctx.runMutation(commitPaymentRefundRef, {
      input: args.input,
      outcome,
      token: args.token,
    });
  },
});

/* -------------------------------------------------------------------------- */
/* Applying an event                                                              */
/* -------------------------------------------------------------------------- */

/**
 * Apply a provider's event to a payment.
 *
 * This is the only place a payment's state changes because a provider said
 * so. It does the same three things every time:
 *
 *  1. checks the move is legal;
 *  2. checks the money is the money that was asked for;
 *  3. runs the consequences — the settlement, the credits, the receipt, the
 *     bill — exactly once.
 */
async function applyProviderEvent(
  ctx: MutationCtx,
  transaction: TransactionDoc,
  event: ProviderEvent,
  context: {
    providerEventId?: string;
    eventKey?: string;
    receivedAt: number;
    type?: 'callback' | 'status-check';
  },
): Promise<CallbackOutcome> {
  const timestamp = context.receivedAt;
  const wasSucceeded = transaction.status === 'succeeded';

  const record = {
    transactionId: transaction._id,
    reference: transaction.reference,
    provider: transaction.provider,
    type: context.type ?? ('callback' as const),
    providerEventId: context.providerEventId,
    eventKey: context.eventKey,
    receivedAt: timestamp,
  };

  // A successful status is not proof of an amount or currency. Fail closed
  // without changing the original payment or granting any benefits.
  if (
    event.status === 'succeeded' &&
    (!Number.isSafeInteger(event.amount) ||
      event.amount! <= 0 ||
      event.currency !== transaction.currency)
  ) {
    const reason = 'The provider must confirm a valid amount and the payment currency.';
    await recordEvent(ctx, { ...record, outcome: 'rejected', reason, status: event.status });
    return {
      accepted: false,
      duplicate: false,
      reference: transaction.reference,
      status: transaction.status,
      reason,
    };
  }

  // The money has to be the money that was asked for.
  if (
    event.status === 'succeeded' &&
    event.amount !== undefined &&
    event.amount !== transaction.amount
  ) {
    const reason =
      `The provider settled ${event.amount} but the payment was for ${transaction.amount}. ` +
      'No benefits were granted.';

    await recordSettlement(ctx, {
      transaction,
      amount: event.amount,
      providerReference: event.providerReference,
      settledAt: timestamp,
      source: 'callback',
    });

    await ctx.db.patch(transaction._id, {
      status: 'failed',
      failureReason: reason,
      updatedAt: timestamp,
    });

    await recordEvent(ctx, {
      ...record,
      outcome: 'rejected',
      reason,
      status: 'failed',
      payload: event.raw,
    });

    return {
      accepted: false,
      duplicate: false,
      reference: transaction.reference,
      status: 'failed',
      reason,
    };
  }

  if (!canTransition(transaction.status, event.status)) {
    const reason = `A payment that is ${transaction.status} cannot become ${event.status}.`;

    await recordEvent(ctx, {
      ...record,
      outcome: 'rejected',
      reason,
      status: event.status,
      payload: event.raw,
    });

    return {
      accepted: false,
      duplicate: false,
      reference: transaction.reference,
      status: transaction.status,
      reason,
    };
  }

  if (event.status === transaction.status) {
    await recordEvent(ctx, {
      ...record,
      outcome: 'accepted',
      status: event.status,
      payload: event.raw,
    });

    return {
      accepted: true,
      duplicate: false,
      reference: transaction.reference,
      status: transaction.status,
    };
  }

  await ctx.db.patch(transaction._id, {
    status: event.status,
    providerReference: event.providerReference ?? transaction.providerReference,
    failureReason:
      event.status === 'failed' ? (event.reason ?? 'The payment was declined.') : undefined,
    settledAt: event.status === 'succeeded' ? timestamp : transaction.settledAt,
    updatedAt: timestamp,
  });

  // A viewing that was never paid for gives its slot back to the agency.
  if (event.status === 'failed' || event.status === 'cancelled') {
    await releaseUnpaidViewing(ctx, transaction, timestamp);
  }

  let entitlementId: string | undefined;
  let credits: number | undefined;

  const settledTransaction: TransactionDoc = {
    ...transaction,
    status: event.status,
    providerReference: event.providerReference ?? transaction.providerReference,
    settledAt: event.status === 'succeeded' ? timestamp : transaction.settledAt,
  };

  if (event.status === 'succeeded' && !wasSucceeded) {
    await recordSettlement(ctx, {
      transaction: settledTransaction,
      amount: event.amount ?? transaction.amount,
      providerReference: event.providerReference,
      settledAt: timestamp,
      source: context.type === 'status-check' ? 'status-check' : 'callback',
    });

    const grant = await grantBenefits(
      ctx,
      settledTransaction,
      timestamp,
      event.amount ?? transaction.amount,
    );
    entitlementId = grant?.entitlementId;
    credits = grant?.credits;

    await issueReceipt(ctx, settledTransaction, timestamp);
    await applyToRelatedRecord(ctx, settledTransaction, timestamp);
  }

  if (event.status === 'reversed' || event.status === 'refunded') {
    if (transaction.purpose === 'viewing-pass' && transaction.entitlementId) {
      // A reversal means the payment never happened, so the whole pass goes.
      await revokeViewingPassEntitlement(ctx, transaction, undefined, {
        amount: transaction.amount,
        force: true,
      });
    }
  }

  await recordEvent(ctx, {
    ...record,
    outcome: 'accepted',
    status: event.status,
    payload: event.raw,
  });

  return {
    accepted: true,
    duplicate: false,
    reference: transaction.reference,
    status: event.status,
    entitlementId,
    credits,
  };
}

/**
 * Give the payer what the payment was for.
 *
 * For a viewing pass this is the credits — and it happens here, after the
 * provider's amount has been checked, and nowhere else. For everything else
 * it is the record of the payment itself.
 */
async function grantBenefits(
  ctx: MutationCtx,
  transaction: TransactionDoc,
  timestamp: number,
  settledAmount: number,
): Promise<{ entitlementId: string; credits: number } | undefined> {
  if (transaction.purpose === 'viewing-fee') {
    await confirmPaidViewing(ctx, transaction, timestamp, settledAmount);
    return undefined;
  }

  if (transaction.purpose !== 'viewing-pass') return undefined;

  // A pass that has already been granted its credits is not granted them
  // again, however many times the provider says it settled.
  if (transaction.entitlementId) {
    const entitlement = await ctx.db.get(transaction.entitlementId);
    return entitlement
      ? { entitlementId: entitlement._id as string, credits: entitlement.creditsTotal }
      : undefined;
  }

  if (!transaction.relatedId) {
    throw new ConvexError({
      code: 'invalid-argument',
      message: 'This payment has no viewing pass attached to it.',
    });
  }

  const pkg = await ctx.db.get(transaction.relatedId as Id<'viewingPackages'>);

  if (!pkg) {
    throw new ConvexError({ code: 'not-found', message: 'That viewing pass no longer exists.' });
  }

  if (pkg.price !== transaction.amount) {
    throw new ConvexError({
      code: 'conflict',
      message: 'The price of that viewing pass has changed since the payment was started.',
    });
  }

  if (!transaction.userId) {
    throw new ConvexError({
      code: 'invalid-argument',
      message: 'This payment has no account attached to it.',
    });
  }

  const settlement = await issueViewingPassEntitlement(ctx, {
    package: pkg,
    userId: transaction.userId,
    paymentId: transaction._id,
    reference: transaction.reference,
    performedByUserId: transaction.userId,
  });

  await ctx.db.patch(transaction._id, {
    entitlementId: settlement.entitlementId,
    updatedAt: timestamp,
  });

  return {
    entitlementId: settlement.entitlementId as string,
    credits: settlement.credits,
  };
}

/**
 * Give a paid viewing what the money bought.
 *
 * The booking was written when the customer paid, and it has been holding the
 * slot ever since. When the money settles, the booking is confirmed — and a
 * confirmed booking is what unlocks the exact address and the directions.
 *
 * The amount is checked against the fee the listing charged, so a provider
 * that settles a different figure never confirms a viewing.
 */
async function confirmPaidViewing(
  ctx: MutationCtx,
  transaction: TransactionDoc,
  timestamp: number,
  settledAmount: number,
): Promise<void> {
  if (!transaction.relatedId) {
    throw new ConvexError({
      code: 'invalid-argument',
      message: 'This payment has no viewing attached to it.',
    });
  }

  const booking = await ctx.db.get(transaction.relatedId as Id<'viewingBookings'>);

  if (!booking) {
    throw new ConvexError({ code: 'not-found', message: 'That viewing no longer exists.' });
  }

  const alreadyConfirmed = booking.status === 'confirmed' || booking.status === 'in-progress';

  if (
    !alreadyConfirmed &&
    booking.viewingFee !== undefined &&
    booking.viewingFee !== settledAmount
  ) {
    throw new ConvexError({
      code: 'conflict',
      message: 'The price of that viewing has changed since the payment was started.',
    });
  }

  await ctx.db.patch(booking._id, {
    status: alreadyConfirmed ? booking.status : 'confirmed',
    agentConfirmedAt: booking.agentConfirmedAt ?? timestamp,
    confirmedAt: booking.confirmedAt ?? timestamp,
    accessCode: booking.accessCode ?? createViewingAccessCode(),
    accessExpiresAt:
      booking.accessExpiresAt ?? booking.slotEnd ?? booking.scheduledFor + 30 * 60_000,
    updatedAt: timestamp,
  });
}

/**
 * Give the slot back when a viewing fee is not paid.
 *
 * The booking holds the agent's time from the moment the customer starts
 * paying. If the payment is declined or abandoned, that time has to go back to
 * the agency, or the slot is blocked by a customer who is never coming.
 */
async function releaseUnpaidViewing(
  ctx: MutationCtx,
  transaction: TransactionDoc,
  timestamp: number,
): Promise<void> {
  if (transaction.purpose !== 'viewing-fee') return;
  if (!transaction.relatedId) return;

  const booking = await ctx.db.get(transaction.relatedId as Id<'viewingBookings'>);
  if (!booking) return;

  // A booking that has already been confirmed is the agency's to cancel.
  if (booking.status !== 'requested') return;

  await ctx.db.patch(booking._id, {
    status: 'cancelled',
    cancelledAt: timestamp,
    cancellationReason: 'The viewing fee was not paid.',
    updatedAt: timestamp,
  });
}

/**
 * Take the credits back when the money is returned or reversed.
 *
 * The credits a refund takes back are the credits the money bought back: a
 * third of the price paid for a third of the credits. A full refund takes
 * them all, and a reversal — the provider undoing the payment — takes them
 * all whatever the amount, because the payment never happened.
 */
async function revokeViewingPassEntitlement(
  ctx: MutationCtx,
  transaction: TransactionDoc,
  performedByUserId: Id<'users'> | undefined,
  options: { amount: number; force: boolean },
): Promise<void> {
  if (!transaction.entitlementId) return;

  const entitlement = await ctx.db.get(transaction.entitlementId);
  if (!entitlement) return;

  const actor = performedByUserId ?? transaction.userId;
  if (!actor) return;

  const available = availableCredits({
    total: entitlement.creditsTotal,
    reserved: entitlement.creditsReserved,
    consumed: entitlement.creditsConsumed,
  });

  // The share of the credits that the returned money bought back.
  const share =
    transaction.amount > 0
      ? Math.floor((entitlement.creditsTotal * options.amount) / transaction.amount)
      : 0;

  const revoking = options.force ? available : Math.min(share, available);

  if (revoking <= 0) {
    if (options.force) {
      await ctx.db.patch(entitlement._id, { status: 'revoked', updatedAt: now() });
    }

    return;
  }

  const fullyRevoked = revoking >= entitlement.creditsTotal;

  await applyCreditMovement(ctx, {
    entitlement,
    reason: 'refund',
    amount: revoking,
    performedByUserId: actor,
    paymentId: transaction._id,
    reference: transaction.reference,
    status: fullyRevoked || options.force ? 'revoked' : undefined,
  });
}

/**
 * Record what the provider says it took.
 *
 * The settlement is the provider's side of the reconciliation. The key makes
 * sure the same line is never counted twice.
 */
async function recordSettlement(
  ctx: MutationCtx,
  input: {
    transaction: TransactionDoc;
    amount: number;
    providerReference?: string;
    settledAt: number;
    source: 'callback' | 'status-check' | 'statement' | 'manual';
  },
): Promise<void> {
  const key = settlementKey(input.transaction.provider, input.transaction.reference);

  const existing = await ctx.db
    .query('paymentSettlements')
    .withIndex('by_settlement_key', (q) => q.eq('settlementKey', key))
    .first();

  if (existing) return;

  await ctx.db.insert('paymentSettlements', {
    transactionId: input.transaction._id,
    reference: input.transaction.reference,
    provider: input.transaction.provider,
    settlementKey: key,
    providerReference: input.providerReference,
    amount: input.amount,
    currency: input.transaction.currency,
    settledAt: input.settledAt,
    source: input.source,
    createdAt: input.settledAt,
  });
}

/**
 * Write the receipt for a settled payment.
 */
async function issueReceipt(
  ctx: MutationCtx,
  transaction: TransactionDoc,
  timestamp: number,
): Promise<void> {
  const existing = await ctx.db
    .query('paymentReceipts')
    .withIndex('by_transaction', (q) => q.eq('transactionId', transaction._id))
    .first();

  if (existing) return;

  await ctx.db.insert('paymentReceipts', {
    transactionId: transaction._id,
    receiptNumber: generateReceiptNumber({ reference: transaction.reference, at: timestamp }),
    reference: transaction.reference,
    purpose: transaction.purpose,
    provider: transaction.provider,
    amount: transaction.amount,
    currency: transaction.currency,
    payerName: transaction.payerName,
    payerPhone: transaction.payerPhone,
    paidAt: timestamp,
    issuedAt: timestamp,
    createdAt: timestamp,
  });
}

/**
 * Apply a settled payment to the bill or subscription it was for.
 */
async function applyToRelatedRecord(
  ctx: MutationCtx,
  transaction: TransactionDoc,
  timestamp: number,
): Promise<void> {
  if (!transaction.relatedId) return;

  if (transaction.relatedType === 'rentInvoice') {
    const invoice = await ctx.db.get(transaction.relatedId as Id<'rentInvoices'>);
    if (!invoice) return;

    const amountPaid = invoice.amountPaid + transaction.amount;
    const balance = Math.max(0, invoice.balance - transaction.amount);

    await ctx.db.patch(invoice._id, {
      amountPaid,
      balance,
      status: balance <= 0 ? 'paid' : 'part-paid',
      paidAt: balance <= 0 ? timestamp : invoice.paidAt,
      updatedAt: timestamp,
    });

    return;
  }

  if (transaction.relatedType === 'transactionPayment') {
    const dealPayment = await ctx.db.get(transaction.relatedId as Id<'transactionPayments'>);
    if (!dealPayment) return;

    const amountPaid = dealPayment.amountPaid + transaction.amount;
    const paid = amountPaid >= dealPayment.amount;

    await ctx.db.patch(dealPayment._id, {
      amountPaid,
      status: paid ? 'paid' : 'partially-paid',
      paidAt: paid ? timestamp : dealPayment.paidAt,
      method: transaction.method,
      reference: transaction.reference,
      updatedAt: timestamp,
    });

    const deal = await ctx.db.get(dealPayment.transactionId);

    if (deal && deal.stage !== 'completed' && deal.stage !== 'cancelled') {
      const siblings = await ctx.db
        .query('transactionPayments')
        .withIndex('by_transaction', (q) => q.eq('transactionId', deal._id))
        .collect();

      const allPaid = siblings.every((sibling) =>
        sibling._id === dealPayment._id ? paid : sibling.status === 'paid',
      );

      if (allPaid) {
        await ctx.db.patch(deal._id, {
          stage: 'awaiting-payment',
          updatedAt: timestamp,
        });
      }

      if (deal.leadAgentId) {
        await ctx.db.insert('notifications', {
          userId: deal.leadAgentId,
          agencyId: deal.agencyId,
          type: 'payment',
          title: `Final payment received for ${deal.title}`,
          body: `${transaction.payerName ?? 'The client'} paid ${transaction.amount.toLocaleString('en-UG')} ${transaction.currency} (Ref ${transaction.reference}).`,
          href: `/dashboard/transactions/${deal._id}`,
          isRead: false,
          createdAt: timestamp,
        });
      }
    }

    return;
  }

  if (transaction.relatedType === 'subscription') {
    const subscription = await ctx.db.get(transaction.relatedId as Id<'subscriptions'>);
    if (!subscription) return;

    // The money has arrived and the provider has said so, so the bill is paid,
    // the ledger is written and the subscription moves into the period it has
    // paid for. The platform says all of that on its own — there is no step in
    // which somebody confirms that the payment really happened.
    await settleSubscriptionPayment(ctx, {
      subscription,
      amount: transaction.amount,
      currency: transaction.currency,
      provider: transaction.provider,
      providerReference: transaction.providerReference ?? transaction.reference,
      method: transaction.method,
      paymentReference: transaction.reference,
      timestamp,
    });

    return;
  }
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                        */
/* -------------------------------------------------------------------------- */

/**
 * Find a payment by its reference.
 */
async function findByReference(ctx: Ctx, reference: string): Promise<TransactionDoc | null> {
  return ctx.db
    .query('paymentTransactions')
    .withIndex('by_reference', (q) => q.eq('reference', reference))
    .unique();
}

/**
 * Whether a person may see a payment.
 *
 * The payer may, the agency it is for may, and so may platform staff.
 */
async function authoriseTransactionAccess(
  ctx: Ctx,
  user: Doc<'users'>,
  transaction: TransactionDoc,
): Promise<void> {
  if (transaction.userId === user._id) return;

  if (transaction.agencyId) {
    try {
      await requireAgencyAccess(ctx, user, transaction.agencyId, 'payment:record');
      return;
    } catch {
      // Fall through to the platform check below.
    }
  }

  await requirePlatformPermission(user, 'audit:read');
}

/**
 * Write a line into the payment event log.
 */
async function recordEvent(
  ctx: MutationCtx,
  event: {
    transactionId?: Id<'paymentTransactions'>;
    reference: string;
    provider: string;
    type: 'initiation' | 'callback' | 'status-check' | 'refund' | 'settlement' | 'reconciliation';
    providerEventId?: string;
    eventKey?: string;
    outcome: 'accepted' | 'rejected' | 'duplicate' | 'ignored';
    reason?: string;
    status?: string;
    payload?: unknown;
    receivedAt: number;
  },
): Promise<void> {
  await ctx.db.insert('paymentEvents', {
    transactionId: event.transactionId,
    reference: event.reference,
    provider: event.provider,
    type: event.type,
    providerEventId: event.providerEventId,
    eventKey: event.eventKey,
    outcome: event.outcome,
    reason: event.reason,
    status: event.status,
    payload: event.payload,
    receivedAt: event.receivedAt,
  });
}

/**
 * Put the headers into the lower-case shape the adapters expect.
 */
function normaliseHeaders(headers: Record<string, string> | undefined): Record<string, string> {
  const normalised: Record<string, string> = {};

  for (const [name, value] of Object.entries(headers ?? {})) {
    normalised[name.toLowerCase()] = value;
  }

  return normalised;
}

/**
 * A readable description of a thrown value.
 */
function describe(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

/**
 * The provider key, for callers that hold one.
 */
export type { PaymentProviderKey };
