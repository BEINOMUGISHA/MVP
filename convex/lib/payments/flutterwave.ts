/**
 * Flutterwave.
 *
 * Flutterwave is an aggregator: one provider behind it reaches cards, mobile
 * money, bank transfers and USSD, and it settles every one of them the same
 * way — a hosted checkout page that the payer is sent to and pays on.
 *
 * That shape is a good fit for this platform. The secret key never leaves the
 * server, the payer never types a card number into anything of ours, and the
 * callback arrives at the same provider-agnostic route every other provider
 * already uses.
 *
 * Two details are worth stating plainly, because both are places where an
 * integration silently charges the wrong amount or accepts a forged payment:
 *
 *  - **The amount is in the major unit.** The platform carries amounts in the
 *    smallest unit — whole shillings for UGX, cents for USD — and Flutterwave
 *    wants the major unit: 150,000 UGX is `150000`, and 1,999 cents is
 *    `19.99`. The conversion is in `flutterwaveAmount` below, and it is the
 *    difference between a viewing fee of 150,000 and one of 1,500.
 *
 *  - **The callback is authenticated, not merely well-formed.** Flutterwave v3
 *    sends the secret hash itself in the `verif-hash` header; v4 signs the raw
 *    body with that hash and sends `flutterwave-signature`. Both are checked
 *    here, and a notification carrying neither header is refused — there is no
 *    "unsigned but trusted" path.
 */
import { normalizeUgandanPhone } from '@webinfo-net/shared';

import {
  computeHmacSignature,
  timingSafeEqual,
  type CallbackVerification,
  type PaymentMethod,
  type PaymentProviderAdapter,
  type ProviderEvent,
  type ProviderInitiateRequest,
  type ProviderInitiation,
  type ProviderRefundOutcome,
  type ProviderStatusOutcome,
} from '@webinfo-net/payments';

import { requestJson } from './http.js';
import type { ResolvedProvider } from './config.js';

/** Where Flutterwave's API lives. */
const DEFAULT_BASE_URL = 'https://api.flutterwave.com/v3';

/**
 * The body Flutterwave posts when a payment settles.
 *
 * The v3 shape is `{ event, data }` and the v4 shape is `{ type, id, timestamp,
 * data }`. Both carry the transaction in `data`, so one interface covers them.
 */
interface FlutterwaveNotification {
  /** The v3 event name, e.g. "charge.completed". */
  event?: string;
  /** The v4 event type. */
  type?: string;
  /** The v4 event id. */
  id?: string | number;
  /** The transaction the notification is about. */
  data?: {
    id?: string | number;
    tx_ref?: string;
    txRef?: string;
    reference?: string;
    status?: string;
    amount?: number | string;
    currency?: string;
    customer?: { name?: string; email?: string; phonenumber?: string };
    reason?: string;
    [key: string]: unknown;
  };
}

/** What Flutterwave answers when a transaction is verified. */
interface FlutterwaveTransaction {
  id?: string | number;
  tx_ref?: string;
  status?: string;
  amount?: number | string;
  currency?: string;
  customer?: { name?: string; email?: string; phonenumber?: string };
}

/**
 * Build the Flutterwave adapter for a resolved provider.
 */
