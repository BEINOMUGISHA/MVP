/**
 * The commission engine.
 *
 * Everything here is pure. The rules about how much a deal is worth to the
 * people and organisations entitled to a share of it are the part of the
 * platform that has to be right — a commission ledger that cannot be
 * reproduced from its inputs is not a ledger, it is an assertion — so they
 * are written once, here, and every caller derives its answer from the same
 * functions.
 *
 * Three ideas run through the file.
 *
 *  - A **rule** says how much a kind of deal is worth: "a purchase is worth
 *    5% of the price", "a rental is worth one month's rent". A rule says
 *    nothing about who gets it.
 *  - An **arrangement** says who gets what: the platform, the agency, the
 *    lead agent, a co-agent, a referral partner. It is a list of shares
 *    against the total the rule produced.
 *  - A **calculation** is one rule and one arrangement applied to one deal,
 *    producing one gross figure and one line per beneficiary. Every figure it
 *    produces carries the inputs it came from, so it can be replayed.
 *
 * The money never moves here. A calculation says what is owed; the ledger
 * records it; an authorised settlement says it has been paid. Those are three
 * separate facts, and the engine is careful to keep them apart.
 */
import type { Currency } from '@webinfo-net/shared';

import { roundUgx } from './pricing.js';

/* -------------------------------------------------------------------------- */
/* Vocabulary                                                                   */
/* -------------------------------------------------------------------------- */

/** The kind of deal a commission can be earned on. */
export const COMMISSION_TRANSACTION_KINDS = ['purchase', 'rental'] as const;

export type CommissionTransactionKind = (typeof COMMISSION_TRANSACTION_KINDS)[number];

/**
 * Who a share of a commission is for.
 *
 * The five kinds are deliberately different from one another in the way they
 * are identified: an agent is a user, a referral partner is a partner record,
 * and the platform and the agency are named by their role alone. That
 * difference is what stops a rule from paying a commission to somebody who
 * cannot receive one.
 */
export const COMMISSION_BENEFICIARY_TYPES = [
  'platform',
  'agency',
  'lead-agent',
  'co-agent',
  'referral-partner',
] as const;

export type CommissionBeneficiaryType = (typeof COMMISSION_BENEFICIARY_TYPES)[number];

/** How the total commission for a deal is worked out. */
export const COMMISSION_BASES = ['percentage-of-deal', 'percentage-of-rent', 'fixed'] as const;

export type CommissionBasis = (typeof COMMISSION_BASES)[number];

/**
 * Where a rule comes from.
 *
 * A `platform` rule is the default the platform applies to every agency. An
 * `agency` rule is one agency overriding it. The agency rule always wins.
 */
export const COMMISSION_RULE_SCOPES = ['platform', 'agency'] as const;

export type CommissionRuleScope = (typeof COMMISSION_RULE_SCOPES)[number];

/**
 * The lifecycle of a commission.
 *
 * The order matters. A commission is *calculated* before anybody has looked
 * at it, *approved* once a manager has signed it off, *payable* once it has
 * entered a settlement run, and *settled* only when an authorised settlement
 * record says the money moved. *Reversed* is the way back out of any of them.
 */
export const COMMISSION_STATUSES = [
  'calculated',
  'pending-approval',
  'approved',
  'payable',
  'settled',
  'reversed',
] as const;

export type CommissionStatus = (typeof COMMISSION_STATUSES)[number];

/** How a share is expressed. */
export const COMMISSION_SHARE_TYPES = ['percentage', 'fixed'] as const;

export type CommissionShareType = (typeof COMMISSION_SHARE_TYPES)[number];

/* -------------------------------------------------------------------------- */
/* Rules and arrangements                                                       */
/* -------------------------------------------------------------------------- */

/**
 * One share of a commission.
 *
 * A percentage share is a percentage of the *gross* commission — the total the
 * rule produced. A fixed share is a sum of money taken off that same total.
 * Both are shares of one pot, which is why the two kinds can be mixed.
 */
