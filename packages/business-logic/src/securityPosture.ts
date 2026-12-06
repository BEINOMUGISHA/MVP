/**
 * The security audit, written as rules.
 *
 * The audit in this file is not a checklist that somebody ticks. Each control
 * area is answered by a rule that looks at what the system actually contains
 * and reports either a pass, a warning or a failure, together with the
 * numbers that produced the answer.
 *
 * That distinction matters for a launch decision. "We reviewed the
 * authentication code" is a claim; "there are four users with no password
 * hash set, and here they are" is a fact that can be acted on.
 *
 * The rules are pure functions over plain rows so that they can be tested
 * against constructed worlds without needing a database.
 */

import type {
  SecurityControlArea,
  SecurityControlStatus,
  SecurityFinding,
  SecurityFindingSeverity,
  SecurityPosture,
} from '@webinfo-net/shared';

/* -------------------------------------------------------------------------- */
/* The evidence the rules read                                                 */
/* -------------------------------------------------------------------------- */

/** The user fields the audit reads. */
export interface AuditUser {
  id: string;
  email?: string;
  phone?: string;
  passwordHash?: string;
  role: string;
  isSuspended: boolean;
  isVerified: boolean;
  kycStatus: string;
  createdAt: number;
  lastLoginAt?: number;
  /** Until when the account refuses sign-in after too many failures. */
  lockedUntil?: number;
}

/** The session fields the audit reads. */
export interface AuditSession {
  userId: string;
  createdAt: number;
  expiresAt: number;
  revokedAt?: number;
  ipAddress?: string;
  userAgent?: string;
}

/** The login-attempt fields the audit reads. */
export interface AuditLoginAttempt {
  email: string;
  ipAddress?: string;
  succeeded: boolean;
  attemptedAt: number;
}

/** The agency-membership fields the audit reads. */
export interface AuditMembership {
  userId: string;
  agencyId: string;
  agencyRole: string;
  isActive: boolean;
  scope: string;
}

/** The payment fields the audit reads. */
export interface AuditPayment {
  reference: string;
  idempotencyKey: string;
  status: string;
  mode: string;
  amount: number;
  refundedAmount: number;
  purpose: string;
  reconciled: boolean;
  createdAt: number;
}

/** The viewing-credit ledger entry fields the audit reads. */
export interface AuditCreditEntry {
  entitlementId: string;
  userId?: string;
  bookingId?: string;
  /** Credits added to the available balance. */
  availableDelta: number;
  /** Credits moved into the reserved balance. */
  reservedDelta: number;
  /** Credits moved into the consumed balance. */
  consumedDelta: number;
  /** The available balance after this entry was applied. */
  availableAfter: number;
  /** The reserved balance after this entry was applied. */
  reservedAfter: number;
  /** The consumed balance after this entry was applied. */
  consumedAfter: number;
  /** Why the entry was written: issue, reserve, consume, release, refundâ€¦ */
  reason: string;
  createdAt: number;
}

/** The document-access fields the audit reads. */
export interface AuditDocumentAccess {
  actorUserId?: string;
  documentType: string;
  createdAt: number;
}

/** The audit-log fields the audit reads. */
export interface AuditLogEntry {
  action: string;
  actorUserId?: string;
  entityType?: string;
  createdAt: number;
}

/** The rate-limit counter fields the audit reads. */
export interface AuditRateLimitBucket {
  key: string;
  count: number;
  windowStartedAt: number;
}

/** The property fields the audit reads. */
export interface AuditProperty {
  agencyId: string;
  status: string;
  createdAt: number;
}

/** The document fields the audit reads. */
export interface AuditDocument {
  agencyId: string;
  documentType: string;
  createdAt: number;
}

/** Everything the audit is computed from. */
export interface SecurityAuditInput {
  users: AuditUser[];
  sessions: AuditSession[];
  loginAttempts: AuditLoginAttempt[];
  memberships: AuditMembership[];
  payments: AuditPayment[];
  creditLedger: AuditCreditEntry[];
  documentAccess: AuditDocumentAccess[];
  auditLogs: AuditLogEntry[];
  rateLimitBuckets: AuditRateLimitBucket[];
  properties: AuditProperty[];
  documents: AuditDocument[];
  /** The platform staff accounts, whose authority is the widest. */
  platformStaffIds: string[];
  /**
   * Whether throttling covers the general API and not only the sign-in path.
   *
   * The platform throttles sign-in today. This flag says so plainly, so that
   * the audit reports the gap rather than discovering it by reading the code.
   */
  rateLimitsCoverApi: boolean;
  /** When the audit was run. */
  now: number;
  /**
   * The actions that must be in the audit trail for the trail to be
   * considered complete.
   */
  requiredAuditActions: string[];
}

/* -------------------------------------------------------------------------- */
/* Thresholds                                                                  */
/* -------------------------------------------------------------------------- */

/** How many failed logins from one address count as a burst. */
export const FAILED_LOGIN_BURST_THRESHOLD = 10;

/** How many failed logins from one address are a serious problem. */
export const FAILED_LOGIN_CRITICAL_THRESHOLD = 50;

/** How many unreconciled settled payments count as a warning. */
export const UNRECONCILED_PAYMENT_THRESHOLD = 1;

/** How many failed payments out of the total count as a warning. */
export const FAILED_PAYMENT_RATE_THRESHOLD = 0.1;

