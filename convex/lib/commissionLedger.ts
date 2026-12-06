/**
 * The commission ledger's shared machinery.
 *
 * Both the transaction module and the commission module need to write
 * commission records, normalise the older ones and reverse them when a deal
 * falls through. Those rules live here so that there is one implementation
 * of them, and so that a commission written by one path is indistinguishable
 * from one written by the other.
 *
 * The important invariant of this file: **a commission record always points
 * at the calculation that produced it.** The calculation keeps a snapshot of
 * the rule and the inputs as they were, so any figure in the ledger can be
 * reproduced long after the rule behind it has been changed.
 */
import {
  buildSettlementStatement,
  canSettleCommission,
  canTransitionCommissionStatus,
  completeArrangement,
  computeCommission,
  type CommissionBeneficiary,
  type CommissionCalculation,
  type CommissionCalculationInput,
  type CommissionRule,
  type CommissionStatus,
  type CommissionBeneficiaryType,
} from '@webinfo-net/business-logic';
import { ConvexError } from 'convex/values';

import type { Id, MutationCtx } from './types.js';

/* -------------------------------------------------------------------------- */
/* Normalising the older records                                                 */
/* -------------------------------------------------------------------------- */

/**
 * The statuses a commission record may hold, including the four written
 * before the current lifecycle existed.
 */
export type StoredCommissionStatus =
  CommissionStatus | 'projected' | 'pending' | 'paid' | 'cancelled';

/**
 * The beneficiary types a commission record may name, including the older
 * ones.
 */
export type StoredBeneficiaryType =
  CommissionBeneficiaryType | 'agency' | 'agent' | 'referral' | 'landlord' | 'deduction';

/**
 * The values the `type` field of a commission record may hold.
 *
 * This is the older field, and it has to mean the same thing as the
 * beneficiary type beside it — so 'referral' is how a referral partner is
 * written here, and 'agent' is how a lead agent is written.
 */
export type StoredCommissionType =
  | 'agency'
  | 'agent'
  | 'referral'
  | 'landlord'
  | 'deduction'
  | 'platform'
  | 'lead-agent'
  | 'co-agent';

/**
 * The beneficiary types, including 'referral-partner', which the
 * `beneficiaryType` field allows but the older `type` field does not.
 */
export type StoredBeneficiaryField =
  CommissionBeneficiaryType | 'agency' | 'agent' | 'referral' | 'landlord' | 'deduction';

/**
 * Read a stored status as a current one.
 *
 * The four older values are mapped onto the lifecycle they were the early
 * form of: a projected commission was one nobody had looked at yet, a
 * pending one was awaiting approval, a paid one was settled and a cancelled
 * one was reversed.
 */
export function normaliseCommissionStatus(status: StoredCommissionStatus): CommissionStatus {
  switch (status) {
    case 'projected':
      return 'calculated';
    case 'pending':
      return 'pending-approval';
    case 'paid':
      return 'settled';
    case 'cancelled':
      return 'reversed';
    default:
      return status;
  }
}

/**
 * Read a stored beneficiary type as a current one.
 *
 * A landlord's share and a deduction were both agency-side money — money
 * the agency received or money it held back — so they are read as the
 * agency's own share.
 */
export function normaliseBeneficiaryType(
  type: StoredBeneficiaryField,
  fallback?: CommissionBeneficiaryType,
): CommissionBeneficiaryType {
  switch (type) {
    case 'platform':
    case 'agency':
    case 'lead-agent':
    case 'co-agent':
    case 'referral-partner':
      return type;
    case 'agent':
      return 'lead-agent';
    case 'referral':
      return 'referral-partner';
    case 'landlord':
    case 'deduction':
      return 'agency';
    default:
      return fallback ?? 'agency';
  }
}

/* -------------------------------------------------------------------------- */
/* Writing a calculation                                                         */
/* -------------------------------------------------------------------------- */

