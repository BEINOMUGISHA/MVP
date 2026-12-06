/**
 * Oversight: the audit trail, the fraud queue, the security posture and the
 * platform's own settings.
 *
 * These are the screens that answer "what has happened, and is it all right?".
 */
import { v } from 'convex/values';
import { ConvexError } from 'convex/values';

import { assessSecurityPosture, scanForFraud } from '@webinfo-net/business-logic';
import type { PlatformConfigKey, SecurityControlArea, SecurityPosture } from '@webinfo-net/shared';

import { now } from '../lib/auth.js';
import { mutation, query, type Ctx } from '../lib/types.js';
import {
  indexAgencies,
  indexUsers,
  matchesSearch,
  paginate,
  recordDecision,
  requirePlatformDecider,
  requirePlatformReader,
  type ListArgs,
} from './lib.js';

/* -------------------------------------------------------------------------- */
/* Audit logs                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * The audit trail.
 *
 * The rows are append-only: nothing in the codebase edits or deletes one, and
 * no function here can either. What a reader gets here is the same trail the
 * platform writes for everybody else.
 */
export const listAuditLogs = query({
  args: {
    token: v.optional(v.string()),
    /** Narrows the trail to one action. */
    action: v.optional(v.string()),
    /** Narrows the trail to one kind of record. */
    entityType: v.optional(v.string()),
    /** Narrows the trail to one actor. */
    actorUserId: v.optional(v.string()),
    /** Narrows the trail to one outcome. */
    outcome: v.optional(v.string()),
    search: v.optional(v.string()),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requirePlatformReader(ctx, args.token);

    const [logs, users, agencies] = await Promise.all([
      ctx.db.query('auditLogs').collect(),
      indexUsers(ctx),
      indexAgencies(ctx),
    ]);

    const rows = logs.map((log) => ({
      id: log._id as string,
      action: log.action,
      entityType: log.entityType,
      entityId: log.entityId,
      actorUserId: log.actorUserId as string,
      actorName: users.get(log.actorUserId as string) ?? 'Unknown actor',
      agencyId: log.agencyId as string | undefined,
      agencyName: log.agencyId ? agencies.get(log.agencyId as string)?.name : undefined,
      targetUserId: log.targetUserId as string | undefined,
      targetUserName: log.targetUserId ? users.get(log.targetUserId as string) : undefined,
      severity: log.severity ?? 'info',
      outcome: log.outcome ?? 'success',
      ipAddress: log.ipAddress,
      metadata: log.metadata,
      createdAt: log.createdAt,
    }));

    const filtered = rows.filter((row) => {
      if (args.action && args.action !== 'all' && row.action !== args.action) return false;
      if (args.entityType && args.entityType !== 'all' && row.entityType !== args.entityType)
        return false;
      if (args.actorUserId && row.actorUserId !== args.actorUserId) return false;
      if (args.outcome && args.outcome !== 'all' && row.outcome !== args.outcome) return false;
      return matchesSearch(args.search, [
        row.action,
        row.entityType,
        row.entityId,
        row.actorName,
        row.agencyName,
      ]);
    });

    return paginate(
      filtered.sort((a, b) => b.createdAt - a.createdAt),
      args as ListArgs,
    );
  },
});

/**
 * The distinct actions in the trail.
 *
 * Used to fill the filter, so that a reader does not have to know the exact
 * spelling of an action before they can search for it.
 */
export const listAuditActions = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requirePlatformReader(ctx, args.token);

    const logs = await ctx.db.query('auditLogs').collect();
    const counts = new Map<string, number>();

    for (const log of logs) {
      counts.set(log.action, (counts.get(log.action) ?? 0) + 1);
    }

    return [...counts.entries()]
      .map(([action, count]) => ({ action, count }))
      .sort((a, b) => b.count - a.count);
  },
});

/* -------------------------------------------------------------------------- */
/* Fraud monitoring                                                             */
/* -------------------------------------------------------------------------- */

/**
 * The fraud signals that have been raised.
 *
 * The queue is the signals that the rules have produced, whether they came
 * from a live scan or from a member of staff raising one by hand.
 */
