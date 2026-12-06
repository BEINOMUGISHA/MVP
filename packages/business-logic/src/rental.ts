/**
 * Rent collection: schedules, due dates, late fees, arrears and renewals.
 *
 * Everything here is pure. The rules about when rent falls due, how a late
 * fee is worked out and what a landlord is owed are the part of the platform
 * that has to be right, so they are written once, here, and every caller —
 * the invoice generator, the arrears report, the statement builder and the
 * tests — derives its answer from the same functions.
 *
 * Two ideas run through the file:
 *
 *  - An **invoice** says what is owed for a period. A **payment** says what
 *    was paid. They are separate records and are never merged; the balance on
 *    an invoice is the difference between the two.
 *  - **Arrears** and **rent balance** are different questions. Arrears is the
 *    rent that is *late*; the rent balance is everything that is unpaid,
 *    late or not.
 */
import { PAYMENT_PERIOD_MONTHS } from '@webinfo-net/shared';
import type { Currency, PaymentPeriod } from '@webinfo-net/shared';

import { addMonths, periodKey, type BillingPeriod } from './tenancy.js';
import { roundUgx } from './pricing.js';

/** How a late fee is worked out. */
export type LateFeeType = 'none' | 'percent' | 'flat';

/**
 * The terms on which rent is charged on one lease.
 *
 * This mirrors the `rentSchedules` table. It is defined here, in the pure
 * package, so the rules can be worked out — and tested — without a database.
 */
export interface RentSchedule {
  /** The amount charged each period. */
  amount: number;
  currency: Currency;
  /** How often it is charged. */
  frequency: PaymentPeriod;
  /** The day of the month it falls due, 1–31. */
  dueDayOfMonth: number;
  /** How many days after the due date the rent is still accepted. */
  gracePeriodDays: number;
  lateFeeType: LateFeeType;
  /** The late fee, as a percentage of rent or as a flat amount. */
  lateFeeValue: number;
  /** When the schedule starts. */
  startsOn: number;
  /** When it stops, for a schedule that has been superseded. */
  endsOn?: number;
  isActive: boolean;
}

export const DAY_MS = 1000 * 60 * 60 * 24;

/** Whole days between two timestamps, by calendar day. */
export function daysBetween(from: number, to: number): number {
  return Math.floor((to - from) / DAY_MS);
}

/**
 * The schedule a new lease starts on.
 *
 * A lease due on the first of the month with no fee is the ordinary case, and
 * is what the platform assumes when nobody says otherwise.
 */
export function defaultRentSchedule(
  amount: number,
  frequency: PaymentPeriod,
  startsOn: number,
  currency: Currency = 'UGX',
  overrides: Partial<RentSchedule> = {},
): RentSchedule {
  return {
    amount,
    currency,
    frequency,
    dueDayOfMonth: 1,
    gracePeriodDays: 0,
    lateFeeType: 'none',
    lateFeeValue: 0,
    startsOn,
    isActive: true,
    ...overrides,
  };
}

/**
 * The day a billing period's rent falls due.
 *
 * The rule is the `dueDayOfMonth` of the month the period begins. When a
 * lease starts after that day — a lease starting on the 20th with rent due on
 * the 15th, say — the due date moves to the same day in the following month,
 * because the earlier date has already passed and charging rent before the
 * tenancy began would be wrong.
 *
 * Days beyond the length of the month are clamped, so a schedule due on the
 * 31st falls on the 28th (or 29th) in February.
 */
export function computeDueDate(periodStart: number, schedule: RentSchedule): number {
  const start = new Date(periodStart);
  const year = start.getUTCFullYear();
  const month = start.getUTCMonth();
  const dueDay = clampDueDay(schedule.dueDayOfMonth, year, month);

  let due = Date.UTC(
    year,
    month,
    dueDay,
    start.getUTCHours(),
    start.getUTCMinutes(),
    start.getUTCSeconds(),
  );
  if (due < periodStart) {
    due = Date.UTC(
      year,
      month + 1,
      clampDueDay(schedule.dueDayOfMonth, year, month + 1),
      start.getUTCHours(),
      start.getUTCMinutes(),
      start.getUTCSeconds(),
    );
  }

  return due;
}

