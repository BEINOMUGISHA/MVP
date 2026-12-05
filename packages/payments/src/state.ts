/**
 * The payment state machine.
 *
 * A payment is not a boolean. It starts pending, may move to processing, and
 * ends up succeeded, failed, cancelled, refunded or reversed. The rules for
 * which move is allowed live here, in one place, so that a callback, a status
 * check and an administrator's manual correction all agree about what a
 * payment may become.
 *
 * The machine is strict on purpose. A payment that has failed cannot quietly
 * become successful later, and a refunded payment cannot be refunded again.
 * When a provider sends something the machine does not allow, the transition is
 * refused and the event is recorded as refused — the record of what the
 * provider claimed is kept, but the payment is not moved.
 */
import type { PaymentStatus } from './types.js';

/**
 * The states a payment may move to from each state.
 *
 * A move to the same state is always allowed and means "nothing changed".
 */
export const PAYMENT_TRANSITIONS: Record<PaymentStatus, readonly PaymentStatus[]> = {
  // The money has not moved yet, or we have not heard otherwise.
  pending: ['pending', 'processing', 'succeeded', 'failed', 'cancelled'],
  // The provider has the payment and is working on it.
  processing: ['processing', 'pending', 'succeeded', 'failed', 'cancelled'],
  // The money arrived. From here the only moves are the ones that undo it.
  succeeded: ['succeeded', 'refunded', 'partially-refunded', 'reversed'],
  // Terminal.
  failed: ['failed'],
  // Terminal.
  cancelled: ['cancelled'],
  // Terminal.
  refunded: ['refunded'],
  // More of the money may still come back.
  'partially-refunded': ['partially-refunded', 'refunded'],
  // Terminal.
  reversed: ['reversed'],
};

/**
 * Whether a payment may move from one state to another.
 */
export function canTransition(from: PaymentStatus, to: PaymentStatus): boolean {
  return PAYMENT_TRANSITIONS[from].includes(to);
}

/**
 * Whether a state is final — the payment will never change again.
 */
export function isTerminalStatus(status: PaymentStatus): boolean {
  return PAYMENT_TRANSITIONS[status].every((next) => next === status);
}

/**
 * Whether the money has arrived.
 *
 * `succeeded` is the only state that means the customer has paid. A refund
 * undoes that, so it is not included here.
 */
export function isSettled(status: PaymentStatus): boolean {
  return status === 'succeeded';
}

/**
 * Whether the payment ended without the customer paying.
 */
export function isFailed(status: PaymentStatus): boolean {
  return status === 'failed' || status === 'cancelled';
}

/**
 * Whether some or all of the money has been returned.
 */
export function isRefunded(status: PaymentStatus): boolean {
  return status === 'refunded' || status === 'partially-refunded';
}

/**
 * The label the interface shows for a state.
 */
export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: 'Pending',
  processing: 'Processing',
  succeeded: 'Paid',
  failed: 'Failed',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
  'partially-refunded': 'Partly refunded',
  reversed: 'Reversed',
};

/**
 * A sentence explaining a state, for the interface and for receipts.
 */
export const PAYMENT_STATUS_DESCRIPTIONS: Record<PaymentStatus, string> = {
  pending: 'Waiting for the payment to be confirmed.',
  processing: 'The payment provider is confirming the payment.',
  succeeded: 'The payment was confirmed by the provider.',
  failed: 'The payment was declined or could not be completed.',
  cancelled: 'The payment was abandoned before it completed.',
  refunded: 'The money was returned to the payer.',
  'partially-refunded': 'Part of the money was returned to the payer.',
  reversed: 'The provider reversed the payment.',
};