export function createFlutterwaveAdapter(provider: ResolvedProvider): PaymentProviderAdapter {
  const base = provider.baseUrl ?? DEFAULT_BASE_URL;

  return {
    key: 'flutterwave',
    label: provider.label,
    mode: provider.mode,
    capabilities: provider.capabilities,

    async initiate(request: ProviderInitiateRequest): Promise<ProviderInitiation> {
      if (provider.mode === 'sandbox') {
        return {
          providerReference: sandboxReference(request.reference),
          instruction: {
            kind: 'redirect',
            message:
              `Take the customer to the checkout to pay ${request.amount} ${request.currency}. ` +
              'No real money moves in the sandbox.',
            url:
              `${base}/sandbox/checkout?reference=${encodeURIComponent(request.reference)}` +
              `&amount=${request.amount}&currency=${request.currency}`,
          },
          expectsCallback: true,
        };
      }

      const secret = process.env.FLUTTERWAVE_SECRET_KEY;

      if (!secret) {
        throw new Error('No Flutterwave secret key is configured.');
      }

      // Flutterwave prints the receipt to an address and names the payer on it.
      // Without one the payment cannot be started, so it is asked for rather
      // than invented — a receipt sent to an address that is not the payer's
      // is a receipt that cannot be used to prove anything.
      if (!request.payerEmail) {
        throw new Error(
          "Flutterwave needs the payer's email address, because it sends the receipt there.",
        );
      }

      const phone = request.payerPhone ? normalizeUgandanPhone(request.payerPhone) : undefined;

      const response = (await requestJson('Flutterwave', `${base}/payments`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${secret}` },
        body: {
          tx_ref: request.reference,
          amount: flutterwaveAmount(request.amount, request.currency),
          currency: request.currency,
          redirect_url: redirectUrl(),
          customer: {
            email: request.payerEmail,
            name: request.payerName ?? 'WEB INFO-NET customer',
            ...(phone ? { phonenumber: phone } : {}),
          },
          customizations: {
            title: 'WEB INFO-NET',
            description: request.narration,
          },
          payment_options: flutterwaveOptions(request.method),
          meta: { reference: request.reference, ...request.metadata },
        },
      })) as { status?: string; data?: { link?: string; id?: string | number } };

      const link = response.data?.link;

      if (!link) {
        throw new Error('Flutterwave did not return a checkout link.');
      }

      // Flutterwave's hosted-link response carries only the link — there is no
      // transaction id in it. The payment is therefore found again by its own
      // reference when it is verified, rather than by an id that was never
      // given.
      const transactionId = response.data?.id;

      return {
        providerReference:
          transactionId === undefined || transactionId === '' ? undefined : String(transactionId),
        instruction: {
          kind: 'redirect',
          message:
            'You are being sent to Flutterwave to pay securely. ' +
            'The booking is held for you while you pay.',
          url: link,
        },
        expectsCallback: true,
      };
    },

    async verifyCallback(request): Promise<CallbackVerification> {
      const secret = provider.callbackSecret;

      if (!secret) {
        return { ok: false, reason: 'No callback secret is configured for Flutterwave.' };
      }

      if (!(await isGenuineCallback(request.rawBody, request.headers, secret))) {
        return { ok: false, reason: 'The Flutterwave notification signature did not match.' };
      }

      let payload: FlutterwaveNotification;

      try {
        payload = JSON.parse(request.rawBody) as FlutterwaveNotification;
      } catch {
        return { ok: false, reason: 'The Flutterwave notification was not JSON.' };
      }

      const transaction = payload.data;

      if (!transaction) {
        return { ok: false, reason: 'The Flutterwave notification carried no transaction.' };
      }

      // Flutterwave has used both spellings for our own reference — `tx_ref`
      // in the notification, `txRef` in the transaction it sends back to the
      // checkout — so both are read.
      const reference = transaction.tx_ref ?? transaction.txRef ?? transaction.reference;

      if (!reference) {
        return { ok: false, reason: 'The Flutterwave notification carried no payment reference.' };
      }

      const eventName = payload.event ?? payload.type ?? 'charge';
      const eventId = `${eventName}:${payload.id ?? transaction.id ?? reference}`;

      const event: ProviderEvent = {
        eventId,
        reference,
        status: mapFlutterwaveStatus(transaction.status),
        amount:
          transaction.amount === undefined
            ? undefined
            : flutterwaveMinorAmount(transaction.amount, transaction.currency),
        currency: transaction.currency as ProviderEvent['currency'],
        providerReference: transaction.id === undefined ? undefined : String(transaction.id),
        reason: transaction.reason ?? undefined,
        raw: payload,
      };

      return { ok: true, event };
    },

    async query(request): Promise<ProviderStatusOutcome> {
      if (provider.mode === 'sandbox') {
        // The sandbox has not settled the payment, so it is still with the
        // provider — which is what "processing" means.
        return { status: 'processing', providerReference: request.providerReference };
      }

      const secret = process.env.FLUTTERWAVE_SECRET_KEY;

      if (!secret) {
        throw new Error('No Flutterwave secret key is configured.');
      }

      const transaction = await verifyTransaction(base, secret, request);

      if (!transaction) {
        return {
          status: 'pending',
          reason: 'Flutterwave has not told us about this transaction yet.',
        };
      }

      if (transaction.tx_ref !== request.reference) {
        throw new Error('Flutterwave returned a transaction for a different reference.');
      }

      return {
        status: mapFlutterwaveStatus(transaction.status),
        providerReference:
          transaction.id === undefined ? request.providerReference : String(transaction.id),
        amount:
          transaction.amount === undefined
            ? undefined
            : flutterwaveMinorAmount(transaction.amount, transaction.currency),
        currency: transaction.currency as ProviderStatusOutcome['currency'],
        reason: transaction.status,
        raw: transaction,
      };
    },

    async refund(request): Promise<ProviderRefundOutcome> {
      if (provider.mode === 'sandbox') {
        return {
          status: 'succeeded',
          providerReference: `SBX-REFUND-${request.reference.replace(/[^A-Za-z0-9]/g, '').slice(-10)}`,
        };
      }

      const secret = process.env.FLUTTERWAVE_SECRET_KEY;

      if (!secret) {
        throw new Error('No Flutterwave secret key is configured.');
      }

      // Flutterwave refunds by transaction id, or by our reference when the
      // id was never kept.
      const body = request.providerReference
        ? { id: request.providerReference }
        : {
            tx_ref: request.reference,
            amount: flutterwaveAmount(request.amount, request.currency),
          };

      const response = (await requestJson('Flutterwave', `${base}/refunds`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${secret}` },
        body,
      })) as { status?: string; data?: { id?: string | number; status?: string } };

      const status = (response.data?.status ?? response.status ?? '').toLowerCase();

      return {
        status: status === 'failed' ? 'failed' : status === 'pending' ? 'pending' : 'succeeded',
        providerReference: response.data?.id === undefined ? undefined : String(response.data.id),
        reason: response.data?.status,
        raw: response,
      };
    },
  };
}

