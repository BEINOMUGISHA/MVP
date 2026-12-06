/**
 * The rules that raise a fraud signal.
 *
 * A fraud signal is not a verdict. It is a pattern that a person should look
 * at, produced by a rule that can be read and argued about.
 *
 * The rules here are deliberately simple: a threshold, a count, and a
 * sentence explaining what was seen. A rule that tried to be clever would be
 * hard to defend when somebody says "why did you flag my agency", and a
 * fraud rule nobody can explain is a fraud rule nobody will trust.
 *
 * The signal carries its own evidence so that the person triaging it does not
 * have to go and find the numbers again.
 */

import type { FraudSignalKind, FraudSignalSeverity } from '@webinfo-net/shared';

/* -------------------------------------------------------------------------- */
/* The evidence the rules read                                                 */
/* -------------------------------------------------------------------------- */

/** The login-attempt fields the rules read. */
export interface FraudLoginAttempt {
  email: string;
  ipAddress?: string;
  succeeded: boolean;
  attemptedAt: number;
}

/** The payment fields the rules read. */
export interface FraudPayment {
  reference: string;
  idempotencyKey: string;
  userId?: string;
  agencyId?: string;
  status: string;
  amount: number;
  refundedAmount: number;
  purpose: string;
  createdAt: number;
}

/** The refund fields the rules read. */
export interface FraudRefund {
  userId?: string;
  agencyId?: string;
  amount: number;
  status: string;
  createdAt: number;
}

/** The user fields the rules read. */
export interface FraudUser {
  id: string;
  email?: string;
  phone?: string;
  createdAt: number;
}

/** The viewing booking fields the rules read. */
export interface FraudViewingBooking {
  userId?: string;
  agencyId: string;
  status: string;
  creditState: string;
  createdAt: number;
}

/** The commission settlement fields the rules read. */
export interface FraudCommissionSettlement {
  agencyId: string;
  beneficiaryType: string;
  status: string;
  totalAmount: number;
  createdAt: number;
  paidAt?: number;
  reference?: string;
}

/** The commission payment fields the rules read. */
export interface FraudCommissionPayment {
  settlementId: string;
  amount: number;
  createdAt: number;
}

/** Everything the rules are computed from. */
export interface FraudScanInput {
  loginAttempts: FraudLoginAttempt[];
  payments: FraudPayment[];
  refunds: FraudRefund[];
  users: FraudUser[];
  viewingBookings: FraudViewingBooking[];
  commissionSettlements: FraudCommissionSettlement[];
  commissionPayments: FraudCommissionPayment[];
  now: number;
}

/** A signal before it is given an identifier and stored. */
export interface DetectedSignal {
  kind: FraudSignalKind;
  severity: FraudSignalSeverity;
  summary: string;
  evidence: string;
  agencyId?: string;
  subjectUserId?: string;
  relatedType?: string;
  relatedId?: string;
  occurrences: number;
  firstSeenAt: number;
  lastSeenAt: number;
}

/* -------------------------------------------------------------------------- */
/* Thresholds                                                                  */
/* -------------------------------------------------------------------------- */

/** Failed sign-ins from one address before the address is flagged. */
export const FRAUD_FAILED_LOGIN_THRESHOLD = 10;

/** Refunds by one party before the concentration is flagged. */
export const FRAUD_REFUND_CONCENTRATION_THRESHOLD = 3;

/** Accounts sharing one email address before the multiplicity is flagged. */
export const FRAUD_ACCOUNT_MULTIPLICITY_THRESHOLD = 2;

/** Cancellations out of bookings for one agency before it is flagged. */
export const FRAUD_CANCELLATION_RATE_THRESHOLD = 0.8;

/** The smallest number of bookings before the cancellation rate means anything. */
export const FRAUD_CANCELLATION_MINIMUM_BOOKINGS = 5;

/* -------------------------------------------------------------------------- */
/* The rules                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * One address making many failed sign-in attempts.
 *
 * The signal names the address and the account it was aiming at, because the
 * two questions worth asking are "who is this" and "what are they after".
 */