/** The due day, clamped to the length of the month it falls in. */
function clampDueDay(dueDayOfMonth: number, year: number, month: number): number {
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return Math.min(Math.max(Math.trunc(dueDayOfMonth), 1), daysInMonth);
}

/**
 * The date after which a late fee applies.
 *
 * The grace period is the number of days after the due date during which the
 * rent is still accepted without penalty.
 */
export function graceEndDate(dueDate: number, gracePeriodDays: number): number {
  return dueDate + Math.max(0, gracePeriodDays) * DAY_MS;
}

/** How many days late a due date is, counting only days past the grace period. */
export function daysLate(dueDate: number, gracePeriodDays: number, now: number): number {
  const lateFrom = graceEndDate(dueDate, gracePeriodDays);
  if (now <= lateFrom) return 0;
  return daysBetween(lateFrom, now);
}

/**
 * The late fee for an overdue amount.
 *
 * A percentage fee is worked out on the amount outstanding, and a flat fee
 * is charged once however long the rent is late — a tenant who is nine days
 * late is not charged nine flat fees.
 */
export function computeLateFee(
  outstanding: number,
  schedule: RentSchedule,
  lateByDays: number,
): number {
  if (lateByDays <= 0) return 0;
  if (schedule.lateFeeType === 'none') return 0;
  if (!Number.isFinite(schedule.lateFeeValue) || schedule.lateFeeValue <= 0) return 0;

  if (schedule.lateFeeType === 'percent') {
    return roundUgx((outstanding * schedule.lateFeeValue) / 100);
  }

  return roundUgx(schedule.lateFeeValue);
}

/** Where an invoice stands. */
export type InvoiceStatus = 'draft' | 'issued' | 'part-paid' | 'paid' | 'overdue' | 'void';

/**
 * Work out the status of an issued invoice.
 *
 * A draft is not derived — it is a state an invoice is put into when it is
 * written and left in until it is issued. A void is likewise a deliberate
 * act. Everything else follows from the money and the date, so an invoice
 * cannot sit in a state that disagrees with its own figures.
 */
export function deriveInvoiceStatus(input: {
  amount: number;
  amountPaid: number;
  dueDate: number;
  gracePeriodDays: number;
  now: number;
  voided?: boolean;
}): InvoiceStatus {
  if (input.voided) return 'void';

  const balance = input.amount - input.amountPaid;
  if (balance <= 0) return 'paid';
  if (input.amountPaid > 0) return 'part-paid';
  if (input.now > graceEndDate(input.dueDate, input.gracePeriodDays)) return 'overdue';
  return 'issued';
}

/**
 * Apply a payment to an invoice.
 *
 * The invoice is never overpaid: the balance stops at zero and the payment
 * keeps its own amount, so the difference stays visible on the payment.
 */
export function applyPaymentToInvoice(
  invoice: { amount: number; amountPaid: number },
  paymentAmount: number,
): { amountPaid: number; balance: number; status: InvoiceStatus; settled: boolean } {
  const amountPaid = roundUgx(invoice.amountPaid + Math.max(0, paymentAmount));
  const balance = roundUgx(Math.max(0, invoice.amount - amountPaid));

  return {
    amountPaid,
    balance,
    status: balance <= 0 ? 'paid' : 'part-paid',
    settled: balance <= 0,
  };
}

/** The payments that count towards a balance. */
export interface RentPayment {
  amount: number;
  /** The `YYYY-MM` period the payment settles. */
  periodKey?: string;
  invoiceId?: string;
  status: 'pending' | 'completed' | 'failed' | 'reversed';
  /** What the money was for. A deposit does not reduce rent owed. */
  kind?: 'rent' | 'deposit' | 'late-fee' | 'utility' | 'other';
  createdAt?: number;
}

/**
 * Total money actually received against a set of periods.
 *
 * Only completed payments count. A pending payment is a promise, a failed
 * one never happened, and a reversed one has been taken back. A deposit is
 * held against the lease and does not reduce the rent owed.
 */
