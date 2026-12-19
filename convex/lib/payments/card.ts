/**
 * Debit and credit cards.
 *
 * Cards are handled by a card gateway that the platform does not itself
 * implement: it creates a checkout session, sends the payer to the gateway,
 * and the gateway posts the outcome back.
 *
 * The seam is one call — `POST {base}/sessions` — and the shape of that call is
 * written down here so it can be pointed at whichever gateway the deployment
 * uses. Until a gateway is configured, the adapter runs in the sandbox, where
 * it produces a checkout URL and a signed callback in exactly the format the
 * live path expects.
 */
import {
  verifyHmacSignature,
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

/** The body the card gateway posts when a payment settles. */
interface CardNotification {
  eventId?: string;
  reference?: string;
  amount?: number | string;
  currency?: string;
  status?: string;
  cardBrand?: string;
  last4?: string;
  reason?: string;
}

/**
 * Build the card adapter for a resolved provider.
 */
export function createCardAdapter(provider: ResolvedProvider): PaymentProviderAdapter {
  return {
    key: 'card',
    label: provider.label,
    mode: provider.mode,
    capabilities: provider.capabilities,

    async initiate(request: ProviderInitiateRequest): Promise<ProviderInitiation> {
      if (provider.mode === 'sandbox') {
        const base = provider.baseUrl ?? 'https://sandbox.payments.webinfo-net.ug';

        return {
          providerReference: `SBX-CARD-${request.reference.replace(/[^A-Za-z0-9]/g, '').slice(-12)}`,
          instruction: {
            kind: 'redirect',
            url:
              `${base}/checkout?reference=${encodeURIComponent(request.reference)}` +
              `&amount=${request.amount}&currency=${request.currency}`,
          },
          expectsCallback: true,
        };
      }

      const base = provider.baseUrl ?? 'https://sandbox.payments.webinfo-net.ug';
      const secret = process.env.CARD_GATEWAY_SECRET_KEY;

      const response = (await requestJson('the card gateway', `${base}/sessions`, {
        method: 'POST',
        headers: secret ? { Authorization: `Bearer ${secret}` } : {},
        body: {
          reference: request.reference,
          amount: request.amount,
          currency: request.currency,
          description: request.narration,
          returnUrl: process.env.PAYMENT_CARD_RETURN_URL,
          metadata: request.metadata,
        },
      })) as { id?: string; url?: string; checkoutUrl?: string };

      const url = response.checkoutUrl ?? response.url;

      if (!url) {
        throw new Error('The card gateway did not return a checkout URL.');
      }

      return {
        providerReference: response.id,
        instruction: { kind: 'redirect', url },
        expectsCallback: true,
      };
    },

    async verifyCallback(request): Promise<CallbackVerification> {
      const secret = provider.callbackSecret;
      if (!secret) {
        return { ok: false, reason: 'No callback secret is configured for card payments.' };
      }

      const signature = request.headers['x-signature'];

      // The comparison takes the same time whatever the answer, so a forged
      // signature cannot be refined one character at a time.
      const authentic = await verifyHmacSignature({
        payload: request.rawBody,
        signature,
        secret,
      });

      if (!authentic) {
        return { ok: false, reason: 'The card notification signature did not match.' };
      }

      let payload: CardNotification;
      try {
        payload = JSON.parse(request.rawBody) as CardNotification;
      } catch {
        return { ok: false, reason: 'The card notification was not JSON.' };
      }

      if (!payload.reference) {
        return { ok: false, reason: 'The card notification carried no payment reference.' };
      }

      const event: ProviderEvent = {
        eventId: payload.eventId ?? payload.reference,
        reference: payload.reference,
        status: mapCardStatus(payload.status),
        amount: payload.amount === undefined ? undefined : Number(payload.amount),
        currency: payload.currency as ProviderEvent['currency'],
        providerReference: payload.eventId,
        reason: payload.reason,
        raw: payload,
      };

      return { ok: true, event };
    },

    async query(request): Promise<ProviderStatusOutcome> {
      if (provider.mode === 'sandbox') {
        // The sandbox has not settled the payment, so it is still with the
        // gateway — which is what "processing" means.
        return { status: 'processing', providerReference: request.providerReference };
      }

      const base = provider.baseUrl ?? 'https://sandbox.payments.webinfo-net.ug';
      const secret = process.env.CARD_GATEWAY_SECRET_KEY;

      if (!request.providerReference) {
        return {
          status: 'pending',
          reason: 'The card gateway has not given us a session to check.',
        };
      }

      const response = (await requestJson(
        'the card gateway',
        `${base}/sessions/${request.providerReference}`,
        {
          method: 'GET',
          headers: secret ? { Authorization: `Bearer ${secret}` } : {},
        },
      )) as {
        status?: string;
        amount?: number;
        currency?: ProviderStatusOutcome['currency'];
        reason?: string;
      };

      return {
        status: mapCardStatus(response.status),
        providerReference: request.providerReference,
        amount: response.amount,
        currency: response.currency,
        reason: response.reason,
        raw: response,
      };
    },

    async refund(request): Promise<ProviderRefundOutcome> {
      if (provider.mode === 'sandbox') {
        return {
          status: 'succeeded',
          providerReference: `SBX-REFUND-${request.reference.replace(/[^A-Za-z0-9]/g, '').slice(-10)}`,
        };
      }

      const base = provider.baseUrl ?? 'https://sandbox.payments.webinfo-net.ug';
      const secret = process.env.CARD_GATEWAY_SECRET_KEY;

      const response = (await requestJson('the card gateway', `${base}/refunds`, {
        method: 'POST',
        headers: secret ? { Authorization: `Bearer ${secret}` } : {},
        body: {
          reference: request.reference,
          amount: request.amount,
          currency: request.currency,
          reason: request.reason,
        },
      })) as { id?: string; status?: string };

      return {
        status: response.status === 'FAILED' ? 'failed' : 'succeeded',
        providerReference: response.id,
      };
    },
  };
}

/**
 * The card gateway's status names, mapped onto the platform's.
 */
function mapCardStatus(status: string | undefined): ProviderEvent['status'] {
  switch ((status ?? '').toLowerCase()) {
    case 'succeeded':
    case 'paid':
    case 'complete':
      return 'succeeded';
    case 'failed':
    case 'declined':
      return 'failed';
    case 'cancelled':
    case 'expired':
      return 'cancelled';
    case 'processing':
      return 'processing';
    case 'refunded':
      return 'refunded';
    case 'reversed':
      return 'reversed';
    default:
      return 'pending';
  }
}