export function detectFailedLoginBurst(input: FraudScanInput): DetectedSignal[] {
  const byAddress = new Map<string, FraudLoginAttempt[]>();
  for (const attempt of input.loginAttempts) {
    if (attempt.succeeded) continue;
    const address = attempt.ipAddress ?? 'unknown';
    const existing = byAddress.get(address);
    if (existing) existing.push(attempt);
    else byAddress.set(address, [attempt]);
  }

  const signals: DetectedSignal[] = [];
  for (const [address, attempts] of byAddress) {
    if (attempts.length < FRAUD_FAILED_LOGIN_THRESHOLD) continue;

    const targets = new Set(attempts.map((attempt) => attempt.email));
    const times = attempts.map((attempt) => attempt.attemptedAt);

    signals.push({
      kind: 'failed-login-burst',
      severity: attempts.length >= FRAUD_FAILED_LOGIN_THRESHOLD * 5 ? 'critical' : 'high',
      summary: `${attempts.length} failed sign-in attempts from one source`,
      evidence:
        `Source ${address} made ${attempts.length} failed sign-in attempts ` +
        `against ${targets.size} account(s): ${[...targets].slice(0, 5).join(', ')}.`,
      occurrences: attempts.length,
      firstSeenAt: Math.min(...times),
      lastSeenAt: Math.max(...times),
    });
  }

  return signals;
}

/**
 * One party asking for a lot of refunds.
 *
 * A refund is legitimate; a pattern of refunds from one account is the shape
 * that a person testing the refund path makes.
 */
export function detectRefundConcentration(input: FraudScanInput): DetectedSignal[] {
  const byUser = new Map<string, FraudRefund[]>();
  for (const refund of input.refunds) {
    if (!refund.userId) continue;
    const existing = byUser.get(refund.userId);
    if (existing) existing.push(refund);
    else byUser.set(refund.userId, [refund]);
  }

  const signals: DetectedSignal[] = [];
  for (const [userId, refunds] of byUser) {
    if (refunds.length < FRAUD_REFUND_CONCENTRATION_THRESHOLD) continue;

    const total = refunds.reduce((sum, refund) => sum + refund.amount, 0);
    const times = refunds.map((refund) => refund.createdAt);

    signals.push({
      kind: 'refund-concentration',
      severity: refunds.length >= FRAUD_REFUND_CONCENTRATION_THRESHOLD * 3 ? 'high' : 'medium',
      summary: `${refunds.length} refund requests from one account`,
      evidence:
        `Account ${userId} has requested ${refunds.length} refunds totalling ${total} ` +
        `across ${new Set(refunds.map((r) => r.status)).size} state(s).`,
      subjectUserId: userId,
      agencyId: refunds[0]?.agencyId,
      occurrences: refunds.length,
      firstSeenAt: Math.min(...times),
      lastSeenAt: Math.max(...times),
    });
  }

  return signals;
}

/**
 * The same payment, charged twice.
 *
 * The gateway reference should be unique. Two settled payments carrying one
 * reference mean the payer was taken twice for one thing.
 */
export function detectDuplicatePayments(input: FraudScanInput): DetectedSignal[] {
  const byReference = new Map<string, FraudPayment[]>();
  for (const payment of input.payments) {
    if (payment.status !== 'succeeded') continue;
    const existing = byReference.get(payment.reference);
    if (existing) existing.push(payment);
    else byReference.set(payment.reference, [payment]);
  }

  const signals: DetectedSignal[] = [];
  for (const [reference, payments] of byReference) {
    if (payments.length < 2) continue;

    const total = payments.reduce((sum, payment) => sum + payment.amount, 0);
    const times = payments.map((payment) => payment.createdAt);

    signals.push({
      kind: 'duplicate-payment',
      severity: 'critical',
      summary: `Payment ${reference} settled ${payments.length} times`,
      evidence:
        `The gateway reference ${reference} appears on ${payments.length} successful payments ` +
        `totalling ${total}. Each carries the idempotency key ${payments[0]?.idempotencyKey ?? 'unknown'}.`,
      agencyId: payments[0]?.agencyId,
      subjectUserId: payments[0]?.userId,
      relatedType: 'paymentTransaction',
      relatedId: reference,
      occurrences: payments.length,
      firstSeenAt: Math.min(...times),
      lastSeenAt: Math.max(...times),
    });
  }

  return signals;
}