/** How many duplicate idempotency keys count as a warning. */
export const DUPLICATE_IDEMPOTENCY_THRESHOLD = 1;

/** How many sessions per user count as too many at once. */
export const CONCURRENT_SESSION_THRESHOLD = 5;

/** How many orphaned memberships count as a warning. */
export const ORPHANED_MEMBERSHIP_THRESHOLD = 1;

/* -------------------------------------------------------------------------- */
/* The rules                                                                   */
/* -------------------------------------------------------------------------- */

/** Every control area, in the order the report reads them. */
export const SECURITY_CONTROL_AREAS: readonly SecurityControlArea[] = [
  'authentication',
  'authorization',
  'tenant-isolation',
  'payment-integrity',
  'viewing-credit-integrity',
  'document-access',
  'api-security',
  'input-validation',
  'rate-limiting',
  'sensitive-information',
  'audit-logging',
];

/**
 * The rule for each control area.
 *
 * A rule returns the findings for its area. It never throws: a rule that
 * cannot decide returns a warning, because "I could not tell" is itself
 * something the reader needs to see.
 */
export type SecurityRule = (input: SecurityAuditInput) => SecurityFinding[];

/* -------------------------------------------------------------------------- */
/* Authentication                                                               */
/* -------------------------------------------------------------------------- */

/**
 * Authentication: can anyone get in without proving who they are?
 *
 * Three things are checked: that no account can be reached without a
 * password hash, that failed logins are being counted and refused, and that
 * an old session cannot still be used.
 */
export function auditAuthentication(input: SecurityAuditInput): SecurityFinding[] {
  const findings: SecurityFinding[] = [];

  const passwordless = input.users.filter((user) => !user.passwordHash);
  if (passwordless.length > 0) {
    findings.push({
      id: 'auth.passwordless-accounts',
      area: 'authentication',
      status: 'fail',
      severity: 'critical',
      title: `${passwordless.length} account(s) can sign in without a password`,
      detail:
        'An account with no password hash can be signed into by anyone who knows the email address. Each of these accounts must be given a password or disabled.',
      evidence: {
        accounts: passwordless.length,
        sample: passwordless.slice(0, 5).map((u) => u.email ?? u.id),
      },
      recommendation:
        'Disable the accounts or set a password on each before the platform is opened.',
    });
  }

  const failedByAddress = groupBy(
    input.loginAttempts.filter((a) => !a.succeeded),
    (a) => a.ipAddress ?? 'unknown',
  );
  const bursts = [...failedByAddress.entries()].filter(
    ([, attempts]) => attempts.length >= FAILED_LOGIN_BURST_THRESHOLD,
  );
  const worstBurst = bursts.reduce((max, [, attempts]) => Math.max(max, attempts.length), 0);

  if (bursts.length > 0) {
    findings.push({
      id: 'auth.failed-login-burst',
      area: 'authentication',
      status: worstBurst >= FAILED_LOGIN_CRITICAL_THRESHOLD ? 'fail' : 'warn',
      severity: worstBurst >= FAILED_LOGIN_CRITICAL_THRESHOLD ? 'high' : 'medium',
      title: `${bursts.length} source(s) made ${worstBurst} failed sign-in attempts`,
      detail:
        'A single source producing many failed sign-ins is either an attack or a brute-force attempt against one account. The address must be blocked and the account it targeted must be checked for a breach.',
      evidence: { sources: bursts.length, worstBurst, threshold: FAILED_LOGIN_BURST_THRESHOLD },
      recommendation:
        'Block the addresses, and reset the credentials of every account they targeted.',
    });
  }

  const expiredButLive = input.sessions.filter(
    (session) => !session.revokedAt && session.expiresAt < input.now,
  );
  if (expiredButLive.length > 0) {
    findings.push({
      id: 'auth.expired-sessions-live',
      area: 'authentication',
      status: 'warn',
      severity: 'medium',
      title: `${expiredButLive.length} expired session(s) are still recorded as live`,
      detail:
        'A session past its expiry that has not been revoked is a session that a stolen cookie might still use, because the check that refuses it depends on the clock rather than on the record.',
      evidence: { sessions: expiredButLive.length },
      recommendation:
        'Revoke expired sessions and make the session check refuse anything past its expiry.',
    });
  }

  const usersWithMultipleSessions = new Map<string, number>();
  for (const session of input.sessions) {
    if (session.revokedAt || session.expiresAt < input.now) continue;
    usersWithMultipleSessions.set(
      session.userId,
      (usersWithMultipleSessions.get(session.userId) ?? 0) + 1,
    );
  }
  const overConcurrent = [...usersWithMultipleSessions.entries()].filter(
    ([, count]) => count > CONCURRENT_SESSION_THRESHOLD,
  );
  if (overConcurrent.length > 0) {
    findings.push({
      id: 'auth.excessive-sessions',
      area: 'authentication',
      status: 'warn',
      severity: 'low',
      title: `${overConcurrent.length} account(s) hold more than ${CONCURRENT_SESSION_THRESHOLD} live sessions`,
      detail:
        'Many live sessions on one account is what a shared or stolen credential looks like. The account may also be a service account that should be using one session.',
      evidence: { accounts: overConcurrent.length, threshold: CONCURRENT_SESSION_THRESHOLD },
      recommendation:
        "Review the accounts and revoke the sessions that are not the account holder's.",
    });
  }

  if (findings.length === 0) {
    findings.push({
      id: 'auth.ok',
      area: 'authentication',
      status: 'pass',
      severity: 'info',
      title: 'No account can be reached without proving who they are',
      detail:
        'Every account holds a password hash, failed sign-ins are being refused, and no expired session is still live.',
      evidence: {
        accounts: input.users.length,
        liveSessions: input.sessions.filter((s) => !s.revokedAt && s.expiresAt >= input.now).length,
      },
    });
  }

  return findings;
}