export const listFraudSignals = query({
  args: {
    token: v.optional(v.string()),
    status: v.optional(v.string()),
    severity: v.optional(v.string()),
    kind: v.optional(v.string()),
    search: v.optional(v.string()),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requirePlatformReader(ctx, args.token);

    const [signals, agencies, users] = await Promise.all([
      ctx.db.query('fraudSignals').collect(),
      indexAgencies(ctx),
      indexUsers(ctx),
    ]);

    const rows = signals.map((signal) => ({
      id: signal._id as string,
      kind: signal.kind,
      severity: signal.severity,
      status: signal.status,
      summary: signal.summary,
      evidence: signal.evidence,
      agencyId: signal.agencyId as string | undefined,
      agencyName: signal.agencyId ? agencies.get(signal.agencyId as string)?.name : undefined,
      subjectUserId: signal.subjectUserId as string | undefined,
      subjectUserName: signal.subjectUserId ? users.get(signal.subjectUserId as string) : undefined,
      relatedType: signal.relatedType,
      relatedId: signal.relatedId,
      occurrences: signal.occurrences,
      assignedToUserId: signal.assignedToUserId as string | undefined,
      assignedToName: signal.assignedToUserId
        ? users.get(signal.assignedToUserId as string)
        : undefined,
      resolutionNote: signal.resolutionNote,
      firstSeenAt: signal.firstSeenAt,
      lastSeenAt: signal.lastSeenAt,
      createdAt: signal.createdAt,
    }));

    const filtered = rows.filter((row) => {
      if (args.status && args.status !== 'all' && row.status !== args.status) return false;
      if (args.severity && args.severity !== 'all' && row.severity !== args.severity) return false;
      if (args.kind && args.kind !== 'all' && row.kind !== args.kind) return false;
      return matchesSearch(args.search, [
        row.summary,
        row.evidence,
        row.agencyName,
        row.subjectUserName,
      ]);
    });

    const severityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
    return paginate(
      filtered.sort(
        (a, b) =>
          severityOrder[a.severity] - severityOrder[b.severity] || b.lastSeenAt - a.lastSeenAt,
      ),
      args as ListArgs,
    );
  },
});

/**
 * Run the fraud rules over the platform.
 *
 * The scan reads the live data and produces the signals the rules find. It
 * does not raise them: raising a signal is a separate, deliberate act, so
 * that a scan that is run twice does not fill the queue with copies.
 */
export const scanFraud = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requirePlatformReader(ctx, args.token);

    const [
      loginAttempts,
      payments,
      refunds,
      users,
      viewingBookings,
      settlements,
      commissionPayments,
    ] = await Promise.all([
      ctx.db.query('loginAttempts').collect(),
      ctx.db.query('paymentTransactions').collect(),
      ctx.db.query('paymentRefunds').collect(),
      ctx.db.query('users').collect(),
      ctx.db.query('viewingBookings').collect(),
      ctx.db.query('commissionSettlements').collect(),
      ctx.db.query('commissionPayments').collect(),
    ]);

    const detected = scanForFraud({
      loginAttempts: loginAttempts.map((attempt) => ({
        email: attempt.identifier,
        ipAddress: attempt.ipAddress,
        succeeded: attempt.success,
        attemptedAt: attempt.createdAt,
      })),
      payments: payments.map((payment) => ({
        reference: payment.reference,
        idempotencyKey: payment.idempotencyKey,
        userId: payment.userId as string | undefined,
        agencyId: payment.agencyId as string | undefined,
        status: payment.status,
        amount: payment.amount,
        refundedAmount: payment.refundedAmount,
        purpose: payment.purpose,
        createdAt: payment.createdAt,
      })),
      refunds: refunds.map((refund) => ({
        userId: refund.requestedByUserId as string | undefined,
        agencyId: undefined,
        amount: refund.amount,
        status: refund.status,
        createdAt: refund.createdAt,
      })),
      users: users.map((user) => ({
        id: user._id as string,
        email: user.email,
        phone: user.phone,
        createdAt: user.createdAt,
      })),
      viewingBookings: viewingBookings.map((booking) => ({
        userId: booking.userId as string | undefined,
        agencyId: booking.agencyId as string,
        status: booking.status,
        creditState: booking.creditState,
        createdAt: booking.createdAt,
      })),
      commissionSettlements: settlements.map((settlement) => ({
        agencyId: settlement.agencyId as string,
        beneficiaryType: settlement.beneficiaryType,
        status: settlement.status,
        totalAmount: settlement.totalAmount,
        createdAt: settlement.createdAt,
        paidAt: settlement.paidAt,
        reference: settlement.reference,
      })),
      commissionPayments: commissionPayments.map((payment) => ({
        settlementId: payment.settlementId as string,
        amount: payment.amount,
        createdAt: payment.createdAt,
      })),
      now: now(),
    });

    return { detected, generatedAt: now() };
  },
});