export interface CommissionBeneficiary {
  /** Who the share is for. */
  beneficiaryType: CommissionBeneficiaryType;
  /** How the share is expressed. */
  shareType: CommissionShareType;
  /**
   * The percentage of the gross, when the share is a percentage; the amount
   * in shillings, when it is fixed.
   */
  share: number;
  /** The agent who receives it, for a lead agent or a co-agent. */
  userId?: string;
  /** The partner who receives it, for a referral partner. */
  partnerId?: string;
  /** A label to show on a statement when the person is not named elsewhere. */
  label?: string;
}

/**
 * A rule: how much a kind of deal is worth.
 */
export interface CommissionRule {
  /** The rule's id. */
  id?: string;
  /** The agency the rule belongs to. Absent for a platform-wide rule. */
  agencyId?: string;
  /** Where the rule comes from. */
  scope: CommissionRuleScope;
  /** What the rule is called. */
  name: string;
  /** The kind of deal the rule applies to. */
  transactionKind: CommissionTransactionKind;
  /** How the total is worked out. */
  basis: CommissionBasis;
  /** The rate, as a percentage, for a percentage basis. */
  rate: number;
  /** The total, for a fixed basis. */
  fixedAmount?: number;
  /** The least the rule can produce. */
  minAmount?: number;
  /** The most the rule can produce. */
  maxAmount?: number;
  /** How long after approval a commission stays payable. */
  payoutDays: number;
  /**
   * Which rule wins when more than one matches.
   *
   * Higher wins. The agency rule beats the platform rule whatever its
   * priority, so an agency can always override the default.
   */
  priority: number;
  /** Whether the rule may be used at all. */
  isActive: boolean;
  /** The rule starts applying here. */
  effectiveFrom: number;
  /** The rule stops applying here, when it has one. */
  effectiveTo?: number;
  /** Who gets what, when the rule carries its own arrangement. */
  beneficiaries?: CommissionBeneficiary[];
}

/* -------------------------------------------------------------------------- */
/* Calculation                                                                  */
/* -------------------------------------------------------------------------- */

/** The inputs a calculation is worked out from. */
export interface CommissionCalculationInput {
  /** What the deal is worth. */
  dealValue: number;
  /** The kind of deal. */
  transactionKind: CommissionTransactionKind;
  /**
   * The rent for one period, for a rental.
   *
   * Only used by the `percentage-of-rent` basis.
   */
  periodRent?: number;
  /**
   * How many periods the deal covers.
   *
   * Only used by the `percentage-of-rent` basis, to turn a monthly rent into
   * the value of the term.
   */
  periodCount?: number;
  /** The currency the amounts are in. */
  currency?: Currency;
}

/** One beneficiary's share of a calculated commission. */
export interface CommissionLine {
  beneficiaryType: CommissionBeneficiaryType;
  shareType: CommissionShareType;
  /** The share as it was configured — a percentage or a fixed amount. */
  share: number;
  /** The amount this beneficiary is owed. */
  amount: number;
  userId?: string;
  partnerId?: string;
  label?: string;
}

/** The result of one calculation. */
export interface CommissionCalculation {
  /** The total the rule produced, before it was split. */
  grossAmount: number;
  /** What each beneficiary is owed. */
  lines: CommissionLine[];
  /**
   * What is left of the gross after every beneficiary has been paid.
   *
   * This is the agency's own retained share, and it is stated rather than
   * hidden: a rule that pays 80% out has 20% left over, and the ledger should
   * say so.
   */
  retainedAmount: number;
  /** The currency the amounts are in. */
  currency: Currency;
  /** The rule the calculation came from, for the record. */
  ruleId?: string;
  /** The inputs, for the record. */
  input: CommissionCalculationInput;
}

/* -------------------------------------------------------------------------- */
/* Gross                                                                        */
/* -------------------------------------------------------------------------- */