/**
 * Whether a callback really came from Flutterwave.
 *
 * Two schemes are accepted, because Flutterwave sends one or the other
 * depending on the API version the account is on:
 *
 *  - **v4** sends `flutterwave-signature`: a base64 HMAC-SHA256 of the raw
 *    body, keyed with the secret hash. The body is covered, so an edited
 *    notification does not verify.
 *  - **v3** sends `verif-hash`: the secret hash itself. The body is *not*
 *    covered, which is why the transaction is always re-read from Flutterwave
 *    before the platform gives value to it.
 *
 * A v4 signature that does not verify is a failure. It does not fall back to
 * `verif-hash`, because falling back would let anyone who knows the hash
 * replay it as if it were a v3 delivery.
 */
async function isGenuineCallback(
  rawBody: string,
  headers: Record<string, string>,
  secret: string,
): Promise<boolean> {
  const signature = headers['flutterwave-signature'];

  if (signature) {
    const expected = await computeHmacSignature(rawBody, secret, 'base64');
    return timingSafeEqual(expected, signature.trim());
  }

  const verifHash = headers['verif-hash'];

  if (verifHash) {
    return timingSafeEqual(secret, verifHash.trim());
  }

  return false;
}

/**
 * Read a transaction back from Flutterwave.
 *
 * The transaction is looked up by its id when one is known, and by our own
 * reference otherwise. Flutterwave is the authority on whether the money
 * arrived, so this is what a settlement is decided on.
 */