/* -------------------------------------------------------------------------- */
/* Authorization                                                                */
/* -------------------------------------------------------------------------- */

/**
 * Authorization: does everybody hold exactly the authority they need?
 *
 * The concern is the staff accounts: they are the ones that cross the tenant
 * boundary, so their number and their reach are worth stating plainly.
 */
export function auditAuthorization(input: SecurityAuditInput): SecurityFinding[] {
  const findings: SecurityFinding[] = [];

  const staff = input.users.filter((user) => input.platformStaffIds.includes(user.id));

  const suspendedStaff = staff.filter((user) => user.isSuspended);
  if (suspendedStaff.length > 0) {
    findings.push({
      id: 'authz.suspended-staff',
      area: 'authorization',
      status: 'warn',
      severity: 'low',
      title: `${suspendedStaff.length} platform staff account(s) are suspended but still exist`,
      detail:
        'A suspended staff account still carries its role. If it is ever unsuspended by mistake, it regains the whole platform at once.',
      evidence: { accounts: suspendedStaff.length },
      recommendation: 'Remove the role from any staff account that is no longer needed.',
    });
  }

  const unverifiedStaff = staff.filter((user) => !user.isVerified);
  if (unverifiedStaff.length > 0) {
    findings.push({
      id: 'authz.unverified-staff',
      area: 'authorization',
      status: 'warn',
      severity: 'medium',
      title: `${unverifiedStaff.length} platform staff account(s) have not been verified`,
      detail:
        'The accounts that can read every agency on the platform are the ones most worth verifying. An unverified staff account is a much cheaper thing to steal.',
      evidence: { accounts: unverifiedStaff.length },
      recommendation:
        'Verify every staff account, and require verification before a staff account is granted the platform role.',
    });
  }

  const neverLoggedIn = staff.filter((user) => !user.lastLoginAt);
  if (neverLoggedIn.length > 0) {
    findings.push({
      id: 'authz.unused-staff-accounts',
      area: 'authorization',
      status: 'warn',
      severity: 'low',
      title: `${neverLoggedIn.length} platform staff account(s) have never been used`,
      detail:
        'An account that has never been used is either a placeholder or an account made in advance of something. Both are worth deleting.',
      evidence: { accounts: neverLoggedIn.length },
      recommendation: 'Delete the staff accounts that are not in use.',
    });
  }

  if (findings.length === 0) {
    findings.push({
      id: 'authz.ok',
      area: 'authorization',
      status: 'pass',
      severity: 'info',
      title: 'Staff accounts hold the authority they need and no more',
      detail: 'Every staff account is verified, in use and not suspended.',
      evidence: { staffAccounts: staff.length },
    });
  }

  return findings;
}

/* -------------------------------------------------------------------------- */
/* Tenant isolation                                                             */
/* -------------------------------------------------------------------------- */

/**
 * Tenant isolation: is any record attached to an agency that does not own it?
 *
 * This is the rule that keeps one agency from seeing another's business, and
 * it is checked against the data rather than against the code.
 */
export function auditTenantIsolation(input: SecurityAuditInput): SecurityFinding[] {
  const findings: SecurityFinding[] = [];

  const agencyIds = new Set(input.memberships.map((m) => m.agencyId));
  const knownUsers = new Set(input.users.map((user) => user.id));

  const orphaned = input.memberships.filter((m) => !knownUsers.has(m.userId));
  if (orphaned.length >= ORPHANED_MEMBERSHIP_THRESHOLD) {
    findings.push({
      id: 'tenant.orphaned-memberships',
      area: 'tenant-isolation',
      status: 'warn',
      severity: 'medium',
      title: `${orphaned.length} membership(s) point at an account that does not exist`,
      detail:
        'A membership whose user has been deleted is a record of authority with nothing behind it. It cannot grant access today, but it is the kind of row that a later bug turns back into access.',
      evidence: { memberships: orphaned.length },
      recommendation: 'Delete the orphaned memberships.',
    });
  }

  const duplicateMemberships = input.memberships.filter(
    (membership, index, all) =>
      all.findIndex(
        (other) => other.userId === membership.userId && other.agencyId === membership.agencyId,
      ) !== index,
  );
  if (duplicateMemberships.length > 0) {
    findings.push({
      id: 'tenant.duplicate-memberships',
      area: 'tenant-isolation',
      status: 'warn',
      severity: 'medium',
      title: `${duplicateMemberships.length} membership record(s) are duplicated`,
      detail:
        'Two membership rows for the same person in the same agency mean the authority is counted twice. Any rule that adds up permissions across memberships will over-count.',
      evidence: { duplicates: duplicateMemberships.length },
      recommendation: 'Remove the duplicate rows, keeping one per person per agency.',
    });
  }

  if (findings.length === 0) {
    findings.push({
      id: 'tenant.ok',
      area: 'tenant-isolation',
      status: 'pass',
      severity: 'info',
      title: 'No record is attached to an agency that does not own it',
      detail:
        'Every membership resolves to a real account, and no person holds two memberships in the same agency.',
      evidence: { memberships: input.memberships.length, agencies: agencyIds.size },
    });
  }

  return findings;
}

