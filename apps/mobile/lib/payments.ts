import { IN_APP_PAYMENT_METHOD_OPTIONS, type InAppPaymentMethod } from '@webinfo-net/shared';

import { convexAction, convexMutation, convexQuery } from './session';

/**
 * Paying, on the phone.
 *
 * Every payment on this platform happens inside the app: the payer starts it
 * here, follows the provider's instruction on their own handset, and the
 * provider tells the platform that the money arrived. There is no method that
 * means handing money over, and no step in which an agent says the money is
 * in — which is why the app has no "record a cash payment" screen to offer.
 *
 * The method list itself lives in the shared package, so the phone and the
 * website offer a payer exactly the same three ways to pay.
 */

/** What the payer must do to complete the payment. */
export interface MobilePaymentInstruction {
  kind: string;
  message?: string;
  dial?: string;
  ussd?: string;
  url?: string;
  instructions?: string[];
  accountReference?: string;
}

/** A payment the gateway has started. */
export interface MobileStartedPayment {
  id: string;
  reference: string;
  purpose: string;
  provider: string;
  providerLabel: string;
  mode: 'live' | 'sandbox';
  method: InAppPaymentMethod;
  status: string;
  amount: number;
  currency: string;
  payerName?: string;
  payerPhone?: string;
  instruction?: MobilePaymentInstruction | null;
  failureReason?: string | null;
}

/** The provider-confirmed receipt issued by the payment system. */
export interface MobilePaymentReceipt {
  receiptNumber: string;
  reference: string;
  purpose: string;
  provider: string;
  amount: number;
  currency: string;
  payerName?: string;
  payerPhone?: string;
  paidAt: number;
  issuedAt?: number;
}

/** The ways a payer can pay, ready for a picker. */
export const MOBILE_PAYMENT_METHODS = IN_APP_PAYMENT_METHOD_OPTIONS;

/** Providers the connected deployment can currently accept. */
export interface MobilePaymentProvider {
  key: string;
  label: string;
  available: boolean;
}

export async function getMobilePaymentProviders(): Promise<{
  providers: MobilePaymentProvider[];
}> {
  return convexQuery<{ providers: MobilePaymentProvider[] }>('payments:listPaymentProviders', {});
}

/**
 * Start a payment.
 *
 * The **server** says how much it costs — the amount sent here is only used
 * for the one thing the platform cannot price for itself. What comes back is
 * the instruction the payer has to follow.
 */
export async function startMobilePayment(input: {
  /** What the money is for. */
  purpose: string;
  /** The provider that takes the money. */
  provider: string;
  /** How the payer is paying. */
  method: InAppPaymentMethod;
  /** The thing being paid for — a package, a bill, a subscription. */
  relatedId?: string;
  /** The agency the money is for, when the agency is taking it. */
  agencyId?: string;
  /** The amount, for a payment the client prices. */
  amount?: number;
  /** The currency the amount is in. */
  currency?: string;
  /** The payer's name, for the receipt. */
  payerName?: string;
  /** The payer's phone number, for mobile money. */
  payerPhone?: string;
  /** The line on the payer's statement. */
  narration?: string;
}): Promise<MobileStartedPayment> {
  return convexAction<MobileStartedPayment>('payments:initiatePayment', {
    input: {
      purpose: input.purpose,
      provider: input.provider,
      method: input.method,
      relatedId: input.relatedId,
      agencyId: input.agencyId,
      amount: input.amount,
      currency: input.currency ?? 'UGX',
      payerName: input.payerName,
      payerPhone: input.payerPhone,
      narration: input.narration,
    },
  });
}

/**
 * Ask the platform where a payment has got to.
 *
 * The provider tells the platform, not the payer, so this is only ever a
 * question — and the answer is the provider's.
 */
export async function getMobilePaymentStatus(reference: string): Promise<{ status: string }> {
  return convexQuery<{ status: string }>('payments:getPaymentStatus', { reference });
}

/** Complete a Flutterwave viewing-pass transaction in sandbox mode only. */
export async function completeMobileSandboxPassPayment(
  reference: string,
): Promise<{ accepted: boolean; status: string }> {
  return convexMutation<{ accepted: boolean; status: string }>(
    'payments:simulateSandboxPassPayment',
    { reference },
  );
}

/** Sync live gateway status from the provider when checking a pending mobile payment. */
export async function syncMobilePaymentStatus(reference: string): Promise<{ status: string }> {
  return convexAction<{ status: string }>('payments:syncPaymentStatus', { reference });
}

/** Retrieve the automatic receipt created after the provider settles payment. */
export async function getMobilePaymentReceipt(reference: string): Promise<MobilePaymentReceipt> {
  return convexQuery<MobilePaymentReceipt>('payments:getPaymentReceipt', { reference });
}