export function settledPaymentsFor(
  payments: readonly RentPayment[],
  key: string,
  invoicePeriods: ReadonlyMap<string, string> = new Map(),
): number {
  return paymentsByPeriod(payments, invoicePeriods).get(key) ?? 0;
}

/**
 * The money actually received against each period, keyed by the period.
 *
 * A payment is matched to a period either by naming the period directly or by
 * naming the invoice, which is why the caller supplies the mapping from
 * invoice to period.
 */
export function paymentsByPeriod(
  payments: readonly RentPayment[],
  invoicePeriods: ReadonlyMap<string, string> = new Map(),
): Map<string, number> {
  const totals = new Map<string, number>();

  for (const payment of payments) {
    if (payment.status !== 'completed') continue;
    if (payment.kind === 'deposit') continue;

    const key =
      payment.periodKey ?? (payment.invoiceId ? invoicePeriods.get(payment.invoiceId) : undefined);
    if (!key) continue;

    totals.set(key, (totals.get(key) ?? 0) + payment.amount);
  }

  return totals;
}

/** One period of rent, and where it stands. */
export interface ArrearsLine {
  /** The `YYYY-MM` period. */
  key: string;
  periodStart: number;
  periodEnd: number;
  dueDate: number;
  /** The rent for the period, before any late fee. */
  rent: number;
  /** The total demand for the period: the rent plus any late fee. */
  amount: number;
  /** What has been paid against it. */
  amountPaid: number;
  /** What is still owed. */
  balance: number;
  /** The late fee, when the rent is late. */
  lateFee: number;
  /** What is owed in total: the balance, fee included. */
  totalDue: number;
  /** How many days past the grace period the rent is. */
  daysLate: number;
  status: InvoiceStatus;
  /** The invoice the period was billed on, when it has been billed. */
  invoiceId?: string;
}

/** The arrears picture across a lease. */
export interface ArrearsSummary {
  lines: ArrearsLine[];
  /** Everything unpaid, whether late or not. */
  totalOutstanding: number;
  /** The part of the unpaid total that is late. */
  totalArrears: number;
  /** The late fees in total. */
  totalLateFees: number;
  /** The oldest period that is still unpaid, if any. */
  oldestUnpaidPeriod: string | null;
  /** How many periods are behind. */
  periodsInArrears: number;
}

/**
 * An invoice, as the arrears calculation needs it.
 *
 * The invoice is the authority on what a period is owed: it carries any late
 * fee that has already been added, and the money paid against it. A period
 * that has not been invoiced yet is worked out from the schedule instead.
 */
export interface PeriodInvoice {
  /** The `YYYY-MM` period the invoice bills. */
  periodKey: string;
  /** The total the invoice asks for, fee included. */
  amount: number;
  /** What has been paid against it. */
  amountPaid: number;
  /** The late fee already inside the invoice. */
  lateFee?: number;
  dueDate: number;
  status: InvoiceStatus;
  invoiceId?: string;
}

/**
 * Work out what a lease owes.
 *
 * The periods come from the lease, the invoices from the ledger and the
 * payments from the transactions. Every period is reported on, whether it is
 * paid, due, or late, so that the arrears report and the tenant's balance
 * screen are the same calculation.
 *
 * A late fee is only counted once. When a period has been invoiced, the fee
 * that was added to that invoice is the fee that is reported; when it has not,
 * the fee that *would* apply now is shown, so that an unbilled period is
 * never quietly worth less than a billed one.
 */
