/**
 * Money rules for the marketplace: agency commission and platform fees.
 *
 * All amounts are whole Ugandan shillings. Rounding is explicit so the same
 * inputs always produce the same ledger entries.
 */

/** Round to the nearest whole shilling. */
export function roundUgx(amount: number): number {
  return Math.round(amount);
}

/**
 * Agency commission on a completed transaction.
 *
 * @param transactionAmount - Sale price or the signed lease value, in shillings.
 * @param commissionRatePercent - The agency's rate, e.g. 5 for 5%.
 */
export function calculateCommission(
  transactionAmount: number,
  commissionRatePercent: number,
): number {
  if (!Number.isFinite(transactionAmount) || transactionAmount <= 0) return 0;
  if (!Number.isFinite(commissionRatePercent) || commissionRatePercent <= 0) return 0;
  return roundUgx((transactionAmount * commissionRatePercent) / 100);
}

/**
 * The platform service fee charged on top of a transaction.
 * Charged as a percentage of the transaction amount.
 */
export function calculatePlatformFee(
  transactionAmount: number,
  platformFeePercent: number,
): number {
  if (!Number.isFinite(transactionAmount) || transactionAmount <= 0) return 0;
  if (!Number.isFinite(platformFeePercent) || platformFeePercent <= 0) return 0;
  return roundUgx((transactionAmount * platformFeePercent) / 100);
}

/**
 * Split a transaction into the parts each party receives.
 */
export interface CommissionBreakdown {
  transactionAmount: number;
  agencyCommission: number;
  platformFee: number;
  /** Amount left for the agency after the platform fee is deducted. */
  agencyNet: number;
}

export function commissionBreakdown(
  transactionAmount: number,
  commissionRatePercent: number,
  platformFeePercent: number,
): CommissionBreakdown {
  const agencyCommission = calculateCommission(transactionAmount, commissionRatePercent);
  const platformFee = calculatePlatformFee(transactionAmount, platformFeePercent);
  return {
    transactionAmount: roundUgx(transactionAmount),
    agencyCommission,
    platformFee,
    agencyNet: roundUgx(transactionAmount - agencyCommission - platformFee),
  };
}

/**
 * Monthly cost of a rent payment when the lease is not collected monthly.
 *
 * A quarterly rent of 3,000,000 is 1,000,000 per month.
 */
export function monthlyEquivalent(rentAmount: number, periodMonths: number): number {
  if (!Number.isFinite(rentAmount) || rentAmount <= 0) return 0;
  if (!Number.isFinite(periodMonths) || periodMonths <= 0) return 0;
  return roundUgx(rentAmount / periodMonths);
}

/**
 * Rent for a lease period after applying an escalation percentage.
 */
export function escalatedRent(rentAmount: number, escalationPercent: number): number {
  if (!Number.isFinite(rentAmount) || rentAmount <= 0) return 0;
  if (!Number.isFinite(escalationPercent) || escalationPercent <= 0) return rentAmount;
  return roundUgx(rentAmount * (1 + escalationPercent / 100));
}

/**
 * The security deposit normally required: one to three months of rent,
 * expressed against the monthly equivalent of the rent.
 */
export function recommendedSecurityDeposit(
  rentAmount: number,
  periodMonths: number,
  months: number,
): number {
  return roundUgx(monthlyEquivalent(rentAmount, periodMonths) * months);
}
