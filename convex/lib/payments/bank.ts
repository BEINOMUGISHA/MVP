/**
 * Bank transfers.
 *
 * A bank transfer is not an API call — the payer moves money themselves and
 * the platform is told about it afterwards. That makes it the one method where
 * the platform cannot learn the outcome by asking: the confirmation comes
 * from a bank integration or from an administrator who has seen the money
 * arrive.
 *
 * Both routes end in the same place. A settlement is recorded against the
 * payment, and only then does the payment count as paid. Until that happens
 * the payment is pending, which is the honest answer.
 *
 * The callback format below is this platform's own, not a bank's: it is what a
 * bank integration (or the reconciliation dashboard) has to produce. The
 * payload is signed, so a line cannot be invented.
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

import type { ResolvedProvider } from './config.js';

/** The body a bank integration posts when money arrives. */
interface BankNotification {
  eventId?: string;
  reference?: string;
  amount?: number | string;
  currency?: string;
  status?: string;
  settledAt?: number;
  receipt?: string;
  reason?: string;
}

/**
 * Build the bank transfer adapter for a resolved provider.
 */
export function createBankAdapter(provider: ResolvedProvider): PaymentProviderAdapter {
  const accountName =
    provider.publicSettings.BANK_PAYMENT_ACCOUNT_NAME ?? 'WEB INFO-NET (sandbox account)';
  const accountNumber = provider.publicSettings.BANK_PAYMENT_ACCOUNT_NUMBER ?? '0000000000';
  const bankName = provider.publicSettings.BANK_PAYMENT_BANK_NAME ?? 'Sandbox Bank';
  const swift = provider.publicSettings.BANK_PAYMENT_SWIFT ?? 'SANDBOXUGX';

  return {
    key: 'bank',
    label: provider.label,
    mode: provider.mode,
    capabilities: provider.capabilities,

    async initiate(request: ProviderInitiateRequest): Promise<ProviderInitiation> {
      return {
        providerReference: `BANK-${request.reference}`,
        instruction: {
          kind: 'transfer',
          accountReference: request.reference,
          instructions: [
            `Transfer ${request.amount} ${request.currency} to ${bankName}.`,
            `Account name: ${accountName}.`,
            `Account number: ${accountNumber}.`,
            swift ? `SWIFT / BIC: ${swift}.` : '',
            `Use ${request.reference} as the payment reference.`,
            provider.mode === 'sandbox'
              ? 'This is a sandbox account — no real money moves.'
              : 'We will confirm the payment as soon as the money arrives.',
          ].filter((line) => line.length > 0),
        },
        expectsCallback: true,
      };
    },

    async verifyCallback(request): Promise<CallbackVerification> {
      const secret = provider.callbackSecret;
      if (!secret) {
        return { ok: false, reason: 'No callback secret is configured for bank transfers.' };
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
        return { ok: false, reason: 'The bank notification signature did not match.' };
      }

      let payload: BankNotification;
      try {
        payload = JSON.parse(request.rawBody) as BankNotification;
      } catch {
        return { ok: false, reason: 'The bank notification was not JSON.' };
      }

      if (!payload.reference) {
        return { ok: false, reason: 'The bank notification carried no payment reference.' };
      }

      const event: ProviderEvent = {
        eventId: payload.eventId ?? payload.receipt ?? payload.reference,
        reference: payload.reference,
        status: mapBankStatus(payload.status),
        amount: payload.amount === undefined ? undefined : Number(payload.amount),
        currency: payload.currency as ProviderEvent['currency'],
        providerReference: payload.receipt,
        reason: payload.reason,
        raw: payload,
      };

      return { ok: true, event };
    },

    async query(): Promise<ProviderStatusOutcome> {
      // A bank does not answer a question about a payment. The only way this
      // payment becomes paid is a settlement arriving.
      return {
        status: 'pending',
        reason: 'Bank transfers are confirmed by the money arriving, not by asking the bank.',
      };
    },

    async refund(): Promise<ProviderRefundOutcome> {
      return {
        status: 'pending',
        reason:
          'A bank refund is a manual transfer. The platform has recorded the refund and ' +
          'an administrator must complete the transfer and confirm it.',
      };
    },
  };
}

/**
 * The bank's status names, mapped onto the platform's.
 */
function mapBankStatus(status: string | undefined): ProviderEvent['status'] {
  switch ((status ?? '').toLowerCase()) {
    case 'settled':
    case 'succeeded':
    case 'paid':
      return 'succeeded';
    case 'failed':
    case 'rejected':
      return 'failed';
    case 'cancelled':
      return 'cancelled';
    case 'pending':
      return 'pending';
    default:
      return 'pending';
  }
}