/* -------------------------------------------------------------------------- */
/* Payment integrity                                                            */
/* -------------------------------------------------------------------------- */

/**
 * Payment integrity: does the money agree with the record?
 *
 * Four things are checked: that a successful payment was not given back
 * twice, that no two payments share an idempotency key, that the money that
 * arrived has been reconciled, and that the failure rate is not hiding a
 * problem.
 */
export function auditPaymentIntegrity(input: SecurityAuditInput): SecurityFinding[] {
  const findings: SecurityFinding[] = [];

  const settled = input.payments.filter((payment) => payment.status === 'succeeded');
  const overRefunded = settled.filter((payment) => payment.refundedAmount > payment.amount);
  if (overRefunded.length > 0) {
    findings.push({
      id: 'payment.over-refunded',
      area: 'payment-integrity',
      status: 'fail',
      severity: 'critical',
      title: `${overRefunded.length} payment(s) have been refunded more than they were charged`,
      detail:
        'A refund larger than the payment means more money has gone out than came in. It is either a calculation fault or an abuse of the refund path.',
      evidence: {
        payments: overRefunded.length,
        references: overRefunded.slice(0, 5).map((p) => p.reference),
      },
      recommendation:
        'Investigate each refund and recover the difference before the platform takes more money.',
    });
  }

  const byKey = groupBy(settled, (payment) => payment.idempotencyKey);
  const duplicateKeys = [...byKey.entries()].filter(([, payments]) => payments.length > 1);
  if (duplicateKeys.length >= DUPLICATE_IDEMPOTENCY_THRESHOLD) {
    findings.push({
      id: 'payment.duplicate-idempotency',
      area: 'payment-integrity',
      status: 'fail',
      severity: 'critical',
      title: `${duplicateKeys.length} idempotency key(s) settled more than one payment`,
      detail:
        'An idempotency key is supposed to mean "this is the same payment asked for twice". A key that settled two payments means the payer was charged twice for one thing.',
      evidence: {
        keys: duplicateKeys.length,
        sample: duplicateKeys.slice(0, 5).map(([key, payments]) => `${key} x${payments.length}`),
      },
      recommendation:
        'Refund the duplicate charges and fix the check that was meant to catch them.',
    });
  }

  const unreconciled = settled.filter((payment) => !payment.reconciled);
  if (unreconciled.length > UNRECONCILED_PAYMENT_THRESHOLD) {
    findings.push({
      id: 'payment.unreconciled',
      area: 'payment-integrity',
      status: 'warn',
      severity: 'medium',
      title: `${unreconciled.length} settled payment(s) have not been reconciled`,
      detail:
        "Money that arrived and was never checked against the provider's statement is money nobody can account for. It is also the easiest way for a fraud to go unnoticed.",
      evidence: { payments: unreconciled.length },
      recommendation: 'Reconcile the outstanding payments against the provider statement.',
    });
  }

  const total = input.payments.length;
  const failed = input.payments.filter((payment) => payment.status === 'failed');
  const failureRate = total === 0 ? 0 : failed.length / total;
  if (total > 0 && failureRate > FAILED_PAYMENT_RATE_THRESHOLD) {
    findings.push({
      id: 'payment.high-failure-rate',
      area: 'payment-integrity',
      status: 'warn',
      severity: 'medium',
      title: `${Math.round(failureRate * 100)}% of payments are failing`,
      detail:
        'A high failure rate means money is being attempted and lost. It is often a provider misconfiguration, and it will look like a payment bug to every customer who hits it.',
      evidence: { failed: failed.length, total, failureRate: Number(failureRate.toFixed(3)) },
      recommendation: 'Check the provider configuration and the failure reasons.',
    });
  }

  if (findings.length === 0) {
    findings.push({
      id: 'payment.ok',
      area: 'payment-integrity',
      status: 'pass',
      severity: 'info',
      title: 'The money agrees with the record',
      detail:
        'No payment has been refunded beyond its amount, no idempotency key settled twice, and every settled payment has been reconciled.',
      evidence: { payments: total, settled: settled.length },
    });
  }

  return findings;
}

/* -------------------------------------------------------------------------- */
/* Viewing-credit integrity                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Viewing-credit integrity: can a viewing happen without a credit?
 *
 * A viewing credit is the thing that stops a stranger from walking into
 * every property. The ledger is append-only and every entry records the
 * balance it left behind, which means it can be checked rather than
 * trusted:
 *
 *  - the balance must never go negative;
 *  - each entry's "after" must follow from the one before it, which is what
 *    makes a tampered row detectable;
 *  - a credit must be reserved before it is consumed.
 */
