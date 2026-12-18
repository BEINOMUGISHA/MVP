/**
 * Airtel Money.
 *
 * Airtel's collection API asks for a token, then opens a USSD collection
 * against the payer's number. The payer approves on their handset and
 * Airtel posts the outcome.
 *
 * Airtel authenticates its callbacks with the client secret, sent in the
 * `Authorization` header — there is no signature over the body. That is a
 * weaker guarantee than a signature, and the gateway treats it as such: the
 * secret must match exactly, and a callback that arrives without it is
 * refused.
 */
import { normalizeUgandanPhone } from '@webinfo-net/shared';

import {
  timingSafeEqual,
  type CallbackVerification,
  type PaymentProviderAdapter,
  type ProviderEvent,
  type ProviderInitiateRequest,
  type ProviderInitiation,
  type ProviderRefundOutcome,
  type ProviderStatusOutcome,
} from '@webinfo-net/payments';

import { requestJson } from './http.js';
import type { ResolvedProvider } from './config.js';

/** The body Airtel posts when a payment settles. */
interface AirtelNotification {
  status?: string;
  transactionId?: string;
  reference?: string;
  amount?: number | string;
  currency?: string;
  reason?: string;
  message?: string;
}

/**
 * Build the Airtel Money adapter for a resolved provider.
 */
export function createAirtelAdapter(provider: ResolvedProvider): PaymentProviderAdapter {
  return {
    key: 'airtel-money',
    label: provider.label,
    mode: provider.mode,
    capabilities: provider.capabilities,

    async initiate(request: ProviderInitiateRequest): Promise<ProviderInitiation> {
      const msisdn = request.payerPhone ? normalizeUgandanPhone(request.payerPhone) : null;

      if (provider.mode === 'sandbox') {
        return {
          providerReference: sandboxReference(request.reference),
          instruction: {
            kind: 'prompt',
            message:
              `Approve the payment of ${request.amount} ${request.currency} to WEB INFO-NET ` +
              'on your Airtel Money phone. You will be asked to enter your PIN.',
            dial: '*185#',
          },
          expectsCallback: true,
        };
      }

      const token = await airtelToken(provider);
      const base = provider.baseUrl ?? 'https://openapi.airtel.africa';

      const response = (await requestJson(
        'Airtel Money',
        `${base}/merchant/v1/airtel/ussd/collection`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: {
            client_token: provider.apiKey,
            reference: request.reference,
            subscriber: {
              country: 'UG',
              currency: request.currency,
              msisdn: msisdn ?? request.payerId,
            },
            amount: request.amount,
            transaction: {
              type: 'COLLECTION',
              reference: request.reference,
              description: request.narration,
              sender_country: 'UG',
              sender_currency: request.currency,
              language: 'en',
            },
          },
        },
      )) as { transactionId?: string; status?: string };

      return {
        providerReference: response.transactionId,
        instruction: {
          kind: 'prompt',
          message:
            `Approve the payment of ${request.amount} ${request.currency} to WEB INFO-NET ` +
            'on your Airtel Money phone.',
        },
        expectsCallback: true,
      };
    },

    async verifyCallback(request): Promise<CallbackVerification> {
      const secret = provider.callbackSecret;
      if (!secret) {
        return { ok: false, reason: 'No callback secret is configured for Airtel Money.' };
      }

      const authorization = request.headers.authorization ?? request.headers['x-authorization'];

      // Airtel authorises with the secret itself rather than a signature over
      // the body, so the comparison is the only thing standing in the way of a
      // forged notification — and it has to take the same time whatever the
      // answer.
      if (!authorization || !timingSafeEqual(authorization.trim(), secret.trim())) {
        return { ok: false, reason: 'The Airtel notification was not authorised.' };
      }

      let payload: AirtelNotification;
      try {
        payload = JSON.parse(request.rawBody) as AirtelNotification;
      } catch {
        return { ok: false, reason: 'The Airtel notification was not JSON.' };
      }

      if (!payload.reference) {
        return { ok: false, reason: 'The Airtel notification carried no payment reference.' };
      }

      const event: ProviderEvent = {
        eventId: payload.transactionId ?? payload.reference,
        reference: payload.reference,
        status: mapAirtelStatus(payload.status),
        amount: payload.amount === undefined ? undefined : Number(payload.amount),
        currency: payload.currency as ProviderEvent['currency'],
        providerReference: payload.transactionId,
        reason: payload.reason ?? payload.message,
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

      const token = await airtelToken(provider);
      const base = provider.baseUrl ?? 'https://openapi.airtel.africa';

      if (!request.providerReference) {
        return { status: 'pending', reason: 'Airtel has not given us a transaction to check.' };
      }

      const response = (await requestJson(
        'Airtel Money',
        `${base}/standard/v1/payments/status/${request.providerReference}`,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${token}` },
        },
      )) as {
        data?: {
          status?: string;
          amount?: number;
          currency?: ProviderStatusOutcome['currency'];
          reason?: string;
        };
      };

      const data = response.data ?? {};

      return {
        status: mapAirtelStatus(data.status),
        providerReference: request.providerReference,
        amount: data.amount,
        currency: data.currency,
        reason: data.reason,
        raw: response,
      };
    },

    async refund(): Promise<ProviderRefundOutcome> {
      throw new Error('Airtel Money does not support automatic refunds through this gateway.');
    },
  };
}

/**
 * Ask Airtel for an access token.
 */
async function airtelToken(provider: ResolvedProvider): Promise<string> {
  const base = provider.baseUrl ?? 'https://openapi.airtel.africa';

  const response = (await requestJson('Airtel Money', `${base}/oauth/v1/generate-token`, {
    method: 'POST',
    body: {
      client_id: provider.apiKey,
      client_secret: provider.apiSecret,
    },
  })) as { access_token?: string };

  if (!response.access_token) {
    throw new Error('Airtel Money did not return an access token.');
  }

  return response.access_token;
}

/**
 * Airtel's status names, mapped onto the platform's.
 */
function mapAirtelStatus(status: string | undefined): ProviderEvent['status'] {
  switch ((status ?? '').toUpperCase()) {
    case 'SUCCESS':
    case 'SUCCESSFUL':
      return 'succeeded';
    case 'FAILURE':
    case 'FAILED':
      return 'failed';
    case 'PENDING':
      return 'processing';
    default:
      return 'pending';
  }
}

/**
 * The reference a sandbox payment is known by.
 */
function sandboxReference(reference: string): string {
  return `SBX-ATL-${reference.replace(/[^A-Za-z0-9]/g, '').slice(-12)}`;
}
