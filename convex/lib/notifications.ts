/**
 * Notifications.
 *
 * Every notification on the platform is written through this module, so that
 * the shape of a notification — who it is for, where it links to, whether it
 * has been read — is decided in one place rather than in every caller.
 *
 * The platform does not send email or push from here. A notification is a row
 * the application reads; what happens next is the delivery layer's business.
 * That split is deliberate: the row is the record of what the customer was
 * told, and it is written inside the same transaction as the change that
 * caused it, so the platform never owes a reminder it does not have a row for.
 */
import type { Id, MutationCtx } from './types.js';

/** A notification to write. */
export interface NotificationInput {
  /** The account the notification is for. */
  userId: Id<'users'>;
  /** The agency the notification happened inside. */
  agencyId?: Id<'agencies'>;
  /** What kind of thing happened. */
  type?: 'inquiry' | 'listing' | 'payment' | 'lease' | 'maintenance' | 'viewing' | 'system';
  /** The headline. */
  title: string;
  /** The detail. */
  body: string;
  /** Where the notification links to. */
  href?: string;
}

/**
 * Write one notification.
 *
 * The row is written inside the caller's transaction, so it lands with the
 * change that caused it or not at all.
 */
export async function notify(ctx: MutationCtx, input: NotificationInput): Promise<void> {
  await ctx.db.insert('notifications', {
    userId: input.userId,
    agencyId: input.agencyId,
    type: input.type ?? 'system',
    title: input.title,
    body: input.body,
    href: input.href,
    isRead: false,
    createdAt: Date.now(),
  });
}
