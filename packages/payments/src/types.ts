/**
 * The payment vocabulary.
 *
 * Everything the platform knows about taking money is described here: the
 * providers it can talk to, the methods a payer can choose, the states a
 * payment can be in and the contract every provider adapter fulfils.
 *
 * This module is deliberately free of any provider's own dialect. MTN calls a
 * collection "request-to-pay", Airtel calls it a "collection", a card gateway
 * calls it a "charge" — none of those words appear below. The gateway speaks
 * one language, and each adapter translates into and out of its provider's.
 *
 * That is what makes the gateway *provider-independent*: adding a provider is
 * a new adapter, never a new branch through the payment code.
 */
import { IN_APP_PAYMENT_METHODS, IN_APP_PAYMENT_METHOD_LABELS } from '@webinfo-net/shared';
import type { Currency } from '@webinfo-net/shared';

/* -------------------------------------------------------------------------- */
/* Providers                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * The payment providers the platform can talk to.
 *
 * `flutterwave` is an aggregator: one provider behind it reaches cards, mobile
 * money and USSD, so it covers more than one of the methods below at once.
 */
export const PAYMENT_PROVIDERS = [
  'mtn-momo',
  'airtel-money',
  'bank',
  'card',
  'flutterwave',
] as const;

/** The key of a payment provider. */
export type PaymentProviderKey = (typeof PAYMENT_PROVIDERS)[number];

/**
 * Whether a provider is running against real money.
 *
 * - `live` — the provider's own production API, with real credentials.
 * - `sandbox` — a safe simulation used for testing and for deployments that
 *   have no credentials yet. A sandbox payment never moves money.
 * - `disabled` — the provider is not available at all. Requests for it are
 *   refused rather than silently downgraded, because a customer must never be
 *   told a payment succeeded when it did not.
 */
export const PROVIDER_MODES = ['live', 'sandbox', 'disabled'] as const;

/** How a provider is running. */
export type ProviderMode = (typeof PROVIDER_MODES)[number];

/** What a provider can actually do. */
export interface ProviderCapabilities {
  /** The provider can return money. */
  refunds: boolean;
  /** The provider can undo a payment itself. */
  reversals: boolean;
  /** The provider calls back when a payment settles. */
  callbacks: boolean;
  /** The provider can be asked about a payment on demand. */
  statusChecks: boolean;
  /** The methods this provider accepts. */
  methods: readonly PaymentMethod[];
}

/* -------------------------------------------------------------------------- */
/* Methods                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * The ways a payer can hand over money.
 *
 * Every one of them is taken inside the app, by the app, on a rail the app can
 * see. The list itself lives in the shared package, because it is the platform's
 * payment vocabulary rather than this adapter contract's — and a platform that
 * named a fourth method in two places would be a platform that one of them
 * would forget.
 */
export const PAYMENT_METHODS = IN_APP_PAYMENT_METHODS;

/** A way of paying. */
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** The label the interface shows for a method. */
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = IN_APP_PAYMENT_METHOD_LABELS;

/* -------------------------------------------------------------------------- */
/* Status                                                                       */
/* -------------------------------------------------------------------------- */

/**
 * The states a payment can be in.
 *
 * - `pending` — the intent to pay is recorded; no money has moved.
 * - `processing` — the provider has the payment and is working on it.
 * - `succeeded` — the provider confirmed the money arrived.
 * - `failed` — the provider refused it. Final: the payer starts a new one.
 * - `cancelled` — the payer walked away. Final.
 * - `refunded` — the money was returned in full.
 * - `partially-refunded` — some of the money was returned.
 * - `reversed` — the provider undid the payment itself.
 */
export const PAYMENT_STATUSES = [
  'pending',
  'processing',
  'succeeded',
  'failed',
  'cancelled',
  'refunded',
  'partially-refunded',
  'reversed',
] as const;

/** The state of a payment. */
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/* -------------------------------------------------------------------------- */
/* Purposes                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * What the money is for.
 *
 * The purpose decides what a settled payment grants. It is recorded on every
 * transaction so that one ledger can serve all five uses without any of them
 * having to know about the others.
 */
export const PAYMENT_PURPOSES = [
  'viewing-pass',
  'viewing-fee',
  'rent',
  'agency-subscription',
  'property-management-fee',
  'authorized-transaction',
] as const;

/** What a payment is for. */
export type PaymentPurpose = (typeof PAYMENT_PURPOSES)[number];

/** The label the interface shows for a purpose. */
export const PAYMENT_PURPOSE_LABELS: Record<PaymentPurpose, string> = {
  'viewing-pass': 'Viewing pass',
  'viewing-fee': 'Viewing fee',
  rent: 'Rent',
  'agency-subscription': 'Agency subscription',
  'property-management-fee': 'Property management fee',
  'authorized-transaction': 'Authorised transaction',
};

/* -------------------------------------------------------------------------- */
/* The adapter contract                                                         */
/* -------------------------------------------------------------------------- */

/** A request to start a payment. */
export interface ProviderInitiateRequest {
  /** Our reference for the payment. It is the idempotency key. */
  reference: string;
  /** The amount, in the smallest unit of the currency. */
  amount: number;
  /** The currency the amount is in. */
  currency: Currency;
  /** How the payer is paying. */
  method: PaymentMethod;
  /** The payer, as the platform knows them. */
  payerId: string;
  /** The payer's name, for providers that print it on the receipt. */
  payerName?: string;
  /** The payer's phone number, for mobile money. */
  payerPhone?: string;
  /** The payer's email, for card payments and for receipts. */
  payerEmail?: string;
  /** A human-readable line shown on the payer's statement. */
  narration: string;
  /** Extra key/value data the provider should carry through. */
  metadata?: Record<string, string>;
}

