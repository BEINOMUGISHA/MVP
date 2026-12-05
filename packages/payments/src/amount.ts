/**
 * Money rules.
 *
 * Amounts travel through the gateway as integers in the smallest unit of the
 * currency — whole shillings for UGX, cents for USD. They are never floats.
 * A float amount is the classic source of a receipt that says 1,999.99 for a
 * payment of 2,000, so the rule is enforced here rather than left to each
 * caller.
 */

/**
 * The largest amount the gateway will accept, in the smallest unit.
 *
 * A trillion minor units is a trillion shillings. No legitimate payment on
 * this platform comes close, and the ceiling keeps a malformed request from
 * reaching the database.
 */
export const MAX_PAYMENT_AMOUNT = 999_999_999_999;

/**
 * Whether an amount is one the gateway will accept.
 *
 * A valid amount is a whole number, greater than zero, within the ceiling.
 */
export function isValidPaymentAmount(amount: number): boolean {
  return (
    typeof amount === 'number' &&
    Number.isSafeInteger(amount) &&
    amount > 0 &&
    amount <= MAX_PAYMENT_AMOUNT
  );
}

/**
 * Throw unless an amount is one the gateway will accept.
 */
export function assertValidPaymentAmount(amount: number): void {
  if (!isValidPaymentAmount(amount)) {
    throw new Error(
      `That is not a valid payment amount: ${amount}. Amounts must be whole ` +
        `numbers greater than zero and no more than ${MAX_PAYMENT_AMOUNT}.`,
    );
  }
}

/**
 * Add amounts up without letting a rounding error creep in.
 *
 * The total is checked against the ceiling, so a sum that overflows is
 * rejected rather than silently wrapped.
 */
export function totalOf(amounts: readonly number[]): number {
  const total = amounts.reduce((sum, amount) => sum + amount, 0);

  if (!Number.isSafeInteger(total) || total > MAX_PAYMENT_AMOUNT) {
    throw new Error('Those amounts add up to more than the gateway can record.');
  }

  return total;
}

/**
 * Whether an amount can be refunded: it must be positive and no larger than
 * the amount that was actually taken.
 */
export function isRefundableAmount(amount: number, originalAmount: number): boolean {
  return isValidPaymentAmount(amount) && amount <= originalAmount && amount > 0;
}
