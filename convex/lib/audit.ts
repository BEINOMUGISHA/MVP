/**
 * The audit trail.
 *
 * Every privileged action writes one row here, and so does every attempt
 * that was refused. A refused attempt is the more interesting of the two: a
 * pattern of them is what tells an operator that something is wrong.
 *
 * The rows are append-only. Nothing in the codebase updates or deletes an
 * audit row, and the query functions expose no way to do so.
 */
import type { Id, MutationCtx } from './types.js';

/** How serious an audited event is. */
export type AuditSeverity = 'info' | 'notice' | 'warning' | 'critical';

/** How an audited action ended. */
export type AuditOutcome = 'success' | 'failure' | 'denied';

/** An event to record. */
export interface AuditEvent {
  /** The account that caused the event. */
  actorUserId: Id<'users'>;
  /** The agency the event happened inside, when there is one. */
  agencyId?: Id<'agencies'>;
  /** What was done, e.g. "property.update". */
  action: string;
  /** What kind of thing was acted on, e.g. "property". */
  entityType: string;
  /** Which one. */
  entityId: string;
  /** Any detail worth keeping, free of secrets. */
  metadata?: Record<string, unknown>;
  severity?: AuditSeverity;
  outcome?: AuditOutcome;
  /** The account the action was aimed at, when it was not the actor. */
  targetUserId?: Id<'users'>;
  ipAddress?: string;
  userAgent?: string;
}

/**
 * Record an event in the audit trail.
 *
 * The metadata is the caller's responsibility: it must never contain a
 * password, a token, a one-time code or a bank account number. The helper
 * below removes the common accidents, but it cannot know every field.
 */
export async function writeAudit(ctx: MutationCtx, event: AuditEvent): Promise<void> {
  await ctx.db.insert('auditLogs', {
    agencyId: event.agencyId,
    actorUserId: event.actorUserId,
    action: event.action,
    entityType: event.entityType,
    entityId: event.entityId,
    metadata: event.metadata ? scrubMetadata(event.metadata) : undefined,
    severity: event.severity ?? 'info',
    outcome: event.outcome ?? 'success',
    targetUserId: event.targetUserId,
    ipAddress: event.ipAddress,
    userAgent: event.userAgent,
    createdAt: Date.now(),
  });
}

/**
 * Record an attempt that was refused.
 *
 * The refusal is written before the error is thrown, so the trail records the
 * attempt even though the operation itself did not happen.
 */
export async function writeDeniedAudit(
  ctx: MutationCtx,
  event: Omit<AuditEvent, 'outcome'>,
): Promise<void> {
  await writeAudit(ctx, { ...event, outcome: 'denied', severity: event.severity ?? 'warning' });
}

/**
 * Fields that must never reach the audit trail.
 *
 * A mistake in a log is a permanent leak — the rows are append-only, so a
 * secret written here stays there. These keys are dropped rather than
 * masked, because a half-redacted secret is still a secret.
 */
const FORBIDDEN_METADATA_KEYS = new Set([
  'password',
  'newPassword',
  'currentPassword',
  'passwordHash',
  'token',
  'sessionToken',
  'code',
  'otp',
  'otpCode',
  'codeHash',
  'tokenHash',
  'bankAccountNumber',
  'nationalIdNumber',
  'secret',
]);

/**
 * Remove anything that looks like a credential from the audit metadata.
 */
function scrubMetadata(metadata: Record<string, unknown>): Record<string, unknown> {
  const scrubbed: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(metadata)) {
    if (FORBIDDEN_METADATA_KEYS.has(key)) continue;

    if (value && typeof value === 'object' && !Array.isArray(value)) {
      scrubbed[key] = scrubMetadata(value as Record<string, unknown>);
      continue;
    }

    scrubbed[key] = value;
  }

  return scrubbed;
}