export function computeArrears(
  periods: readonly BillingPeriod[],
  payments: readonly RentPayment[],
  schedule: RentSchedule,
  now: number = Date.now(),
  invoices: readonly PeriodInvoice[] = [],
): ArrearsSummary {
  const lines: ArrearsLine[] = [];

  const invoiceByPeriod = new Map<string, PeriodInvoice>();
  for (const invoice of invoices) invoiceByPeriod.set(invoice.periodKey, invoice);

  const invoicePeriods = new Map<string, string>();
  for (const invoice of invoices) {
    if (invoice.invoiceId) invoicePeriods.set(invoice.invoiceId, invoice.periodKey);
  }

  const paid = paymentsByPeriod(payments, invoicePeriods);

  for (const period of periods) {
    const invoice = invoiceByPeriod.get(period.key);
    const dueDate = invoice?.dueDate ?? computeDueDate(period.start, schedule);

    const amountPaid = roundUgx(Math.max(invoice?.amountPaid ?? 0, paid.get(period.key) ?? 0));

    // An invoice carries any late fee that has already been added, so the fee
    // is not added a second time.
    const lateFeeAlreadyCharged = invoice?.lateFee ?? 0;
    const rent = period.amount;

    const lateBy = daysLate(dueDate, schedule.gracePeriodDays, now);
    const lateFee =
      invoice && lateFeeAlreadyCharged > 0
        ? lateFeeAlreadyCharged
        : amountPaid < rent
          ? computeLateFee(Math.max(0, rent - amountPaid), schedule, lateBy)
          : 0;

    const amount = invoice?.amount ?? roundUgx(rent + lateFee);
    const balance = roundUgx(Math.max(0, amount - amountPaid));

    lines.push({
      key: period.key,
      periodStart: period.start,
      periodEnd: period.end,
      dueDate,
      rent,
      amount,
      amountPaid,
      balance,
      lateFee,
      totalDue: balance,
      daysLate: lateBy,
      invoiceId: invoice?.invoiceId,
      status:
        invoice?.status ??
        (balance <= 0 ? 'paid' : amountPaid > 0 ? 'part-paid' : lateBy > 0 ? 'overdue' : 'issued'),
    });
  }

  const unpaid = lines.filter((line) => line.balance > 0);
  const arrearsLines = unpaid.filter((line) => line.daysLate > 0);

  return {
    lines,
    totalOutstanding: roundUgx(unpaid.reduce((total, line) => total + line.balance, 0)),
    totalArrears: roundUgx(arrearsLines.reduce((total, line) => total + line.totalDue, 0)),
    totalLateFees: roundUgx(lines.reduce((total, line) => total + line.lateFee, 0)),
    oldestUnpaidPeriod: unpaid[0]?.key ?? null,
    periodsInArrears: arrearsLines.length,
  };
}

/**
 * Every period of a lease that rent is charged for.
 *
 * This is the lease's own schedule of charges: the periods the tenant pays
 * for, from the day the lease starts to the day it ends.
 *
 * A lease that ends part way through a period is charged pro rata for that
 * part. A tenancy of fifteen days in the last month does not cost a whole
 * month's rent, and billing it as though it did would be the sort of thing
 * a tenant rightly complains about.
 */
export function buildRentPeriods(
  startDate: number,
  endDate: number,
  amount: number,
  frequency: PaymentPeriod,
): BillingPeriod[] {
  const months = PAYMENT_PERIOD_MONTHS[frequency];
  const periods: BillingPeriod[] = [];
  if (months <= 0 || endDate <= startDate) return periods;

  let cursor = startDate;
  while (cursor < endDate) {
    const nominalEnd = addMonths(cursor, months);
    const end = Math.min(nominalEnd, endDate);

    const fullLength = nominalEnd - cursor;
    const actualLength = end - cursor;
    const periodAmount =
      end < nominalEnd && fullLength > 0 ? roundUgx((amount * actualLength) / fullLength) : amount;

    periods.push({
      start: cursor,
      end,
      amount: periodAmount,
      key: periodKey(cursor),
    });
    cursor = end;
  }

  return periods;
}

/** Where a lease stands in the run of its term. */
export type LeaseExpiryStatus = 'active' | 'expiring' | 'expired';

/**
 * How close a lease is to its end date.
 *
 * A lease inside the renewal window is `expiring`, so that the agency can
 * start the conversation before the tenant has to.
 */
export function leaseExpiryStatus(
  endDate: number,
  now: number = Date.now(),
  windowDays = 60,
): LeaseExpiryStatus {
  if (endDate <= now) return 'expired';
  if (endDate - now <= windowDays * DAY_MS) return 'expiring';
  return 'active';
}

/** The terms a renewal would run on. */
export interface RenewalTerms {
  /** The rent the renewal would charge. */
  rent: number;
  /** When the renewed lease would start. */
  startDate: number;
  /** When it would end. */
  endDate: number;
  /** The escalation applied to the rent. */
  escalationPercent: number;
}

