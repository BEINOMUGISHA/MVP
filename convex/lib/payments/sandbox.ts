/**
 * The sandbox.
 *
 * A sandbox payment has to be worth testing. That means the sandbox cannot be
 * a made-up format that only the sandbox understands — it has to speak each
 * provider's own wire format, signed with the same kind of secret, so that
 * the parsing and the signature check that run in production are exactly the
 * ones that run here.
 *
 * So the sandbox produces MTN notifications, Airtel notifications, bank
 * notifications and card notifications, each in the shape that provider
 * actually sends, each signed the way that provider actually signs. The
 * gateway cannot tell the difference, and neither can the test.
 */
import {
  computeHmacSignature,
  type PaymentProviderKey,
  type PaymentStatus,
} from '@webinfo-net/payments';

import { resolveProvider } from './config.js';
import { PROVIDER_DEFINITIONS } from './config.js';

/** A callback, ready to be delivered. */
export interface SandboxCallback {
  /** The body, exactly as a provider would send it. */
  rawBody: string;
  /** The headers that came with it. */
  headers: Record<string, string>;
}

/** What a sandbox callback should say. */
export interface SandboxCallbackInput {
  /** The provider that is meant to have sent it. */
  provider: PaymentProviderKey;
  /** The payment it is about. */
  reference: string;
  /** The state the payment has reached. */
  status: PaymentStatus;
  /** The amount that settled. */
  amount: number;
  /** The currency. */
  currency: string;
  /** The provider's own identifier. */
  providerReference?: string;
  /** The provider's identifier for this event. */
  eventId?: string;
  /** When the money arrived. */
  settledAt?: number;
}

/**
 * Build a callback in a provider's own format, signed the way that provider
 * signs.
 *
 * @throws when the provider has no sandbox secret to sign with, which means
 * the deployment is not running the sandbox.
 */
export async function buildSandboxCallback(input: SandboxCallbackInput): Promise<SandboxCallback> {
  const definition = PROVIDER_DEFINITIONS.find((candidate) => candidate.key === input.provider);

  if (!definition) {
    throw new Error(`"${input.provider}" is not a payment provider this platform supports.`);
  }

  const resolved = resolveProvider(definition);
  const secret = resolved.callbackSecret;

  if (!secret) {
    throw new Error(
      `The ${resolved.label} sandbox has no secret to sign with. ` +
        'Set PAYMENT_SANDBOX_SECRET to choose your own.',
    );
  }

  const eventId =
    input.eventId ?? `SBX-EVT-${input.reference.replace(/[^A-Za-z0-9]/g, '').slice(-12)}`;
  const providerReference =
    input.providerReference ?? `SBX-${input.reference.replace(/[^A-Za-z0-9]/g, '').slice(-12)}`;
  const settledAt = input.settledAt ?? Date.now();

  switch (input.provider) {
    case 'mtn-momo': {
      const body = JSON.stringify({
        externalId: input.reference,
        amount: String(input.amount),
        payerTel: '256700000001',
        currency: input.currency,
        status: mtnStatus(input.status),
        reason: input.status === 'failed' ? 'The payer declined the payment.' : null,
        payeeReference: input.reference,
        paymentId: providerReference,
      });

      return {
        rawBody: body,
        headers: { 'x-signature': await computeHmacSignature(body, secret) },
      };
    }

    case 'airtel-money': {
      const body = JSON.stringify({
        status: airtelStatus(input.status),
        transactionId: eventId,
        reference: input.reference,
        amount: input.amount,
        currency: input.currency,
        payment: {
          payer: { name: 'Sandbox Payer', number: '256700000001' },
          amount: input.amount,
          currency: input.currency,
        },
      });

      // Airtel authorises its callbacks with the secret in the header rather
      // than signing the body.
      return { rawBody: body, headers: { authorization: secret } };
    }

    case 'bank': {
      const body = JSON.stringify({
        eventId,
        reference: input.reference,
        amount: input.amount,
        currency: input.currency,
        status: bankStatus(input.status),
        settledAt,
        receipt: `BNK-${providerReference.slice(-8)}`,
        reason: input.status === 'failed' ? 'The transfer was not received.' : undefined,
      });

      return {
        rawBody: body,
        headers: { 'x-signature': await computeHmacSignature(body, secret) },
      };
    }

    case 'card': {
      const body = JSON.stringify({
        eventId,
        reference: input.reference,
        amount: input.amount,
        currency: input.currency,
        status: cardStatus(input.status),
        cardBrand: 'visa',
        last4: '4242',
        reason: input.status === 'failed' ? 'The card was declined.' : undefined,
      });

      return {
        rawBody: body,
        headers: { 'x-signature': await computeHmacSignature(body, secret) },
      };
    }

    case 'flutterwave': {
      // Flutterwave's v3 shape: an event name and the transaction.
      const body = JSON.stringify({
        event: flutterwaveEvent(input.status),
        data: {
          id: providerReference,
          tx_ref: input.reference,
          status: flutterwaveStatus(input.status),
          amount: input.amount,
          currency: input.currency,
          reason: input.status === 'failed' ? 'The payment was not completed.' : undefined,
        },
      });

      // Flutterwave v3 sends the secret hash itself in `verif-hash`.
      return { rawBody: body, headers: { 'verif-hash': secret } };
    }
  }
}

/** The platform's states, in MTN's words. */
function mtnStatus(status: PaymentStatus): string {
  switch (status) {
    case 'succeeded':
      return 'SUCCESSFUL';
    case 'failed':
      return 'FAILED';
    case 'cancelled':
      return 'CANCELED';
    case 'processing':
      return 'PENDING';
    default:
      return 'PENDING';
  }
}

/** The platform's states, in Airtel's words. */
function airtelStatus(status: PaymentStatus): string {
  switch (status) {
    case 'succeeded':
      return 'SUCCESS';
    case 'failed':
      return 'FAILURE';
    case 'processing':
      return 'PENDING';
    default:
      return 'PENDING';
  }
}

/** The platform's states, in the bank's words. */
function bankStatus(status: PaymentStatus): string {
  switch (status) {
    case 'succeeded':
      return 'settled';
    case 'failed':
      return 'failed';
    case 'cancelled':
      return 'cancelled';
    default:
      return 'pending';
  }
}

/** The platform's states, in the card gateway's words. */
function cardStatus(status: PaymentStatus): string {
  switch (status) {
    case 'succeeded':
      return 'succeeded';
    case 'failed':
      return 'failed';
    case 'cancelled':
      return 'cancelled';
    case 'refunded':
      return 'refunded';
    case 'reversed':
      return 'reversed';
    default:
      return 'pending';
  }
}

/** The platform's states, in Flutterwave's words. */
function flutterwaveStatus(status: PaymentStatus): string {
  switch (status) {
    case 'succeeded':
      return 'successful';
    case 'failed':
      return 'failed';
    case 'cancelled':
      return 'cancelled';
    case 'processing':
      return 'pending';
    case 'refunded':
      return 'refunded';
    default:
      return 'pending';
  }
}

/** The event name Flutterwave sends with a charge notification. */
function flutterwaveEvent(status: PaymentStatus): string {
  switch (status) {
    case 'succeeded':
      return 'charge.completed';
    case 'failed':
      return 'charge.failed';
    case 'cancelled':
      return 'charge.cancelled';
    default:
      return 'charge.pending';
  }
}