/**
 * Raise a fraud signal by hand.
 *
 * Some things are wrong in a way no rule can see. A member of staff who
 * notices something can put it in the queue with the evidence they have.
 */
export const raiseFraudSignal = mutation({
  args: {
    token: v.optional(v.string()),
    kind: v.union(
      v.literal('failed-login-burst'),
      v.literal('refund-concentration'),
      v.literal('duplicate-payment'),
      v.literal('unreconciled-settlement'),
      v.literal('viewing-credit-abuse'),
      v.literal('account-multiplicity'),
      v.literal('suspicious-document-access'),
    ),
    severity: v.union(
      v.literal('low'),
      v.literal('medium'),
      v.literal('high'),
      v.literal('critical'),
    ),
    summary: v.string(),
    evidence: v.string(),
    agencyId: v.optional(v.id('agencies')),
    subjectUserId: v.optional(v.id('users')),
    relatedType: v.optional(v.string()),
    relatedId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const actor = await requirePlatformDecider(ctx, args.token);

    const timestamp = now();

    const signalId = await ctx.db.insert('fraudSignals', {
      kind: args.kind,
      severity: args.severity,
      status: 'open',
      summary: args.summary,
      evidence: args.evidence,
      agencyId: args.agencyId,
      subjectUserId: args.subjectUserId,
      relatedType: args.relatedType,
      relatedId: args.relatedId,
      occurrences: 1,
      assignedToUserId: actor._id,
      firstSeenAt: timestamp,
      lastSeenAt: timestamp,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await recordDecision(ctx, actor, {
      action: 'fraud.signal.raise',
      entityType: 'fraudSignal',
      entityId: signalId as string,
      agencyId: args.agencyId,
      targetUserId: args.subjectUserId,
      metadata: { kind: args.kind, severity: args.severity, summary: args.summary },
      severity: 'warning',
    });

    return { signalId: signalId as string };
  },
});

/**
 * Move a fraud signal through its triage.
 *
 * The signal carries the note about what was done with it, so that a
 * question like "did anybody look at this?" has an answer.
 */
export const updateFraudSignal = mutation({
  args: {
    token: v.optional(v.string()),
    signalId: v.id('fraudSignals'),
    status: v.union(
      v.literal('open'),
      v.literal('investigating'),
      v.literal('confirmed'),
      v.literal('dismissed'),
      v.literal('resolved'),
    ),
    /** What was done about it. */
    resolutionNote: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const actor = await requirePlatformDecider(ctx, args.token);

    const signal = await ctx.db.get(args.signalId);
    if (!signal) {
      throw new ConvexError({ code: 'not-found', message: 'That signal no longer exists.' });
    }

    const timestamp = now();

    await ctx.db.patch(args.signalId, {
      status: args.status,
      resolutionNote: args.resolutionNote ?? signal.resolutionNote,
      assignedToUserId: signal.assignedToUserId ?? actor._id,
      lastSeenAt: timestamp,
      updatedAt: timestamp,
    });

    await recordDecision(ctx, actor, {
      action: `fraud.signal.${args.status}`,
      entityType: 'fraudSignal',
      entityId: args.signalId as string,
      agencyId: signal.agencyId,
      targetUserId: signal.subjectUserId,
      metadata: { from: signal.status, to: args.status, note: args.resolutionNote },
      severity: 'warning',
    });

    return { signalId: args.signalId as string, status: args.status };
  },
});

/* -------------------------------------------------------------------------- */
/* The security posture                                                         */
/* -------------------------------------------------------------------------- */

/**
 * The actions that the audit trail is expected to record.
 *
 * The list is the standard the audit holds the platform to: a trail that
 * misses one of these is not a complete trail, however many other actions
 * it does record.
 */
const REQUIRED_AUDIT_ACTIONS = [
  'payment.reconcile',
  'payment.refund.completed',
  'payment.refund.declined',
  'user.suspend',
  'user.role.change',
  'agency.approval.approved',
  'agency.approval.rejected',
  'property.moderation.published',
  'property.moderation.rejected',
  'agent.verification.verified',
  'landlord.verify',
  'dispute.open',
  'config.update',
];

/**
 * The security posture of the platform.
 *
 * The audit runs over the live data and answers, for each area, whether the
 * platform is sound there. The findings carry their own evidence, and the
 * release decision is stricter than the overall status: a warning is
 * survivable, a failure in an area that touches money, access or the tenant
 * boundary is not.
 */
/**
 * Measure the platform's security posture.
 *
 * The measurement is done once and read by both the whole-posture screen
 * and the single-area screen, so that the two can never disagree. It is a
 * plain function rather than a query, because a query cannot be called from
 * another query without reaching into its internals.
 */
async function measurePosture(ctx: Ctx, token?: string): Promise<SecurityPosture> {
  await requirePlatformReader(ctx, token);

  const [
    users,
    sessions,
    loginAttempts,
    memberships,
    payments,
    creditLedger,
    auditLogs,
    properties,
    documents,
  ] = await Promise.all([
    ctx.db.query('users').collect(),
    ctx.db.query('sessions').collect(),
    ctx.db.query('loginAttempts').collect(),
    ctx.db.query('agencyMemberships').collect(),
    ctx.db.query('paymentTransactions').collect(),
    ctx.db.query('viewingCreditLedger').collect(),
    ctx.db.query('auditLogs').collect(),
    ctx.db.query('properties').collect(),
    ctx.db.query('propertyDocuments').collect(),
  ]);

  const platformStaffIds = users
    .filter((user) => user.role.startsWith('platform-'))
    .map((user) => user._id as string);

  // Document access is read from the audit trail rather than from a table
  // of its own: the trail is append-only and names the actor, which is
  // exactly what the document-access control needs to check.
  const documentAccess = auditLogs
    .filter(
      (log) => log.entityType === 'propertyDocument' || log.entityType === 'agreementDocument',
    )
    .map((log) => ({
      actorUserId: log.actorUserId as string | undefined,
      documentType: log.entityType,
      createdAt: log.createdAt,
    }));

  // The counters the sign-in limiter keeps: one per identifier it has
  // seen, holding the number of failures against it.
  const counters = new Map<string, { count: number; firstSeenAt: number }>();
  for (const attempt of loginAttempts) {
    const key = attempt.identifier;
    const existing = counters.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      counters.set(key, { count: 1, firstSeenAt: attempt.createdAt });
    }
  }

  const posture: SecurityPosture = assessSecurityPosture({
    users: users.map((user) => ({
      id: user._id as string,
      email: user.email,
      phone: user.phone,
      passwordHash: user.passwordHash,
      role: user.role,
      isSuspended: user.isSuspended,
      isVerified: user.isVerified,
      kycStatus: user.kycStatus,
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt,
      lockedUntil: user.lockedUntil,
    })),
    sessions: sessions.map((session) => ({
      userId: session.userId as string,
      createdAt: session.createdAt,
      expiresAt: session.expiresAt,
      revokedAt: session.revokedAt,
      ipAddress: session.ipAddress,
      userAgent: session.userAgent,
    })),
    loginAttempts: loginAttempts.map((attempt) => ({
      email: attempt.identifier,
      ipAddress: attempt.ipAddress,
      succeeded: attempt.success,
      attemptedAt: attempt.createdAt,
    })),
    memberships: memberships.map((membership) => ({
      userId: membership.userId as string,
      agencyId: membership.agencyId as string,
      agencyRole: membership.agencyRole,
      isActive: membership.isActive,
      scope: membership.scope,
    })),
    payments: payments.map((payment) => ({
      reference: payment.reference,
      idempotencyKey: payment.idempotencyKey,
      status: payment.status,
      mode: payment.mode,
      amount: payment.amount,
      refundedAmount: payment.refundedAmount,
      purpose: payment.purpose,
      reconciled: payment.reconciled,
      createdAt: payment.createdAt,
    })),
    creditLedger: creditLedger.map((entry) => ({
      entitlementId: entry.entitlementId as string,
      userId: entry.userId as string | undefined,
      bookingId: entry.bookingId as string | undefined,
      availableDelta: entry.availableDelta,
      reservedDelta: entry.reservedDelta,
      consumedDelta: entry.consumedDelta,
      availableAfter: entry.availableAfter,
      reservedAfter: entry.reservedAfter,
      consumedAfter: entry.consumedAfter,
      reason: entry.reason,
      createdAt: entry.createdAt,
    })),
    documentAccess: documentAccess,
    auditLogs: auditLogs.map((log) => ({
      action: log.action,
      actorUserId: log.actorUserId as string | undefined,
      entityType: log.entityType,
      createdAt: log.createdAt,
    })),
    rateLimitBuckets: [...counters.entries()].map(([key, bucket]) => ({
      key,
      count: bucket.count,
      windowStartedAt: bucket.firstSeenAt,
    })),
    properties: properties.map((property) => ({
      agencyId: property.agencyId as string,
      status: property.status,
      createdAt: property.createdAt,
    })),
    documents: documents.map((document) => ({
      agencyId: document.agencyId as string,
      documentType: document.kind,
      createdAt: document.createdAt,
    })),
    platformStaffIds,
    // The sign-in path is throttled; the general API is not. The audit is
    // told so rather than left to find out.
    rateLimitsCoverApi: false,
    requiredAuditActions: REQUIRED_AUDIT_ACTIONS,
    now: now(),
  });

  return posture;
}

/**
 * The security posture of the platform.
 *
 * The audit runs over the live data and answers, for each area, whether the
 * platform is sound there. The findings carry their own evidence, and the
 * release decision is stricter than the overall status: a warning is
 * survivable, a failure in an area that touches money, access or the tenant
 * boundary is not.
 */
export const securityPosture = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    return measurePosture(ctx, args.token);
  },
});