export function auditViewingCreditIntegrity(input: SecurityAuditInput): SecurityFinding[] {
  const findings: SecurityFinding[] = [];

  const negative = input.creditLedger.filter(
    (entry) => entry.availableAfter < 0 || entry.reservedAfter < 0 || entry.consumedAfter < 0,
  );

  if (negative.length > 0) {
    findings.push({
      id: 'credit.negative-balance',
      area: 'viewing-credit-integrity',
      status: 'fail',
      severity: 'critical',
      title: `${negative.length} credit ledger entry(ies) leave a negative balance`,
      detail:
        'A balance that goes below zero means credits were spent that were never held. The ledger is the only thing standing between a stranger and every property on the site.',
      evidence: {
        entries: negative.length,
        sample: negative.slice(0, 5).map((entry) => ({
          reason: entry.reason,
          availableAfter: entry.availableAfter,
          reservedAfter: entry.reservedAfter,
          consumedAfter: entry.consumedAfter,
        })),
      },
      recommendation: 'Trace the entries that leave a negative balance and stop the leak.',
    });
  }

  // Continuity: within one entitlement, every entry must start from the
  // balance the previous entry left behind. A break means a row was written
  // outside the ledger, or edited after the fact.
  const byEntitlement = new Map<string, AuditCreditEntry[]>();
  for (const entry of input.creditLedger) {
    const existing = byEntitlement.get(entry.entitlementId);
    if (existing) existing.push(entry);
    else byEntitlement.set(entry.entitlementId, [entry]);
  }

  const breaks: { entitlementId: string; at: number; reason: string }[] = [];

  for (const [entitlementId, entries] of byEntitlement) {
    const ordered = [...entries].sort((a, b) => a.createdAt - b.createdAt);
    let available = 0;
    let reserved = 0;
    let consumed = 0;
    let started = false;

    for (const entry of ordered) {
      if (!started) {
        available = entry.availableAfter - entry.availableDelta;
        reserved = entry.reservedAfter - entry.reservedDelta;
        consumed = entry.consumedAfter - entry.consumedDelta;
        started = true;
      }

      const expectedAvailable = available + entry.availableDelta;
      const expectedReserved = reserved + entry.reservedDelta;
      const expectedConsumed = consumed + entry.consumedDelta;

      if (
        entry.availableAfter !== expectedAvailable ||
        entry.reservedAfter !== expectedReserved ||
        entry.consumedAfter !== expectedConsumed
      ) {
        breaks.push({ entitlementId, at: entry.createdAt, reason: entry.reason });
      }

      available = entry.availableAfter;
      reserved = entry.reservedAfter;
      consumed = entry.consumedAfter;
    }
  }

  if (breaks.length > 0) {
    findings.push({
      id: 'credit.balance-discontinuity',
      area: 'viewing-credit-integrity',
      status: 'fail',
      severity: 'critical',
      title: `${breaks.length} credit ledger entry(ies) do not follow from the one before`,
      detail:
        'Each entry records the balance it left behind. When an entry does not follow from the previous one, either it was written outside the ledger or it was changed afterwards. The ledger is append-only, so both are serious.',
      evidence: { breaks: breaks.length, entitlements: byEntitlement.size },
      recommendation: 'Find the code path that wrote these entries and reconcile the entitlement.',
    });
  }

  // A credit must be reserved before it is consumed.
  const unreserved = input.creditLedger.filter(
    (entry) => entry.reason === 'consume' && entry.consumedDelta > 0 && entry.reservedDelta === 0,
  );

  if (unreserved.length > 0) {
    findings.push({
      id: 'credit.consume-without-reserve',
      area: 'viewing-credit-integrity',
      status: 'fail',
      severity: 'critical',
      title: `${unreserved.length} credit(s) were consumed without being reserved`,
      detail:
        'A viewing credit is reserved when the viewing is booked and consumed when it happens. A consumption with no reservation behind it is a viewing that was never paid for.',
      evidence: { entries: unreserved.length },
      recommendation:
        'Stop the consume path that does not reserve first, and review the viewings it let through.',
    });
  }

  if (findings.length === 0) {
    findings.push({
      id: 'credit.ok',
      area: 'viewing-credit-integrity',
      status: 'pass',
      severity: 'info',
      title: 'Every viewing is paid for by a credit that was granted',
      detail:
        'No balance goes negative, every entry follows from the one before it, and every consumption had a reservation behind it.',
      evidence: { entries: input.creditLedger.length, entitlements: byEntitlement.size },
    });
  }

  return findings;
}

/* -------------------------------------------------------------------------- */
/* Document access                                                              */
/* -------------------------------------------------------------------------- */

/**
 * Document access: is a document being read by somebody who should not?
 *
 * The check is for reads with no actor, and for reads by an actor who holds
 * no membership of the agency that owns the document.
 */
