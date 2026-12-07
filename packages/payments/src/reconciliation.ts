/**
 * Reconciliation.
 *
 * Reconciliation answers one question: **does the money the provider says it
 * took match the money the platform says it received?** It is the last line of
 * defence against a payment that settled in the provider's books but not in
 * ours, or the other way round.
 *
 * The rules are pure arithmetic over two lists — the payments the platform
 * recorded and the settlements the provider reported — so the same answer is
 * produced by the dashboard, by a scheduled job and by a test.
 */
import type { PaymentStatus } from './types.js';

/** A payment, as reconciliation sees it. */
export interface ReconciliationTransaction {
  /** The payment reference. */
  reference: string;
  /** The provider that took the money. */
  provider: string;
  /** The state of the payment. */
  status: PaymentStatus;
  /** The amount charged, in the smallest unit of the currency. */
  amount: number;
  /** The currency the amount is in. */
  currency: string;
  /** When the money arrived. */
  settledAt?: number;
  /** How much has been returned, in the smallest unit of the currency. */
  refundedAmount?: number;
  /** Whether an administrator has already signed this payment off. */
  reconciled?: boolean;
}

/** A settlement, as the provider reported it. */
export interface ReconciliationSettlement {
  /** The payment reference the settlement belongs to. */
  reference: string;
  /** The amount the provider says it took. */
  amount: number;
  /** The provider's own identifier for the payment. */
  providerReference?: string;
  /** When the provider says the money arrived. */
  settledAt: number;
  /** The currency of the settlement. */
  currency?: string;
}

/** The ways the books can disagree. */
export const DISCREPANCY_KINDS = [
  'missing-settlement',
  'amount-mismatch',
  'duplicate-settlement',
  'unexpected-settlement',
] as const;

/** The way the books disagree. */
export type DiscrepancyKind = (typeof DISCREPANCY_KINDS)[number];

/** A disagreement between the platform's books and the provider's. */
export interface Discrepancy {
  /** The kind of disagreement. */
  kind: DiscrepancyKind;
  /** The payment reference it is about. */
  reference: string;
  /** The provider involved. */
  provider: string;
  /** What the platform expected. */
  expectedAmount?: number;
  /** What the provider said. */
  actualAmount?: number;
  /** A sentence explaining the disagreement, for the dashboard. */
  message: string;
}

/** The figures a reconciliation produces. */
export interface ReconciliationTotals {
  /** How many payments were considered. */
  transactionCount: number;
  /** How many payments the platform says succeeded. */
  settledCount: number;
  /** The sum of the settled payments. */
  settledAmount: number;
  /** The sum of the money returned. */
  refundedAmount: number;
  /** How many settlements the provider reported. */
  settlementCount: number;
  /** The sum of the settlements the provider reported. */
  settlementAmount: number;
  /** How many payments an administrator has signed off. */
  reconciledCount: number;
  /** How many payments are still waiting to be signed off. */
  outstandingCount: number;
}

/** What one provider's books look like. */
export interface ProviderReconciliation {
  /** How many payments the platform has for this provider. */
  transactionCount: number;
  /** The sum of the settled payments. */
  settledAmount: number;
  /** The sum of the settlements the provider reported. */
  settlementAmount: number;
  /** How many disagreements were found. */
  discrepancyCount: number;
}

/** The whole reconciliation. */
export interface ReconciliationReport {
  /** The headline figures. */
  totals: ReconciliationTotals;
  /** The same figures, split by provider. */
  byProvider: Record<string, ProviderReconciliation>;
  /** The same figures, split by status. */
  byStatus: Record<string, { count: number; amount: number }>;
  /** Every disagreement found. */
  discrepancies: Discrepancy[];
}

/**
 * Compare the platform's payments against the provider's settlements.
 *
 * A payment is *expected to settle* when the platform says it succeeded. Every
 * other payment is not compared against the statement — money that never
 * arrived has nothing to be missing from a bank line.
 */