/**
 * The total commission a rule produces for a deal.
 *
 * The basis decides what is being measured:
 *
 *  - `percentage-of-deal` takes a percentage of the whole deal — the price
 *    for a purchase, the total value of the term for a rental.
 *  - `percentage-of-rent` takes a percentage of one period's rent, multiplied
 *    by the number of periods the term covers.
 *  - `fixed` ignores the deal entirely.
 *
 * The minimum and maximum on the rule are applied last, so a rule can promise
 * a floor to a small deal and a ceiling to a large one.
 */
export function calculateGrossAmount(
  rule: CommissionRule,
  input: CommissionCalculationInput,
): number {
  if (!Number.isFinite(input.dealValue) || input.dealValue <= 0) return 0;

  let gross: number;

  switch (rule.basis) {
    case 'fixed': {
      gross = rule.fixedAmount ?? 0;
      break;
    }

    case 'percentage-of-rent': {
      const rent = input.periodRent ?? 0;
      const periods = input.periodCount ?? 1;

      if (!Number.isFinite(rent) || rent <= 0) return 0;
      if (!Number.isFinite(periods) || periods <= 0) return 0;
      if (!Number.isFinite(rule.rate) || rule.rate <= 0) return 0;

      gross = roundUgx((rent * periods * rule.rate) / 100);
      break;
    }

    case 'percentage-of-deal': {
      if (!Number.isFinite(rule.rate) || rule.rate <= 0) return 0;

      gross = roundUgx((input.dealValue * rule.rate) / 100);
      break;
    }
  }

  if (!Number.isFinite(gross) || gross <= 0) return 0;

  if (rule.minAmount !== undefined && gross < rule.minAmount) gross = rule.minAmount;
  if (rule.maxAmount !== undefined && gross > rule.maxAmount) gross = rule.maxAmount;

  return roundUgx(gross);
}

/* -------------------------------------------------------------------------- */
/* Splitting                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Split a gross commission between the beneficiaries.
 *
 * Percentage shares are taken of the gross. Fixed shares are taken off it.
 * What is left over is the agency's retained share.
 *
 * The lines always add up to the gross — or to less than it, with the rest
 * explicitly retained. They never add up to more, because the arrangement is
 * validated before it gets here and a caller that skips validation gets the
 * over-allocation capped rather than allowed to overdraw.
 */
export function splitCommissionPool(
  grossAmount: number,
  beneficiaries: readonly CommissionBeneficiary[],
): { lines: CommissionLine[]; retainedAmount: number } {
  const gross = roundUgx(Math.max(0, grossAmount));

  if (gross === 0 || beneficiaries.length === 0) {
    return { lines: [], retainedAmount: gross };
  }

  const lines: CommissionLine[] = [];
  let allocated = 0;

  for (const beneficiary of beneficiaries) {
    let amount: number;

    if (beneficiary.shareType === 'fixed') {
      amount = roundUgx(Math.max(0, beneficiary.share));
    } else {
      const percent = Math.max(0, beneficiary.share);
      amount = roundUgx((gross * percent) / 100);
    }

    // Never allocate more than the pot holds. The excess is dropped here
    // rather than allowed to bleed into another beneficiary's line.
    if (allocated + amount > gross) {
      amount = Math.max(0, gross - allocated);
    }

    allocated += amount;

    lines.push({
      beneficiaryType: beneficiary.beneficiaryType,
      shareType: beneficiary.shareType,
      share: beneficiary.share,
      amount,
      userId: beneficiary.userId,
      partnerId: beneficiary.partnerId,
      label: beneficiary.label,
    });
  }

  return { lines, retainedAmount: gross - allocated };
}

/* -------------------------------------------------------------------------- */
/* The calculation                                                              */
/* -------------------------------------------------------------------------- */