/**
 * The terms of a renewal.
 *
 * The renewal runs straight on from the lease it replaces, so there is no gap
 * between the two and the tenant is not left without a tenancy while the
 * renewal is agreed.
 */
export function renewalTerms(input: {
  currentRent: number;
  escalationPercent: number;
  currentEndDate: number;
  termMonths?: number;
}): RenewalTerms {
  const termMonths = input.termMonths ?? 12;
  const rent = roundUgx(input.currentRent * (1 + input.escalationPercent / 100));

  return {
    rent,
    startDate: input.currentEndDate,
    endDate: addMonths(input.currentEndDate, termMonths),
    escalationPercent: input.escalationPercent,
  };
}

/** A reminder the platform owes a tenant. */
export interface ReminderPlan {
  kind: 'due-soon' | 'due-today' | 'overdue' | 'escalation';
  /** The period the reminder is about. */
  periodKey: string;
  dueDate: number;
  /** When the reminder should go out. */
  scheduledFor: number;
  /** The message to send. */
  message: string;
  /** The amount being chased. */
  amount: number;
  /** How many days late, when it is late. */
  daysLate: number;
}

/**
 * The reminders that are due for a lease.
 *
 * A reminder is planned once and acted on once: the plan is a list of what
 * should be said, not a list of what has been said.
 */
export function planReminders(
  periods: readonly BillingPeriod[],
  payments: readonly RentPayment[],
  schedule: RentSchedule,
  now: number = Date.now(),
  options: {
    leadDays?: number;
    escalationDays?: number;
    invoices?: readonly PeriodInvoice[];
  } = {},
): ReminderPlan[] {
  const leadDays = options.leadDays ?? 3;
  const escalationDays = options.escalationDays ?? 7;
  const reminders: ReminderPlan[] = [];

  const invoiceByPeriod = new Map<string, PeriodInvoice>();
  for (const invoice of options.invoices ?? []) invoiceByPeriod.set(invoice.periodKey, invoice);

  const invoicePeriods = new Map<string, string>();
  for (const invoice of options.invoices ?? []) {
    if (invoice.invoiceId) invoicePeriods.set(invoice.invoiceId, invoice.periodKey);
  }

  const paid = paymentsByPeriod(payments, invoicePeriods);

  for (const period of periods) {
    const invoice = invoiceByPeriod.get(period.key);
    const dueDate = invoice?.dueDate ?? computeDueDate(period.start, schedule);
    const amountPaid = roundUgx(Math.max(invoice?.amountPaid ?? 0, paid.get(period.key) ?? 0));
    const balance = roundUgx(Math.max(0, (invoice?.amount ?? period.amount) - amountPaid));
    if (balance <= 0) continue;

    const lateBy = daysLate(dueDate, schedule.gracePeriodDays, now);
    const daysUntilDue = daysBetween(now, dueDate);

    if (lateBy > 0) {
      const escalating = lateBy >= escalationDays;
      reminders.push({
        kind: escalating ? 'escalation' : 'overdue',
        periodKey: period.key,
        dueDate,
        scheduledFor: now,
        message: escalating
          ? `Rent for ${period.key} is ${lateBy} days overdue. Please settle UGX ${balance.toLocaleString('en-UG')}.`
          : `Rent for ${period.key} is overdue. Please settle UGX ${balance.toLocaleString('en-UG')}.`,
        amount: balance,
        daysLate: lateBy,
      });
      continue;
    }

    if (daysUntilDue === 0) {
      reminders.push({
        kind: 'due-today',
        periodKey: period.key,
        dueDate,
        scheduledFor: now,
        message: `Rent for ${period.key} is due today. Amount payable: UGX ${balance.toLocaleString('en-UG')}.`,
        amount: balance,
        daysLate: 0,
      });
      continue;
    }

    if (daysUntilDue > 0 && daysUntilDue <= leadDays) {
      reminders.push({
        kind: 'due-soon',
        periodKey: period.key,
        dueDate,
        scheduledFor: dueDate - leadDays * DAY_MS,
        message: `Rent for ${period.key} falls due in ${daysUntilDue} day${daysUntilDue === 1 ? '' : 's'}. Amount payable: UGX ${balance.toLocaleString('en-UG')}.`,
        amount: balance,
        daysLate: 0,
      });
    }
  }

  return reminders;
}