/** What a calculation needs in order to be recorded. */
export interface RecordCalculationParams {
  agencyId: Id<'agencies'>;
  propertyId?: Id<'properties'>;
  transactionId?: Id<'transactions'>;
  agreementId?: Id<'agreements'>;
  /** The rule, as it stands. */
  rule: CommissionRule;
  /** The arrangement. */
  beneficiaries: CommissionBeneficiary[];
  /** The inputs the calculation is worked out from. */
  input: CommissionCalculationInput;
  calculatedByUserId: Id<'users'>;
  /** When the calculation was made. */
  at: number;
}

/** What a recorded calculation produced. */
export interface RecordedCalculation {
  calculationId: Id<'commissionCalculations'>;
  /** The commission records, one per beneficiary. */
  commissionIds: Id<'commissions'>[];
  /** The calculation itself. */
  calculation: CommissionCalculation;
}

/**
 * Record a calculation and the commission records it produced.
 *
 * The calculation is written first, and the commissions point at it. The
 * rule and the inputs are both stored as they were, so the figures can be
 * reproduced even if the rule is changed afterwards.
 */
export async function recordCalculation(
  ctx: MutationCtx,
  params: RecordCalculationParams,
): Promise<RecordedCalculation> {
  const { rule, beneficiaries, input, at } = params;

  const computed = completeArrangement(computeCommission(rule, input, beneficiaries));

  const calculationId = await ctx.db.insert('commissionCalculations', {
    agencyId: params.agencyId,
    propertyId: params.propertyId,
    transactionId: params.transactionId,
    agreementId: params.agreementId,
    ruleId: rule.id ? (rule.id as Id<'commissionRules'>) : undefined,
    ruleSnapshot: JSON.stringify(rule),
    inputSnapshot: JSON.stringify(input),
    grossAmount: computed.grossAmount,
    retainedAmount: computed.retainedAmount,
    currency: computed.currency,
    lines: computed.lines.map((line) => ({
      beneficiaryType: line.beneficiaryType,
      shareType: line.shareType,
      share: line.share,
      amount: line.amount,
      userId: line.userId ? (line.userId as Id<'users'>) : undefined,
      partnerId: line.partnerId ? (line.partnerId as Id<'referralPartners'>) : undefined,
      label: line.label,
    })),
    status: 'recorded',
    calculatedByUserId: params.calculatedByUserId,
    createdAt: at,
  });

  const commissionIds: Id<'commissions'>[] = [];

  for (const line of computed.lines) {
    const commissionId = await ctx.db.insert('commissions', {
      agencyId: params.agencyId,
      propertyId: params.propertyId,
      transactionId: params.transactionId,
      agreementId: params.agreementId,
      calculationId,
      ruleId: rule.id ? (rule.id as Id<'commissionRules'>) : undefined,
      agentId: line.userId ? (line.userId as Id<'users'>) : undefined,
      partnerId: line.partnerId ? (line.partnerId as Id<'referralPartners'>) : undefined,
      type: storedTypeFor(line.beneficiaryType),
      beneficiaryType: line.beneficiaryType,
      beneficiaryLabel: line.label,
      basis: storedBasisFor(rule),
      amount: line.amount,
      rate: rule.rate,
      share: line.share,
      shareType: line.shareType,
      currency: computed.currency,
      status: 'calculated',
      createdAt: at,
      updatedAt: at,
    });

    commissionIds.push(commissionId);
  }

  return { calculationId, commissionIds, calculation: computed };
}

/**
 * The stored `type` for a beneficiary type.
 *
 * The stored field is the older one, and the two have to agree — the older
 * field is what the older screens read, and it has to mean the same thing.
 */
function storedTypeFor(beneficiaryType: CommissionBeneficiaryType): StoredCommissionType {
  switch (beneficiaryType) {
    case 'platform':
      return 'platform';
    case 'agency':
      return 'agency';
    case 'lead-agent':
      return 'lead-agent';
    case 'co-agent':
      return 'co-agent';
    case 'referral-partner':
      return 'referral';
  }
}