/**
 * Work out a commission from a rule and an arrangement.
 *
 * The arrangement may come from the rule itself, or be supplied separately —
 * which is what lets an agency keep one set of rules and vary the split per
 * deal without editing the rule.
 */
export function computeCommission(
  rule: CommissionRule,
  input: CommissionCalculationInput,
  beneficiaries?: readonly CommissionBeneficiary[],
): CommissionCalculation {
  const grossAmount = calculateGrossAmount(rule, input);
  const arrangement = beneficiaries ?? rule.beneficiaries ?? [];

  const { lines, retainedAmount } = splitCommissionPool(grossAmount, arrangement);

  return {
    grossAmount,
    lines,
    retainedAmount,
    currency: input.currency ?? 'UGX',
    ruleId: rule.id,
    input: {
      dealValue: input.dealValue,
      transactionKind: input.transactionKind,
      periodRent: input.periodRent,
      periodCount: input.periodCount,
      currency: input.currency ?? 'UGX',
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Completing the arrangement                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Fold whatever is left of the gross into the beneficiary that keeps it.
 *
 * A calculation says what the rule produced and who the arrangement named.
 * What it does not say is where the leftover goes — and money that is not
 * assigned to anybody is money nobody can account for. This puts the
 * remainder on the agency's own line, so the lines add up to the gross and
 * the ledger balances.
 *
 * When the arrangement already named the agency, the remainder is added to
 * that line rather than making a second one.
 */
export function completeArrangement(
  calculation: CommissionCalculation,
  retainedBeneficiaryType: CommissionBeneficiaryType = 'agency',
): CommissionCalculation {
  if (calculation.retainedAmount === 0) return calculation;

  const lines = [...calculation.lines];
  const existing = lines.find((line) => line.beneficiaryType === retainedBeneficiaryType);

  if (existing) {
    existing.amount += calculation.retainedAmount;
  } else {
    lines.push({
      beneficiaryType: retainedBeneficiaryType,
      shareType: 'fixed',
      share: calculation.retainedAmount,
      amount: calculation.retainedAmount,
      label: 'Retained',
    });
  }

  return {
    ...calculation,
    lines,
    retainedAmount: 0,
  };
}

/* -------------------------------------------------------------------------- */
/* Rule resolution                                                              */
/* -------------------------------------------------------------------------- */

/** What a rule is being resolved for. */
export interface CommissionRuleContext {
  /** The agency the deal belongs to. */
  agencyId: string;
  /** The kind of deal. */
  transactionKind: CommissionTransactionKind;
  /** The moment the rule has to be in force. */
  at: number;
}

/**
 * Whether a rule is in force at a moment.
 *
 * A rule has to be active, and the moment has to fall between its effective
 * dates. A rule with no end date runs until it is switched off.
 */
export function isRuleInForce(rule: CommissionRule, at: number): boolean {
  if (!rule.isActive) return false;
  if (at < rule.effectiveFrom) return false;
  if (rule.effectiveTo !== undefined && at >= rule.effectiveTo) return false;
  return true;
}

/**
 * Choose the rule that applies to a deal.
 *
 * An agency rule always beats a platform rule — that is the point of letting
 * an agency set its own terms. Within the same scope, the highest priority
 * wins; ties are broken by the most recently effective rule, and then by the
 * rule's name, so the answer never depends on the order the rows came back
 * in.
 */
export function resolveCommissionRule(
  rules: readonly CommissionRule[],
  context: CommissionRuleContext,
): CommissionRule | null {
  const matching = rules.filter(
    (rule) =>
      rule.transactionKind === context.transactionKind &&
      isRuleInForce(rule, context.at) &&
      (rule.scope === 'platform' || rule.agencyId === context.agencyId),
  );

  if (matching.length === 0) return null;

  matching.sort((a, b) => {
    const scopeDifference = scopeRank(b) - scopeRank(a);
    if (scopeDifference !== 0) return scopeDifference;

    if (b.priority !== a.priority) return b.priority - a.priority;

    if (b.effectiveFrom !== a.effectiveFrom) return b.effectiveFrom - a.effectiveFrom;

    return a.name.localeCompare(b.name);
  });

  return matching[0] ?? null;
}

/** Agency rules outrank platform rules. */
function scopeRank(rule: CommissionRule): number {
  return rule.scope === 'agency' ? 1 : 0;
}

/* -------------------------------------------------------------------------- */
/* Validation                                                                   */
/* -------------------------------------------------------------------------- */

/** Why an arrangement cannot be used. */
export interface ArrangementProblem {
  /** Which beneficiary the problem is about, when it is about one. */
  beneficiaryIndex?: number;
  /** What is wrong, in words a person can act on. */
  message: string;
}

/**
 * Check that an arrangement can be used.
 *
 * The rules are:
 *
 *  - there is at least one beneficiary;
 *  - a percentage share is between 0 and 100, and they add up to no more
 *    than 100 — because they are shares of one pot;
 *  - a fixed share is not negative;
 *  - an agent is named for an agent beneficiary, and a partner for a referral
 *    partner — because a share that names nobody has nowhere to go;
 *  - the platform and the agency are named by role alone, so they must not
 *    carry a user or a partner.
 */
export function validateArrangement(
  beneficiaries: readonly CommissionBeneficiary[],
): ArrangementProblem[] {
  const problems: ArrangementProblem[] = [];

  if (beneficiaries.length === 0) {
    problems.push({ message: 'A commission needs at least one beneficiary.' });
    return problems;
  }

  let percentageTotal = 0;

  beneficiaries.forEach((beneficiary, index) => {
    if (!Number.isFinite(beneficiary.share)) {
      problems.push({ beneficiaryIndex: index, message: 'A share must be a number.' });
      return;
    }

    if (beneficiary.share < 0) {
      problems.push({ beneficiaryIndex: index, message: 'A share cannot be negative.' });
    }

    if (beneficiary.shareType === 'percentage') {
      if (beneficiary.share < 0) {
        problems.push({
          beneficiaryIndex: index,
          message: 'A percentage share cannot be negative.',
        });
      }

      if (beneficiary.share > 100) {
        problems.push({
          beneficiaryIndex: index,
          message: 'A percentage share cannot be more than 100%.',
        });
      }

      percentageTotal += beneficiary.share;
    } else if (!Number.isInteger(beneficiary.share)) {
      problems.push({
        beneficiaryIndex: index,
        message: 'A fixed share must be a whole number of shillings.',
      });
    }

    switch (beneficiary.beneficiaryType) {
      case 'lead-agent':
      case 'co-agent':
        if (!beneficiary.userId) {
          problems.push({
            beneficiaryIndex: index,
            message: 'Name the agent who receives this share.',
          });
        }
        break;

      case 'referral-partner':
        if (!beneficiary.partnerId) {
          problems.push({
            beneficiaryIndex: index,
            message: 'Name the referral partner who receives this share.',
          });
        }
        break;

      case 'platform':
      case 'agency':
        if (beneficiary.userId || beneficiary.partnerId) {
          problems.push({
            beneficiaryIndex: index,
            message: 'This share is paid to a role, not to a named person.',
          });
        }
        break;
    }
  });

  if (percentageTotal > 100) {
    problems.push({
      message: `Percentage shares add up to ${percentageTotal}%. They cannot be more than 100%.`,
    });
  }

  return problems;
}

/**
 * Check that a rule is usable.
 */
export function validateCommissionRule(rule: CommissionRule): ArrangementProblem[] {
  const problems: ArrangementProblem[] = [];

  if (!rule.name || rule.name.trim().length === 0) {
    problems.push({ message: 'Give the rule a name.' });
  }

  if (!Number.isFinite(rule.rate) || rule.rate < 0) {
    problems.push({ message: 'A rate cannot be negative.' });
  }

  // A rate is a percentage, so a hundred is the most it can be. Without
  // this ceiling a rule of 5000% is accepted and every commission
  // calculated under it is nonsense — and the nonsense pays out.
  if (Number.isFinite(rule.rate) && rule.rate > 100) {
    problems.push({ message: 'A rate cannot be more than 100%.' });
  }

  if (rule.basis === 'fixed') {
    if (rule.fixedAmount === undefined || rule.fixedAmount <= 0) {
      problems.push({ message: 'A fixed rule needs an amount.' });
    }
  } else if (!Number.isFinite(rule.rate) || rule.rate <= 0) {
    problems.push({ message: 'A percentage rule needs a rate above zero.' });
  }

  // Money is counted in whole shillings. A rule that quotes three and a
  // bit shillings cannot be settled, because there is no such amount.
  if (rule.fixedAmount !== undefined && !Number.isInteger(rule.fixedAmount)) {
    problems.push({ message: 'A fixed amount must be a whole number of shillings.' });
  }

  if (rule.minAmount !== undefined && !Number.isInteger(rule.minAmount)) {
    problems.push({ message: 'The minimum must be a whole number of shillings.' });
  }

  if (rule.maxAmount !== undefined && !Number.isInteger(rule.maxAmount)) {
    problems.push({ message: 'The maximum must be a whole number of shillings.' });
  }

  if (rule.minAmount !== undefined && rule.minAmount < 0) {
    problems.push({ message: 'The minimum cannot be negative.' });
  }

  if (rule.maxAmount !== undefined && rule.maxAmount < 0) {
    problems.push({ message: 'The maximum cannot be negative.' });
  }

  if (rule.minAmount !== undefined && rule.maxAmount !== undefined) {
    if (rule.minAmount > rule.maxAmount) {
      problems.push({ message: 'The minimum cannot be above the maximum.' });
    }
  }

  if (rule.effectiveTo !== undefined && rule.effectiveTo <= rule.effectiveFrom) {
    problems.push({ message: 'The rule must end after it starts.' });
  }

  if (!Number.isFinite(rule.payoutDays) || rule.payoutDays < 0) {
    problems.push({ message: 'A payout period cannot be negative.' });
  }

  if (Number.isFinite(rule.payoutDays) && !Number.isInteger(rule.payoutDays)) {
    problems.push({ message: 'A payout period must be a whole number of days.' });
  }

  if (rule.beneficiaries && rule.beneficiaries.length > 0) {
    problems.push(...validateArrangement(rule.beneficiaries));
  }

  return problems;
}

/* -------------------------------------------------------------------------- */
/* The lifecycle                                                                */
/* -------------------------------------------------------------------------- */

/**
 * The moves a commission may make.
 *
 * Every commission starts `calculated`. It is submitted for approval, it is
 * approved or refused, it becomes payable once it enters a settlement run,
 * and it is settled only when an authorised settlement record says the money
 * moved. It may be reversed from any state except after it has been reversed
 * already.
 */
export const COMMISSION_STATUS_TRANSITIONS: Record<CommissionStatus, readonly CommissionStatus[]> =
  {
    calculated: ['pending-approval', 'reversed'],
    'pending-approval': ['approved', 'reversed'],
    approved: ['payable', 'reversed'],
    payable: ['settled', 'reversed'],
    settled: ['reversed'],
    reversed: [],
  };

/** Whether a commission may move from one state to another. */
export function canTransitionCommissionStatus(
  from: CommissionStatus,
  to: CommissionStatus,
): boolean {
  return COMMISSION_STATUS_TRANSITIONS[from].includes(to);
}

/**
 * The states a commission may move to from where it is now.
 */
export function nextCommissionStatuses(from: CommissionStatus): CommissionStatus[] {
  return [...COMMISSION_STATUS_TRANSITIONS[from]];
}

/**
 * Whether a status counts as money that has left the business.
 *
 * Only a settled commission has been paid. Everything else is still owed,
 * still being checked, or on its way back.
 */
export function isSettledStatus(status: CommissionStatus): boolean {
  return status === 'settled';
}

/**
 * Whether a status counts as money that is owed.
 *
 * An approved commission is owed, but it is not yet payable — it has not been
 * through a settlement run. A reversed commission is not owed at all.
 */
export function isPayableStatus(status: CommissionStatus): boolean {
  return status === 'payable';
}

/* -------------------------------------------------------------------------- */
/* Settlement                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * The record that authorises money moving.
 *
 * A settlement statement is the one thing that can make a commission
 * `settled`. Without one, a commission may be approved and it may be payable,
 * but it is not settled — and the ledger must not pretend otherwise.
 */
export interface CommissionSettlementRecord {
  /** The settlement's id. */
  id: string;
  /** Who authorised it. */
  authorizedByUserId?: string;
  /** Whether it has been authorised at all. */
  isAuthorized: boolean;
  /** Whether it has been paid out. */
  isPaid: boolean;
  /** The commissions it covers. */
  commissionIds: readonly string[];
}

/**
 * Whether a commission may be marked settled.
 *
 * Three things must all be true: the commission is payable, there is a
 * settlement that covers it, and that settlement has been authorised by
 * somebody.
 */
export function canSettleCommission(
  commission: { id: string; status: CommissionStatus },
  settlement: CommissionSettlementRecord | null | undefined,
): boolean {
  if (commission.status !== 'payable') return false;
  if (!settlement) return false;
  if (!settlement.isAuthorized) return false;
  return settlement.commissionIds.includes(commission.id);
}

/* -------------------------------------------------------------------------- */
/* Statements                                                                   */
/* -------------------------------------------------------------------------- */

/** One beneficiary's line on a settlement statement. */
export interface SettlementStatementLine {
  beneficiaryType: CommissionBeneficiaryType;
  userId?: string;
  partnerId?: string;
  label: string;
  /** How many commissions the line covers. */
  count: number;
  /** The total owed on the line. */
  amount: number;
  currency: Currency;
}

/** A settlement statement: what is owed to whom, over a period. */
export interface SettlementStatement {
  /** The lines, one per beneficiary. */
  lines: SettlementStatementLine[];
  /** The total owed across every line. */
  totalAmount: number;
  currency: Currency;
}

/** A commission as the statement builder sees it. */
export interface SettleableCommission {
  id: string;
  beneficiaryType: CommissionBeneficiaryType;
  userId?: string;
  partnerId?: string;
  label?: string;
  amount: number;
  currency: Currency;
  status: CommissionStatus;
}

/**
 * The label a beneficiary is shown under on a statement.
 */
export function beneficiaryLabel(
  commission: Pick<SettleableCommission, 'beneficiaryType' | 'userId' | 'partnerId' | 'label'>,
  names?: {
    agency?: string;
    partnerNames?: Record<string, string>;
    userNames?: Record<string, string>;
  },
): string {
  if (commission.label) return commission.label;

  switch (commission.beneficiaryType) {
    case 'platform':
      return 'Platform';

    case 'agency':
      return names?.agency ?? 'Agency';

    case 'lead-agent':
      return names?.userNames?.[commission.userId ?? ''] ?? 'Lead agent';

    case 'co-agent':
      return names?.userNames?.[commission.userId ?? ''] ?? 'Co-agent';

    case 'referral-partner':
      return names?.partnerNames?.[commission.partnerId ?? ''] ?? 'Referral partner';
  }
}

/**
 * Build a settlement statement from the commissions that are payable.
 *
 * The lines are grouped by beneficiary, so an agent with three deals payable
 * has one line on the statement and not three. The order is stable: by
 * beneficiary type, then by name, so two statements built from the same
 * commissions are identical.
 */
export function buildSettlementStatement(
  commissions: readonly SettleableCommission[],
  names?: {
    agency?: string;
    partnerNames?: Record<string, string>;
    userNames?: Record<string, string>;
  },
): SettlementStatement {
  const grouped = new Map<string, SettlementStatementLine>();

  for (const commission of commissions) {
    const key = [
      commission.beneficiaryType,
      commission.userId ?? '',
      commission.partnerId ?? '',
    ].join('|');

    const existing = grouped.get(key);

    if (existing) {
      existing.count += 1;
      existing.amount += commission.amount;
      continue;
    }

    grouped.set(key, {
      beneficiaryType: commission.beneficiaryType,
      userId: commission.userId,
      partnerId: commission.partnerId,
      label: beneficiaryLabel(commission, names),
      count: 1,
      amount: commission.amount,
      currency: commission.currency,
    });
  }

  const lines = [...grouped.values()].sort((a, b) => {
    if (a.beneficiaryType !== b.beneficiaryType) {
      return a.beneficiaryType.localeCompare(b.beneficiaryType);
    }
    return a.label.localeCompare(b.label);
  });

  const totalAmount = lines.reduce((total, line) => total + line.amount, 0);

  return {
    lines,
    totalAmount,
    currency: lines[0]?.currency ?? 'UGX',
  };
}

/* -------------------------------------------------------------------------- */
/* Totals                                                                       */
/* -------------------------------------------------------------------------- */

/** What a set of commissions adds up to. */
export interface CommissionTotals {
  /** The number of commissions. */
  count: number;
  /** The total of every commission. */
  totalAmount: number;
  /** The total for each status. */
  byStatus: Record<CommissionStatus, number>;
  /** The total for each beneficiary type. */
  byBeneficiaryType: Record<CommissionBeneficiaryType, number>;
  /** The total still owed — approved and payable, but not yet settled. */
  outstandingAmount: number;
  /** The total already paid out. */
  settledAmount: number;
  /** The total that was reversed. */
  reversedAmount: number;
}

/**
 * Total up a set of commissions.
 *
 * The totals are what the financial dashboard shows, and what a settlement run
 * is checked against, so they are derived from the records and never stored
 * separately.
 */
export function commissionTotals(commissions: readonly SettleableCommission[]): CommissionTotals {
  const byStatus = Object.fromEntries(COMMISSION_STATUSES.map((status) => [status, 0])) as Record<
    CommissionStatus,
    number
  >;

  const byBeneficiaryType = Object.fromEntries(
    COMMISSION_BENEFICIARY_TYPES.map((type) => [type, 0]),
  ) as Record<CommissionBeneficiaryType, number>;

  let totalAmount = 0;
  let outstandingAmount = 0;
  let settledAmount = 0;
  let reversedAmount = 0;

  for (const commission of commissions) {
    totalAmount += commission.amount;
    byStatus[commission.status] += commission.amount;
    byBeneficiaryType[commission.beneficiaryType] += commission.amount;

    if (commission.status === 'settled') {
      settledAmount += commission.amount;
    } else if (commission.status === 'reversed') {
      reversedAmount += commission.amount;
    } else if (commission.status === 'approved' || commission.status === 'payable') {
      outstandingAmount += commission.amount;
    }
  }

  return {
    count: commissions.length,
    totalAmount,
    byStatus,
    byBeneficiaryType,
    outstandingAmount,
    settledAmount,
    reversedAmount,
  };
}

/**
 * The window a settlement statement covers.
 */
export interface CommissionPeriod {
  periodStart: number;
  periodEnd: number;
}

/**
 * Whether a timestamp falls inside a period.
 *
 * The period is half-open — it covers the start and everything up to, but not
 * including, the end — so a period that ends where the next one begins does
 * not count the same commission twice.
 */
export function isWithinPeriod(timestamp: number, period: CommissionPeriod): boolean {
  return timestamp >= period.periodStart && timestamp < period.periodEnd;
}