/**
 * The posture of one control area.
 *
 * The report reads one area at a time when a reader is chasing a particular
 * question, rather than making them scroll the whole thing.
 */
export const securityControl = query({
  args: {
    token: v.optional(v.string()),
    area: v.union(
      v.literal('authentication'),
      v.literal('authorization'),
      v.literal('tenant-isolation'),
      v.literal('payment-integrity'),
      v.literal('viewing-credit-integrity'),
      v.literal('document-access'),
      v.literal('api-security'),
      v.literal('input-validation'),
      v.literal('rate-limiting'),
      v.literal('sensitive-information'),
      v.literal('audit-logging'),
    ),
  },
  handler: async (ctx, args) => {
    const posture = await measurePosture(ctx, args.token);
    const control = posture.controls.find(
      (entry) => entry.area === (args.area as SecurityControlArea),
    );

    return {
      control,
      findings: posture.findings.filter((finding) => finding.area === args.area),
    };
  },
});

/* -------------------------------------------------------------------------- */
/* System configuration                                                         */
/* -------------------------------------------------------------------------- */

/**
 * The settings, with the value each one holds.
 *
 * A setting that has never been written takes its default, so the list
 * shows what the platform is actually doing rather than only what has
 * happened to be changed.
 */
const CONFIG_DEFAULTS: Record<
  PlatformConfigKey,
  {
    value: boolean | number | string;
    description: string;
    valueType: 'boolean' | 'number' | 'string';
  }