/** A security deposit and what has happened to it. */
export interface DepositLedger {
  /** What the lease says the deposit is. */
  amount: number;
  /** What is being held. */
  amountHeld: number;
  /** What has been taken off for damage or unpaid rent. */
  amountDeducted: number;
  /** What has gone back to the tenant. */
  amountRefunded: number;
  status: 'owed' | 'held' | 'part-refunded' | 'refunded' | 'forfeited';
}

/** A reason for taking money off a deposit. */
export interface DepositDeduction {
  /** Why the money was taken. */
  reason: string;
  /** How much was taken. */
  amount: number;
}

/**
 * Settle a deposit.
 *
 * The deductions are what the landlord keeps for damage or unpaid rent; what
 * is left is what goes back to the tenant. The two together can never exceed
 * what is being held — the total is capped, not trusted — and a deposit that
 * is not fully returned has to say why.
 */
export function settleDeposit(
  deposit: DepositLedger,
  deductions: readonly DepositDeduction[],
  refundAmount?: number,
): DepositLedger {
  const held = roundUgx(Math.max(0, deposit.amountHeld));
  const claimed = roundUgx(
    deductions.reduce((total, deduction) => total + Math.max(0, deduction.amount), 0),
  );
  const totalDeducted = roundUgx(Math.min(held, deposit.amountDeducted + claimed));
  const available = roundUgx(held - totalDeducted);

  // No refund asked for means "give back whatever is left".
  const requested = refundAmount === undefined ? available : roundUgx(Math.max(0, refundAmount));
  const refunded = roundUgx(Math.min(requested, available));

  let status: DepositLedger['status'];
  if (deposit.status === 'forfeited') status = 'forfeited';
  // Money kept for damage means the deposit was not returned in full, so it
  // is part-refunded however much of the rest went back.
  else if (totalDeducted > 0) status = 'part-refunded';
  else if (refunded > 0 && refunded >= held) status = 'refunded';
  else if (refunded > 0) status = 'part-refunded';
  else if (held > 0) status = 'held';
  else status = 'owed';

  return {
    amount: deposit.amount,
    amountHeld: held,
    amountDeducted: totalDeducted,
    amountRefunded: roundUgx(deposit.amountRefunded + refunded),
    status,
  };
}

/**
 * The total a landlord is left with.
 *
 * The agency's own fee comes off the gross, and the property's costs come off
 * what is left. A negative result is a real possibility and is reported as
 * it is, not clamped away.
 */
export function computeNetIncome(input: {
  grossIncome: number;
  expenses: number;
  managementFee?: number;
}): { grossIncome: number; totalExpenses: number; managementFee: number; netIncome: number } {
  const grossIncome = roundUgx(Math.max(0, input.grossIncome));
  const totalExpenses = roundUgx(Math.max(0, input.expenses));
  const managementFee = roundUgx(Math.max(0, input.managementFee ?? 0));

  return {
    grossIncome,
    totalExpenses,
    managementFee,
    netIncome: roundUgx(grossIncome - totalExpenses - managementFee),
  };
}

/**
 * The share of a rent payment that belongs to the landlord.
 *
 * The agency takes its fee first, and the landlord's share is what is left.
 * When a property is co-owned, each owner's share is taken out of the
 * landlord's share, not out of the gross — the agency fee is charged once.
 */
export function landlordShareOfPayment(input: {
  grossAmount: number;
  managementFeePercent: number;
  ownerSharePercent: number;
}): { managementFee: number; landlordAmount: number; ownerAmount: number } {
  const gross = roundUgx(Math.max(0, input.grossAmount));
  const managementFee = roundUgx((gross * Math.max(0, input.managementFeePercent)) / 100);
  const netRent = roundUgx(gross - managementFee);
  const ownerAmount = roundUgx((netRent * Math.max(0, input.ownerSharePercent)) / 100);

  return {
    managementFee,
    landlordAmount: netRent,
    ownerAmount,
  };
}