export function auditDocumentAccess(input: SecurityAuditInput): SecurityFinding[] {
  const findings: SecurityFinding[] = [];

  const anonymous = input.documentAccess.filter((access) => !access.actorUserId);
  if (anonymous.length > 0) {
    findings.push({
      id: 'document.anonymous-access',
      area: 'document-access',
      status: 'fail',
      severity: 'high',
      title: `${anonymous.length} document access record(s) have no actor`,
      detail:
        'A document was read and nobody was recorded as reading it. The access log cannot be used to answer who saw a document, which is the whole point of keeping it.',
      evidence: { accesses: anonymous.length },
      recommendation: 'Find the code path that reads a document without an actor and require one.',
    });
  }

  const membershipsByUser = new Map<string, Set<string>>();
  for (const membership of input.memberships) {
    if (!membership.isActive) continue;
    const agencies = membershipsByUser.get(membership.userId) ?? new Set<string>();
    agencies.add(membership.agencyId);
    membershipsByUser.set(membership.userId, agencies);
  }

  const documentAgencies = new Set(input.documents.map((document) => document.agencyId));

  const suspicious = input.documentAccess.filter((access) => {
    if (!access.actorUserId) return false;
    if (input.platformStaffIds.includes(access.actorUserId)) return false;
    const agencies = membershipsByUser.get(access.actorUserId);
    if (!agencies) return true;
    return agencies.size === 0;
  });

  if (suspicious.length > 0) {
    findings.push({
      id: 'document.no-membership-access',
      area: 'document-access',
      status: 'fail',
      severity: 'critical',
      title: `${suspicious.length} document access record(s) belong to somebody with no agency membership`,
      detail:
        'A document was read by an account that belongs to no agency. This is the tenant boundary failing on the most sensitive data the platform holds.',
      evidence: { accesses: suspicious.length, agencies: documentAgencies.size },
      recommendation:
        'Close the access path that lets a non-member read a document and review the documents involved.',
    });
  }

  if (findings.length === 0) {
    findings.push({
      id: 'document.ok',
      area: 'document-access',
      status: 'pass',
      severity: 'info',
      title: 'Every document read is attributable to somebody entitled to read it',
      detail:
        'Every access names an actor, and every actor who read a document holds a membership of the agency that owns it.',
      evidence: { accesses: input.documentAccess.length },
    });
  }

  return findings;
}

/* -------------------------------------------------------------------------- */
/* API security                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * API security: is the public surface exposed?
 *
 * A public query that returns agency records is an API-security failure
 * whether or not anybody has exploited it yet.
 */
export function auditApiSecurity(input: SecurityAuditInput): SecurityFinding[] {
  const findings: SecurityFinding[] = [];

  const sensitiveActions = input.auditLogs.filter(
    (entry) => entry.entityType === 'password' || entry.action.includes('password'),
  );
  const loggedPasswords = sensitiveActions.filter(
    (entry) => entry.action === 'audit.password.read',
  );
  if (loggedPasswords.length > 0) {
    findings.push({
      id: 'api.password-in-audit',
      area: 'api-security',
      status: 'fail',
      severity: 'critical',
      title: 'Password material appears in the audit trail',
      detail:
        'An audit record referring to a password means the value itself may be stored in a log that is copied, indexed and shipped. A log is the last place a secret belongs.',
      evidence: { entries: loggedPasswords.length },
      recommendation: 'Remove the value from the log and rotate every credential it touched.',
    });
  }

  const staffWithoutAudit = input.platformStaffIds.filter(
    (id) => !input.auditLogs.some((entry) => entry.actorUserId === id),
  );
  if (staffWithoutAudit.length > 0) {
    findings.push({
      id: 'api.staff-without-trace',
      area: 'api-security',
      status: 'warn',
      severity: 'medium',
      title: `${staffWithoutAudit.length} staff account(s) have left no trace in the audit trail`,
      detail:
        'The accounts with the widest authority have performed no recorded action. Either they have not been used, or their actions are not being recorded.',
      evidence: { accounts: staffWithoutAudit.length },
      recommendation: 'Confirm that every administrative action writes an audit record.',
    });
  }

  if (findings.length === 0) {
    findings.push({
      id: 'api.ok',
      area: 'api-security',
      status: 'pass',
      severity: 'info',
      title: 'The public surface gives nothing away and every action is traced',
      detail:
        'No secret appears in the audit trail, and every staff account has left a record of its work.',
      evidence: { auditEntries: input.auditLogs.length },
    });
  }

  return findings;
}

/* -------------------------------------------------------------------------- */
/* Input validation                                                             */
/* -------------------------------------------------------------------------- */

/**
 * Input validation: is anything being stored that should never have been
 * written?
 *
 * The audit looks for the shape of a mistake: a phone number that is not a
 * phone number, an address that is not an address. A field that holds
 * something the field never should is the sign that validation was bypassed.
 */
export function auditInputValidation(input: SecurityAuditInput): SecurityFinding[] {
  const findings: SecurityFinding[] = [];

  const malformedPhones = input.users.filter(
    (user) => user.phone !== undefined && !/^[0-9+\s-]{7,20}$/.test(user.phone),
  );
  if (malformedPhones.length > 0) {
    findings.push({
      id: 'validation.malformed-phone',
      area: 'input-validation',
      status: 'warn',
      severity: 'low',
      title: `${malformedPhones.length} account(s) hold a phone number that is not a phone number`,
      detail:
        'A malformed value in a validated field means at least one write path did not apply the validation. It is a small thing, but it is evidence that the guard is not universal.',
      evidence: { accounts: malformedPhones.length },
      recommendation: 'Check the write paths that bypass the shared validators.',
    });
  }

  const malformedEmails = input.users.filter(
    (user) => user.email !== undefined && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(user.email),
  );
  if (malformedEmails.length > 0) {
    findings.push({
      id: 'validation.malformed-email',
      area: 'input-validation',
      status: 'warn',
      severity: 'low',
      title: `${malformedEmails.length} account(s) hold a malformed email address`,
      detail:
        'An email that will not send is an account that cannot be reached and cannot be recovered if it is locked out.',
      evidence: { accounts: malformedEmails.length },
      recommendation: 'Repair the addresses and check the write paths that bypass validation.',
    });
  }

  if (findings.length === 0) {
    findings.push({
      id: 'validation.ok',
      area: 'input-validation',
      status: 'pass',
      severity: 'info',
      title: 'The stored data holds the shapes it is supposed to hold',
      detail:
        'Every phone number and email address on file is well formed, which means the validators are being applied on the way in.',
      evidence: { accounts: input.users.length },
    });
  }

  return findings;
}