> = {
  'auto-approve-agencies': {
    value: false,
    description: 'Whether a new agency may start trading without a person reviewing its documents.',
    valueType: 'boolean',
  },
  'auto-publish-listings': {
    value: false,
    description: 'Whether a new listing goes live without a moderator looking at it.',
    valueType: 'boolean',
  },
  'viewing-passes-enabled': {
    value: true,
    description: 'Whether viewing passes may be bought at all.',
    valueType: 'boolean',
  },
  'payments-enabled': {
    value: true,
    description: 'Whether the platform takes money. Turning this off stops every payment.',
    valueType: 'boolean',
  },
  'platform-rental-commission-rate': {
    value: 5,
    description: 'The share the platform keeps on a completed rental, as a percentage.',
    valueType: 'number',
  },
  'platform-sales-commission-rate': {
    value: 5,
    description: 'The share the platform keeps on a completed sale, as a percentage.',
    valueType: 'number',
  },
  'max-active-viewing-credits': {
    value: 10,
    description: 'The most viewing credits one person may hold at a time.',
    valueType: 'number',
  },
  'refund-request-window-days': {
    value: 30,
    description: 'How long after a payment a refund may still be asked for.',
    valueType: 'number',
  },
  'dispute-response-window-days': {
    value: 14,
    description: 'How long a respondent has to answer a dispute before it can be decided.',
    valueType: 'number',
  },
  'subscriptions-enabled': {
    value: true,
    description: 'Whether agencies may take out and renew subscriptions.',
    valueType: 'boolean',
  },
};

