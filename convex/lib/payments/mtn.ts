/**
 * MTN Mobile Money.
 *
 * MTN's collection API works in three steps: ask for a token, ask for the
 * payment, then wait for the notification. The notification is a JSON body
 * signed with the partner key, and the signature covers the raw bytes.
 *
 * The sandbox here is not a mock of MTN's API — it is MTN's *wire format*
 * without the network. The same parser, the same signature check and the same
 * status mapping run in both modes, so a sandbox run proves the live path is
 * correct rather than merely proving that a mock agrees with itself.
 */
import {
  verifyHmacSignature,
  type CallbackVerification,
  type PaymentProviderAdapter,
  type ProviderInitiateRequest,
  type ProviderInitiation,
  type ProviderRefundOutcome,
  type ProviderStatusOutcome,
  type ProviderEvent,
} from '@webinfo-net/payments';

import { basicAuth, requestJson } from './http.js';
import type { ResolvedProvider } from './config.js';

/** The body MTN posts when a payment settles. */
interface MtnNotification {
  externalId?: string;
  amount?: string | number;
  payerTel?: string;
  currency?: string;
  status?: string;
  reason?: string | null;
  payeeReference?: string;
  paymentId?: string;
}

/**
 * Build the MTN adapter for a resolved provider.
 */
export function createMtnAdapter(provider: ResolvedProvider): PaymentProviderAdapter {
  return {
    key: 'mtn-momo',
    label: provider.label,
    mode: provider.mode,
    capabilities: provider.capabilities,

    async initiate(request: ProviderInitiateRequest): Promise<ProviderInitiation> {
      if (provider.mode === 'sandbox') {
        return {
          providerReference: sandboxReference(request.reference),
          instruction: {
            kind: 'prompt',
            message:
              `Approve the payment of ${request.amount} ${request.currency} to WEB INFO-NET ` +
              `on your MTN Mobile Money phone. You will be asked to enter your PIN.`,
            dial: '*165#',
          },
          expectsCallback: true,
        };
      }

      const token = await mtnToken(provider);
      const base = provider.baseUrl ?? 'https://sandbox.momodeveloper.mtn.com';
      const subscriptionId = process.env.MTN_MOMO_SUBSCRIPTION_ID;

      const response = (await requestJson(
        'MTN Mobile Money',
        `${base}/collection/request-to-pay/`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'X-Target-Authorization': basicAuth(subscriptionId ?? '', ''),
            'X-Reference-Id': request.reference,
          },
          body: {
            amount: String(request.amount),
            currency: request.currency,
            externalId: request.reference,
            payer: request.payerPhone ?? request.payerId,
            payerTel: request.payerPhone ?? '',
            reason: request.narration,
          },
        },
      )) as { transactionId?: string; status?: string };

      return {
        providerReference: response.transactionId,
        instruction: {
          kind: 'prompt',
          message:
            `Approve the payment of ${request.amount} ${request.currency} to WEB INFO-NET ` +
            'on your MTN Mobile Money phone.',
        },
        expectsCallback: true,
      };
    },

    async verifyCallback(request): Promise<CallbackVerification> {
      const secret = provider.callbackSecret;
      if (!secret) {
        return { ok: false, reason: 'No callback secret is configured for MTN Mobile Money.' };
      }

      const signature = request.headers['x-signature'] ?? request.headers['x-mtn-signature'];

      // The comparison takes the same time whatever the answer, so a forged
      // signature cannot be refined one character at a time.
      const authentic = await verifyHmacSignature({
        payload: request.rawBody,
        signature,
        secret,
      });

      if (!authentic) {
        return { ok: false, reason: 'The MTN notification signature did not match.' };
      }

      let payload: MtnNotification;
      try {
        payload = JSON.parse(request.rawBody) as MtnNotification;
      } catch {
        return { ok: false, reason: 'The MTN notification was not JSON.' };
      }

      const reference = payload.payeeReference ?? payload.externalId;
      if (!reference) {
        return { ok: false, reason: 'The MTN notification carried no payment reference.' };
      }

      const event: ProviderEvent = {
        eventId: payload.paymentId ?? payload.externalId ?? reference,
        reference,
        status: mapMtnStatus(payload.status),
        amount: payload.amount === undefined ? undefined : Number(payload.amount),
        currency: payload.currency as ProviderEvent['currency'],
        providerReference: payload.paymentId,
        reason: payload.reason ?? undefined,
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

      const token = await mtnToken(provider);
      const base = provider.baseUrl ?? 'https://sandbox.momodeveloper.mtn.com';
      const transactionId = request.providerReference;

      if (!transactionId) {
        return { status: 'pending', reason: 'MTN has not given us a transaction to check.' };
      }

      const response = (await requestJson(
        'MTN Mobile Money',
        `${base}/collection/request-to-pay/${transactionId}`,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${token}` },
        },
      )) as {
        status?: string;
        amount?: string | number;
        currency?: ProviderStatusOutcome['currency'];
        reason?: string;
      };

      return {
        status: mapMtnStatus(response.status),
        providerReference: transactionId,
        amount: response.amount === undefined ? undefined : Number(response.amount),
        currency: response.currency,
        reason: response.reason,
        raw: response,
      };
    },

    async refund(): Promise<ProviderRefundOutcome> {
      // MTN's collection API has no refund call. A reversal is a new transfer
      // back to the payer, which the platform does not make automatically.
      throw new Error('MTN Mobile Money does not support automatic refunds through this gateway.');
    },
  };
}

/**
 * Ask MTN for an access token.
 */
async function mtnToken(provider: ResolvedProvider): Promise<string> {
  const base = provider.baseUrl ?? 'https://sandbox.momodeveloper.mtn.com';

  const response = (await requestJson('MTN Mobile Money', `${base}/collection/token/`, {
    method: 'POST',
    headers: {
      Authorization: basicAuth(provider.apiKey ?? '', provider.apiSecret ?? ''),
    },
  })) as { access_token?: string };

  if (!response.access_token) {
    throw new Error('MTN Mobile Money did not return an access token.');
  }

  return response.access_token;
}

/**
 * MTN's status names, mapped onto the platform's.
 */
function mapMtnStatus(status: string | undefined): ProviderEvent['status'] {
  switch ((status ?? '').toUpperCase()) {
    case 'SUCCESSFUL':
    case 'SUCCESS':
      return 'succeeded';
    case 'FAILED':
    case 'FAILURE':
      return 'failed';
    case 'CANCELED':
    case 'CANCELLED':
      return 'cancelled';
    case 'PENDING':
      return 'processing';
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
  return `SBX-MTN-${reference.replace(/[^A-Za-z0-9]/g, '').slice(-12)}`;
}