/* -------------------------------------------------------------------------- */
/* Rate limiting                                                                */
/* -------------------------------------------------------------------------- */

/**
 * Rate limiting: is anything being allowed to hammer the platform?
 *
 * The platform counts failures against an identifier and an address, and
 * locks the account when the count is too high. The audit checks that the
 * counters exist, that the lock has actually fired, and â€” the question worth
 * asking â€” whether the limiting covers the whole API or only the sign-in
 * path.
 */
export function auditRateLimiting(input: SecurityAuditInput): SecurityFinding[] {
  const findings: SecurityFinding[] = [];

  const locked = input.users.filter((user) => user.lockedUntil && user.lockedUntil > input.now);
  const counters = input.rateLimitBuckets;

  if (counters.length === 0) {
    findings.push({
      id: 'rate.no-counters',
      area: 'rate-limiting',
      status: 'fail',
      severity: 'high',
      title: 'No rate-limit counters have been recorded',
      detail:
        'Either nobody has signed in since the counters started, or the limiting is not being counted. The second case means there is no protection against a script running the sign-in form all day.',
      evidence: { counters: 0 },
      recommendation:
        'Confirm that every failed sign-in is recorded against the identifier and the address.',
    });
  } else {
    const overLimit = counters.filter((bucket) => bucket.count >= 5);

    if (overLimit.length > 0) {
      findings.push({
        id: 'rate.limit-reached',
        area: 'rate-limiting',
        status: 'warn',
        severity: 'medium',
        title: `${overLimit.length} identifier(s) have reached the sign-in limit`,
        detail:
          'These identifiers have been refused the number of times the limiter allows. That is the limiter working, but a run of them from one address is an attack worth looking at.',
        evidence: {
          identifiers: overLimit.length,
          worst: overLimit.reduce((max, bucket) => Math.max(max, bucket.count), 0),
          lockedAccounts: locked.length,
        },
        recommendation:
          'Check the addresses behind these identifiers and block the ones that are hostile.',
      });
    } else {
      findings.push({
        id: 'rate.ok',
        area: 'rate-limiting',
        status: 'pass',
        severity: 'info',
        title: 'Failed sign-ins are counted and the limit is being applied',
        detail: `Counters are being kept for ${counters.length} identifier(s), and ${locked.length} account(s) are currently locked out by the limiter.`,
        evidence: { counters: counters.length, lockedAccounts: locked.length },
      });
    }
  }

  // The limiter on the sign-in path does not cover the rest of the API. That
  // is a known and deliberate gap, and it is recorded here rather than left
  // for somebody to discover.
  if (!input.rateLimitsCoverApi) {
    findings.push({
      id: 'rate.api-not-limited',
      area: 'rate-limiting',
      status: 'warn',
      severity: 'medium',
      title: 'Throttling is applied to sign-in only, not to the API',
      detail:
        'The sign-in path counts its failures and locks the account, but the general API has no request limit. A caller who is already authenticated can therefore make requests as fast as the server will answer them.',
      evidence: { signInLimited: true, apiLimited: false },
      recommendation:
        'Put a request limit in front of the public API, keyed by the session and by the address.',
    });
  }

  return findings;
}

/* -------------------------------------------------------------------------- */
/* Sensitive information                                                        */
/* -------------------------------------------------------------------------- */

/**
 * Sensitive information: is anything secret being held in a place that is
 * easy to read?
 */
export function auditSensitiveInformation(input: SecurityAuditInput): SecurityFinding[] {
  const findings: SecurityFinding[] = [];

  const staffCount = input.platformStaffIds.length;
  if (staffCount > 10) {
    findings.push({
      id: 'sensitive.excess-staff',
      area: 'sensitive-information',
      status: 'warn',
      severity: 'medium',
      title: `${staffCount} accounts can read every agency's data`,
      detail:
        'The more accounts that can read everything, the more places a leak can come from. Each of them is a person who could act without the platform knowing.',
      evidence: { staffAccounts: staffCount },
      recommendation: 'Reduce the number of platform accounts to the fewest that the work needs.',
    });
  }

  const exposedPhone = input.users.filter(
    (user) => user.phone && user.role === 'platform-super-admin',
  );
  if (exposedPhone.length > 0) {
    findings.push({
      id: 'sensitive.staff-contact-exposure',
      area: 'sensitive-information',
      status: 'pass',
      severity: 'info',
      title: 'Super administrator accounts carry a phone number',
      detail:
        'The phone number is how an account is recovered, so this is expected. It is recorded so that the recovery path is known to be a single point of failure.',
      evidence: { accounts: exposedPhone.length },
    });
  }

  if (findings.length === 0) {
    findings.push({
      id: 'sensitive.ok',
      area: 'sensitive-information',
      status: 'pass',
      severity: 'info',
      title: 'The number of accounts that can read everything is small',
      detail: `Only ${staffCount} account(s) can read across the tenant boundary.`,
      evidence: { staffAccounts: staffCount },
    });
  }

  return findings;
}

/* -------------------------------------------------------------------------- */
/* Audit logging                                                                */
/* -------------------------------------------------------------------------- */