/**
 * Every setting, with the value it holds.
 */
export const listConfig = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requirePlatformReader(ctx, args.token);

    const stored = await ctx.db.query('platformConfig').collect();
    const byKey = new Map(stored.map((entry) => [entry.key, entry]));

    return (Object.keys(CONFIG_DEFAULTS) as PlatformConfigKey[]).map((key) => {
      const entry = byKey.get(key);
      const fallback = CONFIG_DEFAULTS[key];

      return {
        key,
        value: entry ? entry.value : fallback.value,
        description: entry?.description ?? fallback.description,
        valueType: entry?.valueType ?? fallback.valueType,
        isDefault: !entry,
        updatedAt: entry?.updatedAt,
        updatedByUserId: entry?.updatedByUserId as string | undefined,
      };
    });
  },
});

/**
 * One setting, as it stands.
 *
 * The rest of the platform reads its settings through this, so that a change
 * made here takes effect everywhere and nowhere else.
 */
export const getConfig = query({
  args: {
    token: v.optional(v.string()),
    key: v.union(
      v.literal('auto-approve-agencies'),
      v.literal('auto-publish-listings'),
      v.literal('viewing-passes-enabled'),
      v.literal('payments-enabled'),
      v.literal('platform-rental-commission-rate'),
      v.literal('platform-sales-commission-rate'),
      v.literal('max-active-viewing-credits'),
      v.literal('refund-request-window-days'),
      v.literal('dispute-response-window-days'),
      v.literal('subscriptions-enabled'),
    ),
  },
  handler: async (ctx, args) => {
    const entry = await ctx.db
      .query('platformConfig')
      .withIndex('by_key', (q) => q.eq('key', args.key))
      .first();

    if (entry) return entry.value;

    return CONFIG_DEFAULTS[args.key].value;
  },
});

/**
 * Change a setting.
 *
 * The value is checked against the kind the setting holds, so that a
 * percentage cannot be written as a string and a switch cannot be written as
 * a number. Every change is written to the audit trail with the old value
 * and the new one.
 */
export const setConfig = mutation({
  args: {
    token: v.optional(v.string()),
    key: v.union(
      v.literal('auto-approve-agencies'),
      v.literal('auto-publish-listings'),
      v.literal('viewing-passes-enabled'),
      v.literal('payments-enabled'),
      v.literal('platform-rental-commission-rate'),
      v.literal('platform-sales-commission-rate'),
      v.literal('max-active-viewing-credits'),
      v.literal('refund-request-window-days'),
      v.literal('dispute-response-window-days'),
      v.literal('subscriptions-enabled'),
    ),
    value: v.union(v.boolean(), v.number(), v.string()),
    /** Why the setting is changing. */
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const actor = await requirePlatformDecider(ctx, args.token);

    const definition = CONFIG_DEFAULTS[args.key];
    const previous = await ctx.db
      .query('platformConfig')
      .withIndex('by_key', (q) => q.eq('key', args.key))
      .first();

    const previousValue = previous ? previous.value : definition.value;

    if (typeof args.value !== definition.valueType) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: `That setting holds a ${definition.valueType}.`,
      });
    }

    if (definition.valueType === 'number' && typeof args.value === 'number') {
      if (args.value < 0) {
        throw new ConvexError({
          code: 'invalid-argument',
          message: 'That setting cannot be negative.',
        });
      }
      if (args.key.endsWith('commission-rate') && args.value > 100) {
        throw new ConvexError({
          code: 'invalid-argument',
          message: 'A commission rate cannot be more than a hundred per cent.',
        });
      }
    }

    const timestamp = now();

    if (previous) {
      await ctx.db.patch(previous._id, {
        value: args.value,
        description: definition.description,
        valueType: definition.valueType,
        updatedByUserId: actor._id,
        updatedAt: timestamp,
      });
    } else {
      await ctx.db.insert('platformConfig', {
        key: args.key,
        value: args.value,
        description: definition.description,
        valueType: definition.valueType,
        updatedByUserId: actor._id,
        updatedAt: timestamp,
      });
    }

    await recordDecision(ctx, actor, {
      action: 'config.update',
      entityType: 'platformConfig',
      entityId: args.key,
      metadata: {
        key: args.key,
        from: previousValue,
        to: args.value,
        reason: args.reason,
      },
      severity: 'warning',
    });

    return { key: args.key, value: args.value, previousValue };
  },
});