async function verifyTransaction(
  base: string,
  secret: string,
  request: { reference: string; providerReference?: string },
): Promise<FlutterwaveTransaction | null> {
  const headers = { Authorization: `Bearer ${secret}` };

  if (request.providerReference) {
    const response = (await requestJson(
      'Flutterwave',
      `${base}/transactions/${encodeURIComponent(request.providerReference)}/verify`,
      { method: 'GET', headers },
    )) as { status?: string; data?: FlutterwaveTransaction };

    if (response?.data) return response.data;
  }

  const response = (await requestJson(
    'Flutterwave',
    `${base}/transactions/verify_by_reference?tx_ref=${encodeURIComponent(request.reference)}`,
    { method: 'GET', headers },
  )) as { data?: FlutterwaveTransaction };

  return response?.data ?? null;
}

/** Convert provider major units back to our integer monetary representation. */
function flutterwaveMinorAmount(amount: number | string, currency?: string): number {
  if (!currency || !(currency in MINOR_UNIT_DIGITS)) return NaN;
  const scaled = Number(amount) * 10 ** MINOR_UNIT_DIGITS[currency]!;
  const rounded = Math.round(scaled);
  return Number.isSafeInteger(rounded) && Math.abs(scaled - rounded) < 0.000001 ? rounded : NaN;
}

/**
 * The amount as Flutterwave wants it: the major unit.
 *
 * The platform carries amounts in the smallest unit and Flutterwave wants the
 * major one. UGX has no minor unit, so its amounts pass through unchanged;
 * everything else has two minor-unit digits and is divided by a hundred.
 */
export function flutterwaveAmount(amount: number, currency: string): number {
  const digits = MINOR_UNIT_DIGITS[currency] ?? 2;
  return digits === 0 ? amount : amount / 10 ** digits;
}

/**
 * The minor-unit digits of the currencies the platform supports.
 *
 * UGX has no minor unit — 1,500 UGX is one thousand five hundred shillings,
 * not fifteen hundred thousand. Every other currency the platform quotes in
 * has two.
 */
const MINOR_UNIT_DIGITS: Record<string, number> = {
  UGX: 0,
  USD: 2,
  EUR: 2,
  GBP: 2,
  KES: 2,
  TZS: 2,
};

/**
 * Flutterwave's name for each way of paying.
 */
function flutterwaveOptions(method: PaymentMethod): string {
  switch (method) {
    case 'mobile-money':
      return 'mobilemoney';
    case 'bank-transfer':
      return 'banktransfer';
    default:
      return 'card';
  }
}

/**
 * Where the payer is sent once they have paid.
 */
function redirectUrl(): string | undefined {
  return process.env.FLUTTERWAVE_REDIRECT_URL || process.env.PAYMENT_CARD_RETURN_URL || undefined;
}

/**
 * Flutterwave's status names, mapped onto the platform's.
 */
function mapFlutterwaveStatus(status: string | undefined): ProviderEvent['status'] {
  switch ((status ?? '').toLowerCase()) {
    case 'successful':
    case 'success':
    case 'complete':
    case 'completed':
      return 'succeeded';
    case 'failed':
    case 'declined':
      return 'failed';
    case 'cancelled':
    case 'canceled':
    case 'abandoned':
      return 'cancelled';
    case 'pending':
    case 'processing':
      return 'processing';
    case 'refunded':
      return 'refunded';
    case 'partially_refunded':
    case 'partially-refunded':
      return 'partially-refunded';
    case 'reversed':
      return 'reversed';
    default:
      return 'pending';
  }
}

/**
 * The reference a sandbox payment is known by.
 *
 * It is derived from the payment's own reference, so the same payment always
 * produces the same sandbox identifier.
 */
function sandboxReference(reference: string): string {
  return `SBX-FLW-${reference.replace(/[^A-Za-z0-9]/g, '').slice(-12)}`;
}