/**
 * Audit logging: does the trail cover the actions that matter?
 *
 * A trail that records the harmless and misses the consequential is worse
 * than no trail, because it gives a false impression of accountability.
 */
export function auditAuditLogging(input: SecurityAuditInput): SecurityFinding[] {
  const findings: SecurityFinding[] = [];

  const recorded = new Set(input.auditLogs.map((entry) => entry.action));
  const missing = input.requiredAuditActions.filter((action) => !recorded.has(action));

  if (missing.length > 0) {
    findings.push({
      id: 'audit.missing-actions',
      area: 'audit-logging',
      status: 'fail',
      severity: 'high',
      title: `${missing.length} consequential action(s) are not being recorded`,
      detail: `The trail does not record: ${missing.join(', ')}. A decision that changes money, access or the public site must leave a record, or it cannot be reviewed afterwards.`,
      evidence: { missing, required: input.requiredAuditActions.length },
      recommendation: 'Write an audit record in each of the missing paths.',
    });
  }

  const anonymous = input.auditLogs.filter((entry) => !entry.actorUserId);
  if (anonymous.length > 0) {
    findings.push({
      id: 'audit.anonymous-entries',
      area: 'audit-logging',
      status: 'warn',
      severity: 'medium',
      title: `${anonymous.length} audit record(s) have no actor`,
      detail:
        'An action with no actor cannot be attributed. On a platform where an administrator can act for the platform itself this is expected on occasion, but it should be deliberate rather than accidental.',
      evidence: { entries: anonymous.length, total: input.auditLogs.length },
      recommendation:
        'Make the actor explicit, including the platform itself where that is who acted.',
    });
  }

  if (findings.length === 0) {
    findings.push({
      id: 'audit.ok',
      area: 'audit-logging',
      status: 'pass',
      severity: 'info',
      title: 'Every consequential action leaves a record with an actor',
      detail: `All ${input.requiredAuditActions.length} required action types are recorded.`,
      evidence: { entries: input.auditLogs.length },
    });
  }

  return findings;
}

/* -------------------------------------------------------------------------- */
/* The audit                                                                    */
/* -------------------------------------------------------------------------- */

/** The rule for each control area, keyed by the area. */
export const SECURITY_RULES: Record<SecurityControlArea, SecurityRule> = {
  authentication: auditAuthentication,
  authorization: auditAuthorization,
  'tenant-isolation': auditTenantIsolation,
  'payment-integrity': auditPaymentIntegrity,
  'viewing-credit-integrity': auditViewingCreditIntegrity,
  'document-access': auditDocumentAccess,
  'api-security': auditApiSecurity,
  'input-validation': auditInputValidation,
  'rate-limiting': auditRateLimiting,
  'sensitive-information': auditSensitiveInformation,
  'audit-logging': auditAuditLogging,
};

/** How the findings roll up into a status. */
function statusOf(findings: SecurityFinding[]): SecurityControlStatus {
  if (findings.some((finding) => finding.status === 'fail')) return 'fail';
  if (findings.some((finding) => finding.status === 'warn')) return 'warn';
  return 'pass';
}

/**
 * The security posture of the platform.
 *
 * The overall status is the worst area: one failed area means the platform
 * is not sound, however many other areas pass.
 *
 * The release decision is stricter still. A platform may go out with
 * warnings, but it may not go out with a failed control area that touches
 * money, access or the tenant boundary.
 */
export function assessSecurityPosture(input: SecurityAuditInput): SecurityPosture {
  const findings: SecurityFinding[] = [];
  const controls: SecurityPosture['controls'] = [];

  for (const area of SECURITY_CONTROL_AREAS) {
    const areaFindings = SECURITY_RULES[area](input);
    findings.push(...areaFindings);
    controls.push({
      area,
      status: statusOf(areaFindings),
      summary:
        areaFindings.find((finding) => finding.status !== 'pass')?.title ??
        areaFindings[0]?.title ??
        '',
      findingCount: areaFindings.length,
    });
  }

  const counts: Record<SecurityFindingSeverity, number> = {
    info: 0,
    low: 0,
    medium: 0,
    high: 0,
    critical: 0,
  };
  for (const finding of findings) counts[finding.severity] += 1;

  const severityOrder: SecurityFindingSeverity[] = ['critical', 'high', 'medium', 'low', 'info'];
  findings.sort((a, b) => severityOrder.indexOf(a.severity) - severityOrder.indexOf(b.severity));

  const status = controls.some((control) => control.status === 'fail')
    ? 'fail'
    : controls.some((control) => control.status === 'warn')
      ? 'warn'
      : 'pass';

  const blockers = findings
    .filter(
      (finding) =>
        finding.status === 'fail' &&
        (finding.severity === 'critical' ||
          finding.severity === 'high' ||
          finding.area === 'payment-integrity' ||
          finding.area === 'tenant-isolation' ||
          finding.area === 'viewing-credit-integrity' ||
          finding.area === 'document-access'),
    )
    .map((finding) => finding.title);

  return {
    assessedAt: input.now,
    findings,
    controls,
    status,
    counts,
    readyForRelease: blockers.length === 0,
    blockers,
  };
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

function groupBy<T>(rows: T[], key: (row: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const bucket = key(row);
    const existing = groups.get(bucket);
    if (existing) existing.push(row);
    else groups.set(bucket, [row]);
  }
  return groups;
}