/**
 * The stored `basis` for a rule.
 */
function storedBasisFor(rule: CommissionRule): 'purchase' | 'rental' {
  return rule.transactionKind;
}

/* -------------------------------------------------------------------------- */
/* Bindings                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Name the agents on an arrangement.
 *
 * A rule is written once and applies to every deal, so it cannot know which
 * agent will run it. An agent's share is therefore written without a name,
 * and the name is filled in here from the people actually on the deal: the
 * lead agent first, then the co-agents.
 *
 * A share that cannot be bound to anybody is dropped rather than left
 * nameless — money with no recipient is not money that can be paid, and the
 * engine's own validation refuses such a share.
 */
export function bindAgents(
  beneficiaries: readonly CommissionBeneficiary[],
  params: { leadAgentId?: string; coAgentIds?: readonly string[] },
): CommissionBeneficiary[] {
  const available = [params.leadAgentId, ...(params.coAgentIds ?? [])].filter(
    (id): id is string => !!id,
  );

  let next = 0;

  const bound: CommissionBeneficiary[] = [];

  for (const beneficiary of beneficiaries) {
    const isAgent =
      beneficiary.beneficiaryType === 'lead-agent' || beneficiary.beneficiaryType === 'co-agent';

    if (isAgent && !beneficiary.userId) {
      const agentId = available[next];

      if (!agentId) continue;

      next += 1;
      bound.push({ ...beneficiary, userId: agentId });
      continue;
    }

    bound.push(beneficiary);
  }

  return bound;
}

/* -------------------------------------------------------------------------- */
/* Moving a commission through its lifecycle                                      */
/* -------------------------------------------------------------------------- */

/**
 * Move a commission to a new status, refusing a move the lifecycle does not
 * allow.
 *
 * The check is made here rather than by the caller, so that no path into the
 * ledger can skip it.
 */
export function assertStatusTransition(
  from: CommissionStatus,
  to: CommissionStatus,
  commissionId: string,
): void {
  if (canTransitionCommissionStatus(from, to)) return;

  throw new ConvexError({
    code: 'invalid_transition',
    message: `A commission cannot go from "${from}" to "${to}".`,
    entityId: commissionId,
  });
}

/* -------------------------------------------------------------------------- */
/* Settling                                                                      */
/* -------------------------------------------------------------------------- */

/** The settlement, as the ledger sees it. */
export interface SettlementView {
  id: string;
  authorizedByUserId?: string;
  isAuthorized: boolean;
  isPaid: boolean;
  commissionIds: string[];
}

/**
 * Whether a commission may be marked settled.
 *
 * The rule is that a commission is settled only when there is an authorised
 * settlement that covers it. Everything else — approved, payable, a payment
 * that was merely recorded — is not settlement.
 */
export function assertCanSettle(
  commission: { id: string; status: CommissionStatus },
  settlement: SettlementView | null,
): void {
  if (canSettleCommission(commission, settlement)) return;

  if (!settlement) {
    throw new ConvexError({
      code: 'not_settled',
      message: 'A commission can only be settled by an authorised settlement record.',
      entityId: commission.id,
    });
  }

  if (!settlement.isAuthorized) {
    throw new ConvexError({
      code: 'not_settled',
      message: 'The settlement has not been authorised yet.',
      entityId: commission.id,
    });
  }

  if (!settlement.commissionIds.includes(commission.id)) {
    throw new ConvexError({
      code: 'not_settled',
      message: 'The settlement does not cover this commission.',
      entityId: commission.id,
    });
  }

  throw new ConvexError({
    code: 'not_settled',
    message: 'A commission must be payable before it can be settled.',
    entityId: commission.id,
  });
}

/* -------------------------------------------------------------------------- */
/* Statements                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Build a settlement statement from the commissions it covers.
 *
 * Re-exported from the engine so that the statement the dashboard shows and
 * the statement the settlement writes are worked out the same way.
 */
export { buildSettlementStatement };