export function reconcilePayments(
  transactions: readonly ReconciliationTransaction[],
  settlements: readonly ReconciliationSettlement[],
): ReconciliationReport {
  const discrepancies: Discrepancy[] = [];
  const byProvider: Record<string, ProviderReconciliation> = {};
  const byStatus: Record<string, { count: number; amount: number }> = {};

  const settlementsByReference = new Map<string, ReconciliationSettlement[]>();

  for (const settlement of settlements) {
    const existing = settlementsByReference.get(settlement.reference);
    if (existing) {
      existing.push(settlement);
    } else {
      settlementsByReference.set(settlement.reference, [settlement]);
    }
  }

  let settledAmount = 0;
  let refundedAmount = 0;
  let reconciledCount = 0;
  let settledCount = 0;

  for (const transaction of transactions) {
    tally(byStatus, transaction.status, transaction.amount);

    if (transaction.status === 'succeeded') {
      settledCount += 1;
      settledAmount += transaction.amount;
    }

    refundedAmount += transaction.refundedAmount ?? 0;

    const provider = tallyProvider(byProvider, transaction.provider, transaction.amount);

    const matches = settlementsByReference.get(transaction.reference) ?? [];

    if (transaction.status !== 'succeeded') {
      // Nothing to compare — the platform does not expect this payment in the
      // provider's statement.
      if (matches.length > 0) {
        provider.discrepancyCount += 1;
        discrepancies.push({
          kind: 'unexpected-settlement',
          reference: transaction.reference,
          provider: transaction.provider,
          expectedAmount: undefined,
          actualAmount: matches.reduce((sum, match) => sum + match.amount, 0),
          message: 'The provider reported a payment that the platform does not consider settled.',
        });
      }

      continue;
    }

    if (matches.length === 0) {
      provider.discrepancyCount += 1;
      discrepancies.push({
        kind: 'missing-settlement',
        reference: transaction.reference,
        provider: transaction.provider,
        expectedAmount: transaction.amount,
        actualAmount: undefined,
        message: 'The platform recorded a settled payment that the provider has not reported.',
      });
      continue;
    }

    if (matches.length > 1) {
      provider.discrepancyCount += 1;
      discrepancies.push({
        kind: 'duplicate-settlement',
        reference: transaction.reference,
        provider: transaction.provider,
        expectedAmount: transaction.amount,
        actualAmount: matches.reduce((sum, match) => sum + match.amount, 0),
        message: 'The provider reported this payment more than once.',
      });
      continue;
    }

    const match = matches[0];
    if (!match) continue;

    if (match.amount !== transaction.amount) {
      provider.discrepancyCount += 1;
      discrepancies.push({
        kind: 'amount-mismatch',
        reference: transaction.reference,
        provider: transaction.provider,
        expectedAmount: transaction.amount,
        actualAmount: match.amount,
        message: `The platform recorded ${transaction.amount} but the provider reported ${match.amount}.`,
      });
      continue;
    }

    if (transaction.reconciled) reconciledCount += 1;
  }

  // A settlement for a payment the platform has never heard of.
  const knownReferences = new Set(transactions.map((transaction) => transaction.reference));

  for (const settlement of settlements) {
    if (knownReferences.has(settlement.reference)) continue;

    const provider = tallyProvider(byProvider, 'unknown', 0);
    provider.discrepancyCount += 1;

    discrepancies.push({
      kind: 'unexpected-settlement',
      reference: settlement.reference,
      provider: 'unknown',
      expectedAmount: undefined,
      actualAmount: settlement.amount,
      message: 'The provider reported a payment the platform has no record of.',
    });
  }

  const settlementAmount = settlements.reduce((sum, settlement) => sum + settlement.amount, 0);

  // An unexpected settlement is a settlement the platform has no record of.
  // It is not one of the platform's own settled payments, so it is not
  // outstanding — subtracting it from a count of the platform's payments would
  // take the same payment out twice.
  const transactionDiscrepancyCount = discrepancies.filter(
    (discrepancy) => discrepancy.kind !== 'unexpected-settlement',
  ).length;

  return {
    totals: {
      transactionCount: transactions.length,
      settledCount,
      settledAmount,
      refundedAmount,
      settlementCount: settlements.length,
      settlementAmount,
      reconciledCount,
      outstandingCount: Math.max(0, settledCount - reconciledCount - transactionDiscrepancyCount),
    },
    byProvider,
    byStatus,
    discrepancies,
  };
}

/** Add to the running total for a status. */
function tally(
  byStatus: Record<string, { count: number; amount: number }>,
  status: PaymentStatus,
  amount: number,
): void {
  const existing = byStatus[status];

  if (existing) {
    existing.count += 1;
    existing.amount += amount;
  } else {
    byStatus[status] = { count: 1, amount };
  }
}

/** Add to the running total for a provider. */
function tallyProvider(
  byProvider: Record<string, ProviderReconciliation>,
  provider: string,
  amount: number,
): ProviderReconciliation {
  const existing = byProvider[provider];

  if (existing) {
    existing.transactionCount += 1;
    existing.settledAmount += amount;
    return existing;
  }

  const created: ProviderReconciliation = {
    transactionCount: 1,
    settledAmount: amount,
    settlementAmount: 0,
    discrepancyCount: 0,
  };

  byProvider[provider] = created;
  return created;
}