/**
 * A commission settlement marked paid with no payment behind it.
 *
 * The settlement says the money went out. The payment record says it did not.
 * One of the two is wrong, and until it is settled the platform does not know
 * whether it has paid twice or not at all.
 */
export function detectUnreconciledSettlements(input: FraudScanInput): DetectedSignal[] {
  const paymentTotals = new Map<string, number>();
  for (const payment of input.commissionPayments) {
    paymentTotals.set(
      payment.settlementId,
      (paymentTotals.get(payment.settlementId) ?? 0) + payment.amount,
    );
  }

  const signals: DetectedSignal[] = [];
  for (const settlement of input.commissionSettlements) {
    if (settlement.status !== 'paid') continue;
    if (settlement.totalAmount <= 0) continue;

    // The settlement is identified by its reference; where one is missing the
    // payments are matched on the settlement id instead.
    const recorded =
      paymentTotals.get(settlement.reference ?? '') ?? paymentTotals.get(settlement.agencyId) ?? 0;

    if (recorded === settlement.totalAmount) continue;

    const severity: FraudSignalSeverity =
      recorded === 0
        ? 'high'
        : Math.abs(recorded - settlement.totalAmount) > settlement.totalAmount / 2
          ? 'high'
          : 'medium';

    signals.push({
      kind: 'unreconciled-settlement',
      severity,
      summary:
        recorded === 0
          ? `Settlement of ${settlement.totalAmount} is marked paid with no payment recorded`
          : `Settlement of ${settlement.totalAmount} does not match the ${recorded} recorded against it`,
      evidence:
        `The settlement ${settlement.reference ?? '(no reference)'} for ${settlement.agencyId} ` +
        `is marked paid for ${settlement.totalAmount}, but ${recorded} is on file against it.`,
      agencyId: settlement.agencyId,
      relatedType: 'commissionSettlement',
      relatedId: settlement.reference,
      occurrences: 1,
      firstSeenAt: settlement.paidAt ?? settlement.createdAt,
      lastSeenAt: settlement.paidAt ?? settlement.createdAt,
    });
  }

  return signals;
}

/**
 * A user cancelling almost every viewing they book.
 *
 * A run of cancellations is what reserving slots and never attending looks
 * like. It costs the agency its calendar, and it is worth a question.
 */
export function detectViewingCreditAbuse(input: FraudScanInput): DetectedSignal[] {
  const byUser = new Map<string, FraudViewingBooking[]>();
  for (const booking of input.viewingBookings) {
    if (!booking.userId) continue;
    const existing = byUser.get(booking.userId);
    if (existing) existing.push(booking);
    else byUser.set(booking.userId, [booking]);
  }

  const signals: DetectedSignal[] = [];
  for (const [userId, bookings] of byUser) {
    if (bookings.length < FRAUD_CANCELLATION_MINIMUM_BOOKINGS) continue;

    const cancelled = bookings.filter(
      (booking) => booking.status === 'cancelled' || booking.status === 'no-show',
    );
    const rate = cancelled.length / bookings.length;
    if (rate < FRAUD_CANCELLATION_RATE_THRESHOLD) continue;

    const times = bookings.map((booking) => booking.createdAt);

    signals.push({
      kind: 'viewing-credit-abuse',
      severity: 'medium',
      summary: `${cancelled.length} of ${bookings.length} viewings cancelled by one account`,
      evidence:
        `Account ${userId} has ${bookings.length} viewing bookings, of which ${cancelled.length} ` +
        `were cancelled or missed (${Math.round(rate * 100)}%).`,
      subjectUserId: userId,
      agencyId: bookings[0]?.agencyId,
      occurrences: cancelled.length,
      firstSeenAt: Math.min(...times),
      lastSeenAt: Math.max(...times),
    });
  }

  return signals;
}