/**
 * What the payer must do to complete the payment.
 *
 * The gateway never assumes a payer is in a browser, so the instruction is
 * data rather than a redirect: a mobile-money prompt is a message and a
 * number to dial, a card payment is a URL, a bank transfer is a set of steps.
 *
 * There is deliberately no "do this by hand" instruction. Every payment the
 * app takes has an instruction the payer can follow on their own phone, and an
 * instruction that sends somebody to an office is an instruction that sends
 * the payment out of the app.
 */
export type ProviderInstruction =
  | { kind: 'prompt'; message: string; dial?: string; ussd?: string }
  | { kind: 'redirect'; url: string; message?: string }
  | { kind: 'transfer'; instructions: string[]; accountReference: string };

/** The result of starting a payment. */
export interface ProviderInitiation {
  /** The provider's own identifier for the payment, when it has one. */
  providerReference?: string;
  /** What the payer must do. */
  instruction: ProviderInstruction;
  /** Whether the provider will call back when the payment settles. */
  expectsCallback: boolean;
  /** When the instruction stops being valid. */
  expiresAt?: number;
}

/**
 * A provider event, normalised.
 *
 * Every provider reports success differently. The adapter turns each dialect
 * into this shape, and the rest of the system only ever sees this shape.
 */
export interface ProviderEvent {
  /**
   * The provider's identifier for this event.
   *
   * This is the duplicate detector: a provider that delivers the same event
   * twice carries the same id, and the second delivery changes nothing.
   */
  eventId: string;
  /** Our reference for the payment the event is about. */
  reference: string;
  /** The state the payment has reached. */
  status: PaymentStatus;
  /** The amount the provider settled, when it says. */
  amount?: number;
  /** The currency the provider settled in, when it says. */
  currency?: Currency;
  /** The provider's identifier for the payment. */
  providerReference?: string;
  /** Why the payment failed, when it failed. */
  reason?: string;
  /** Anything worth keeping for the audit trail. */
  raw?: unknown;
}

/** The outcome of verifying a callback. */
export type CallbackVerification =
  { ok: true; event: ProviderEvent } | { ok: false; reason: string };

/** A raw callback, exactly as it arrived. */
export interface ProviderCallbackRequest {
  /** The body, untouched. Signatures cover the bytes, not a re-serialised object. */
  rawBody: string;
  /** The headers that came with it, keyed by lower-case header name. */
  headers: Record<string, string>;
}

/** A request to ask a provider about a payment. */
export interface ProviderStatusRequest {
  /** Our reference for the payment. */
  reference: string;
  /** The provider's own identifier, when we have one. */
  providerReference?: string;
}

/** What a provider says about a payment. */
export interface ProviderStatusOutcome {
  /** The state the payment has reached. */
  status: PaymentStatus;
  /** The provider's identifier for the payment. */
  providerReference?: string;
  /** The amount that settled. */
  amount?: number;
  /** Currency actually reported by the provider, never inferred from the request. */
  currency?: Currency;
  /** Why it failed, when it failed. */
  reason?: string;
  /** Anything worth keeping for the audit trail. */
  raw?: unknown;
}

/** A request to return money. */
export interface ProviderRefundRequest {
  /** Our reference for the payment being refunded. */
  reference: string;
  /** The provider's own identifier for the payment. */
  providerReference?: string;
  /** The amount to return. */
  amount: number;
  /** The currency of the refund. */
  currency: Currency;
  /** Why the money is being returned. */
  reason: string;
}

/** What a provider says about a refund. */
export interface ProviderRefundOutcome {
  /** Whether the refund is done, on its way or refused. */
  status: 'pending' | 'succeeded' | 'failed';
  /** The provider's identifier for the refund. */
  providerReference?: string;
  /** Why it was refused, when it was. */
  reason?: string;
  /** Anything worth keeping for the audit trail. */
  raw?: unknown;
}

/**
 * The contract every provider fulfils.
 *
 * The gateway calls these four methods and nothing else. Everything the rest
 * of the system needs to know about a provider — its label, whether it is
 * live, what it can do — is a property of the adapter, read from here.
 */
export interface PaymentProviderAdapter {
  /** The provider's key. */
  readonly key: PaymentProviderKey;
  /** The name shown in the interface. */
  readonly label: string;
  /** Whether the provider is live, sandboxed or unavailable. */
  readonly mode: ProviderMode;
  /** What the provider can do. */
  readonly capabilities: ProviderCapabilities;
  /** Start a payment. */
  initiate(request: ProviderInitiateRequest): Promise<ProviderInitiation>;
  /** Check a callback and turn it into a normalised event. */
  verifyCallback(request: ProviderCallbackRequest): Promise<CallbackVerification>;
  /** Ask what happened to a payment. */
  query(request: ProviderStatusRequest): Promise<ProviderStatusOutcome>;
  /** Return money, where the provider supports it. */
  refund(request: ProviderRefundRequest): Promise<ProviderRefundOutcome>;
}

/**
 * A provider as the interface shows it.
 *
 * This is what the payments screen and the administrator's dashboard read, and
 * it is safe to send to a browser: it carries no credentials and no secrets.
 */
export interface ProviderDescriptor {
  /** The provider's key. */
  key: PaymentProviderKey;
  /** The name shown in the interface. */
  label: string;
  /** Whether the provider is live, sandboxed or unavailable. */
  mode: ProviderMode;
  /** What the provider can do. */
  capabilities: ProviderCapabilities;
  /** Whether a payment can be started right now. */
  available: boolean;
  /** A note for the operator, e.g. which credential is missing. */
  note?: string;
}