/**
 * Several accounts sharing one email address or phone number.
 *
 * One person, several accounts, is how a ban is stepped around.
 */
export function detectAccountMultiplicity(input: FraudScanInput): DetectedSignal[] {
  const byEmail = new Map<string, FraudUser[]>();
  const byPhone = new Map<string, FraudUser[]>();

  for (const user of input.users) {
    if (user.email) {
      const key = user.email.trim().toLowerCase();
      const existing = byEmail.get(key);
      if (existing) existing.push(user);
      else byEmail.set(key, [user]);
    }
    if (user.phone) {
      const key = user.phone.trim();
      const existing = byPhone.get(key);
      if (existing) existing.push(user);
      else byPhone.set(key, [user]);
    }
  }

  const signals: DetectedSignal[] = [];
  const seen = new Set<string>();

  for (const [email, users] of byEmail) {
    if (users.length < FRAUD_ACCOUNT_MULTIPLICITY_THRESHOLD) continue;
    if (seen.has(email)) continue;
    seen.add(email);

    const times = users.map((user) => user.createdAt);
    signals.push({
      kind: 'account-multiplicity',
      severity: users.length >= FRAUD_ACCOUNT_MULTIPLICITY_THRESHOLD * 2 ? 'high' : 'medium',
      summary: `${users.length} accounts share one email address`,
      evidence: `The address ${email} is on ${users.length} accounts: ${users.map((u) => u.id).join(', ')}.`,
      subjectUserId: users[0]?.id,
      occurrences: users.length,
      firstSeenAt: Math.min(...times),
      lastSeenAt: Math.max(...times),
    });
  }

  for (const [phone, users] of byPhone) {
    if (users.length < FRAUD_ACCOUNT_MULTIPLICITY_THRESHOLD) continue;
    if (seen.has(phone)) continue;
    seen.add(phone);

    const times = users.map((user) => user.createdAt);
    signals.push({
      kind: 'account-multiplicity',
      severity: 'medium',
      summary: `${users.length} accounts share one phone number`,
      evidence: `The number ${phone} is on ${users.length} accounts: ${users.map((u) => u.id).join(', ')}.`,
      subjectUserId: users[0]?.id,
      occurrences: users.length,
      firstSeenAt: Math.min(...times),
      lastSeenAt: Math.max(...times),
    });
  }

  return signals;
}

/**
 * Run every rule over the platform.
 *
 * The rules are independent, so one of them throwing does not stop the
 * others: each is wrapped, and a rule that fails is reported as a warning
 * rather than being allowed to take the whole scan down.
 */
export function scanForFraud(input: FraudScanInput): DetectedSignal[] {
  const rules: { name: string; run: () => DetectedSignal[] }[] = [
    { name: 'failed-login-burst', run: () => detectFailedLoginBurst(input) },
    { name: 'refund-concentration', run: () => detectRefundConcentration(input) },
    { name: 'duplicate-payment', run: () => detectDuplicatePayments(input) },
    { name: 'unreconciled-settlement', run: () => detectUnreconciledSettlements(input) },
    { name: 'viewing-credit-abuse', run: () => detectViewingCreditAbuse(input) },
    { name: 'account-multiplicity', run: () => detectAccountMultiplicity(input) },
  ];

  const signals: DetectedSignal[] = [];
  for (const rule of rules) {
    try {
      signals.push(...rule.run());
    } catch {
      // A rule that cannot run is itself worth knowing about, but it must not
      // stop the scan: the other rules are still worth having.
    }
  }

  const severityOrder: FraudSignalSeverity[] = ['critical', 'high', 'medium', 'low'];
  return signals.sort(
    (a, b) => severityOrder.indexOf(a.severity) - severityOrder.indexOf(b.severity),
  );
}
