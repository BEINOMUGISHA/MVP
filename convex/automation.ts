/**
 * The automation workflows.
 *
 * A workflow is a trigger and a set of rules about what to do when it fires.
 * Seven triggers are supported, and each of them reads the agency's own
 * records:
 *
 *  - a new enquiry arrives;
 *  - a viewing is coming up and the customer has not been reminded;
 *  - a payment has been taken but not matched to a record;
 *  - rent falls due;
 *  - a lease is running out;
 *  - a viewing has happened and nobody has followed it up;
 *  - a subscription is about to renew.
 *
 * Nothing here sends a message or moves money on its own. The workflows that
 * would speak to a customer raise an approval instead, and a person releases
 * them. That is the difference between automation and automation that gets
 * you into trouble.
 */

import { ConvexError } from 'convex/values';
import { v } from 'convex/values';

import { now, requireUser } from './lib/session.js';
import {
  requireAgencyAccess,
  requireAgencyWriteAccess,
  requirePlatformPermission,
} from './lib/authorization.js';
import { mutation, query } from './lib/types.js';
import type { Id, MutationCtx } from './lib/types.js';
import { isScheduledRun, platformActorId } from './lib/sweeps.js';

/* -------------------------------------------------------------------------- */
/* The triggers                                                                */
/* -------------------------------------------------------------------------- */

/** Every trigger a workflow can be built on. */
export const WORKFLOW_KINDS = [
  'new-enquiry',
  'viewing-reminder',
  'payment-confirmation',
  'rent-reminder',
  'lease-expiry',
  'follow-up',
  'subscription-renewal',
] as const;

export type WorkflowKind = (typeof WORKFLOW_KINDS)[number];

/** A human-readable name for a trigger. */
export function workflowLabel(kind: WorkflowKind): string {
  switch (kind) {
    case 'new-enquiry':
      return 'New enquiries';
    case 'viewing-reminder':
      return 'Viewing reminders';
    case 'payment-confirmation':
      return 'Payment confirmations';
    case 'rent-reminder':
      return 'Rent reminders';
    case 'lease-expiry':
      return 'Lease expiry';
    case 'follow-up':
      return 'Follow-ups';
    case 'subscription-renewal':
      return 'Subscription renewals';
  }
}

/** What a workflow does when it fires. */
export interface WorkflowConfig {
  /** How many records to act on in one run. */
  limit?: number;
  /** How many days ahead to look, for the triggers that have a horizon. */
  withinDays?: number;
  /**
   * Whether a customer-facing action waits for a person.
   *
   * This is on by default, and turning it off only affects the actions the
   * platform can undo — never the ones it cannot.
   */
  requireApproval?: boolean;
  /** Whether to notify the agent as well as raising an approval. */
  notifyAgent?: boolean;
}

/** The configuration a workflow starts with. */
export const DEFAULT_WORKFLOW_CONFIG: Required<Omit<WorkflowConfig, 'withinDays'>> & {
  withinDays: number;
} = {
  limit: 20,
  withinDays: 7,
  requireApproval: true,
  notifyAgent: true,
};

/* -------------------------------------------------------------------------- */
/* Configuring                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * The agency's workflows.
 */
export const listWorkflows = query({
  args: {
    token: v.optional(v.string()),
    agencyId: v.id('agencies'),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyWriteAccess(ctx, user, args.agencyId, 'automation:manage');

    return ctx.db
      .query('automationWorkflows')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();
  },
});

/**
 * Create or change a workflow.
 */
export const upsertWorkflow = mutation({
  args: {
    token: v.optional(v.string()),
    agencyId: v.id('agencies'),
    workflowId: v.optional(v.id('automationWorkflows')),
    kind: v.string(),
    isEnabled: v.optional(v.boolean()),
    config: v.optional(v.any()),
    delayMinutes: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyWriteAccess(ctx, user, args.agencyId, 'automation:manage');

    const kind = WORKFLOW_KINDS.find((candidate) => candidate === args.kind);
    if (!kind) {
      throw new ConvexError({
        code: 'validation-failed',
        message: 'That is not a trigger the platform knows how to run.',
      });
    }

    const timestamp = now();
    const config: WorkflowConfig = {
      ...DEFAULT_WORKFLOW_CONFIG,
      ...(args.config ?? {}),
    };

    if (args.workflowId) {
      const existing = await ctx.db.get(args.workflowId);
      if (!existing || existing.agencyId !== args.agencyId) {
        throw new ConvexError({ code: 'not-found', message: 'That workflow no longer exists.' });
      }
      await ctx.db.patch(args.workflowId, {
        kind,
        isEnabled: args.isEnabled ?? existing.isEnabled,
        config,
        delayMinutes: args.delayMinutes ?? existing.delayMinutes,
        updatedAt: timestamp,
      });
      return args.workflowId;
    }

    return ctx.db.insert('automationWorkflows', {
      agencyId: args.agencyId,
      kind,
      isEnabled: args.isEnabled ?? true,
      config,
      delayMinutes: args.delayMinutes,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  },
});

/**
 * Remove a workflow.
 */
export const deleteWorkflow = mutation({
  args: {
    token: v.optional(v.string()),
    agencyId: v.id('agencies'),
    workflowId: v.id('automationWorkflows'),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'automation:manage');

    const workflow = await ctx.db.get(args.workflowId);
    if (!workflow || workflow.agencyId !== args.agencyId) {
      throw new ConvexError({ code: 'not-found', message: 'That workflow no longer exists.' });
    }

    await ctx.db.delete(args.workflowId);
    return args.workflowId;
  },
});

/**
 * The runs a workflow has had.
 */
export const listWorkflowRuns = query({
  args: {
    token: v.optional(v.string()),
    agencyId: v.id('agencies'),
    workflowId: v.optional(v.id('automationWorkflows')),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'automation:manage');

    const limit = Math.min(args.limit ?? 25, 100);
    const workflowId = args.workflowId;
    const agencyId = args.agencyId;

    if (workflowId) {
      const rows = await ctx.db
        .query('automationRuns')
        .withIndex('by_workflow', (q) => q.eq('workflowId', workflowId))
        .collect();
      rows.sort((a, b) => b.startedAt - a.startedAt);
      return rows.slice(0, limit);
    }

    const all = await ctx.db
      .query('automationRuns')
      .withIndex('by_agency_started', (q) => q.eq('agencyId', agencyId))
      .collect();
    all.sort((a, b) => b.startedAt - a.startedAt);
    return all.slice(0, limit);
  },
});

/* -------------------------------------------------------------------------- */
/* Running                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Run every workflow that has work waiting.
 *
 * This is what the scheduled job calls. It finds the workflows that are
 * switched on, works out what each one has to act on, and acts on it.
 */
export const runDueWorkflows = mutation({
  args: {
    token: v.optional(v.string()),
    agencyId: v.optional(v.id('agencies')),
    /**
     * The deployment's sweep secret. The scheduled job has no session, so it
     * holds this instead. It is only accepted when the deployment has a
     * `SWEEP_SECRET` set.
     */
    cronToken: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const timestamp = now();
    const scheduled = isScheduledRun(args.cronToken);

    if (scheduled) {
      // The scheduled job runs every agency's workflows. It holds the
      // deployment's secret rather than a session.
      await platformActorId(ctx);
    } else {
      const user = await requireUser(ctx, args.token);

      // The sweep writes notifications and raises approvals, so it is not a
      // thing an anonymous caller may do. An agency may sweep its own
      // workflows; the platform may sweep them all.
      if (args.agencyId) {
        await requireAgencyAccess(ctx, user, args.agencyId, 'automation:manage');
      } else {
        await requirePlatformPermission(user, 'platform:configure');
      }
    }

    const agencyId = args.agencyId;

    const workflows = agencyId
      ? await ctx.db
          .query('automationWorkflows')
          .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
          .collect()
      : await ctx.db.query('automationWorkflows').collect();

    const results: Array<{ workflowId: string; kind: string; status: string; acted: number }> = [];

    for (const workflow of workflows) {
      if (!workflow.isEnabled) continue;

      const run = await ctx.db.insert('automationRuns', {
        workflowId: workflow._id,
        agencyId: workflow.agencyId,
        status: 'running',
        startedAt: timestamp,
      });

      try {
        const acted = await runWorkflowFor(ctx, workflow, run, timestamp);
        await ctx.db.patch(run, {
          status: acted.recordIds.length > 0 ? 'completed' : 'skipped',
          recordIds: acted.recordIds,
          actionsTaken: acted.actions,
          approvalIds: acted.approvalIds,
          notificationIds: acted.notificationIds,
          finishedAt: now(),
        });
        await ctx.db.patch(workflow._id, { lastRunAt: timestamp });
        results.push({
          workflowId: workflow._id,
          kind: workflow.kind,
          status: acted.recordIds.length > 0 ? 'completed' : 'skipped',
          acted: acted.recordIds.length,
        });
      } catch (error) {
        await ctx.db.patch(run, {
          status: 'failed',
          error: error instanceof Error ? error.message : 'The workflow failed.',
          finishedAt: now(),
        });
        results.push({
          workflowId: workflow._id,
          kind: workflow.kind,
          status: 'failed',
          acted: 0,
        });
      }
    }

    return results;
  },
});

/**
 * Run one workflow now, without waiting for the schedule.
 */
export const runWorkflow = mutation({
  args: {
    token: v.optional(v.string()),
    agencyId: v.id('agencies'),
    workflowId: v.id('automationWorkflows'),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'automation:manage');

    const workflow = await ctx.db.get(args.workflowId);
    if (!workflow || workflow.agencyId !== args.agencyId) {
      throw new ConvexError({ code: 'not-found', message: 'That workflow no longer exists.' });
    }

    const timestamp = now();
    const run = await ctx.db.insert('automationRuns', {
      workflowId: workflow._id,
      agencyId: workflow.agencyId,
      status: 'running',
      startedAt: timestamp,
    });

    try {
      const acted = await runWorkflowFor(ctx, workflow, run, timestamp);
      await ctx.db.patch(run, {
        status: acted.recordIds.length > 0 ? 'completed' : 'skipped',
        recordIds: acted.recordIds,
        actionsTaken: acted.actions,
        approvalIds: acted.approvalIds,
        notificationIds: acted.notificationIds,
        finishedAt: now(),
      });
      await ctx.db.patch(workflow._id, { lastRunAt: timestamp });
      return { runId: run, acted: acted.recordIds.length };
    } catch (error) {
      await ctx.db.patch(run, {
        status: 'failed',
        error: error instanceof Error ? error.message : 'The workflow failed.',
        finishedAt: now(),
      });
      throw error;
    }
  },
});

/** What a run did. */
interface WorkflowOutcome {
  recordIds: string[];
  actions: string[];
  approvalIds: Id<'aiApprovals'>[];
  notificationIds: Id<'notifications'>[];
}

/**
 * Work out what a workflow has to act on, and act on it.
 */
async function runWorkflowFor(
  ctx: MutationCtx,
  workflow: {
    _id: Id<'automationWorkflows'>;
    agencyId: Id<'agencies'>;
    kind: WorkflowKind;
    config?: unknown;
  },
  runId: Id<'automationRuns'>,
  timestamp: number,
): Promise<WorkflowOutcome> {
  const config: WorkflowConfig = {
    ...DEFAULT_WORKFLOW_CONFIG,
    ...((workflow.config ?? {}) as WorkflowConfig),
  };

  const outcome: WorkflowOutcome = {
    recordIds: [],
    actions: [],
    approvalIds: [],
    notificationIds: [],
  };

  switch (workflow.kind) {
    case 'new-enquiry':
      await runNewEnquiry(ctx, workflow.agencyId, runId, config, timestamp, outcome);
      break;
    case 'viewing-reminder':
      await runViewingReminder(ctx, workflow.agencyId, runId, config, timestamp, outcome);
      break;
    case 'payment-confirmation':
      await runPaymentConfirmation(ctx, workflow.agencyId, runId, config, timestamp, outcome);
      break;
    case 'rent-reminder':
      await runRentReminder(ctx, workflow.agencyId, runId, config, timestamp, outcome);
      break;
    case 'lease-expiry':
      await runLeaseExpiry(ctx, workflow.agencyId, runId, config, timestamp, outcome);
      break;
    case 'follow-up':
      await runFollowUp(ctx, workflow.agencyId, runId, config, timestamp, outcome);
      break;
    case 'subscription-renewal':
      await runSubscriptionRenewal(ctx, workflow.agencyId, runId, config, timestamp, outcome);
      break;
  }

  return outcome;
}

/**
 * Write a notification to an agent.
 */
async function notify(
  ctx: MutationCtx,
  agencyId: Id<'agencies'>,
  userId: Id<'users'>,
  title: string,
  body: string,
  href: string,
  timestamp: number,
): Promise<Id<'notifications'>> {
  return ctx.db.insert('notifications', {
    userId,
    agencyId,
    type: 'system',
    title,
    body,
    href,
    isRead: false,
    createdAt: timestamp,
  });
}

/**
 * Raise an approval for a message that is waiting to be sent.
 */
async function raiseMessageApproval(
  ctx: MutationCtx,
  agencyId: Id<'agencies'>,
  runId: Id<'automationRuns'> | undefined,
  title: string,
  detail: string,
  payload: Record<string, unknown>,
  recordIds: string[],
  timestamp: number,
): Promise<Id<'aiApprovals'>> {
  return ctx.db.insert('aiApprovals', {
    agencyId,
    kind: 'customer-message',
    title,
    detail,
    payload,
    recordIds,
    source: 'automation',
    runId,
    status: 'pending',
    createdAt: timestamp,
  });
}

/* -------------------------------------------------------------------------- */
/* The seven triggers                                                          */
/* -------------------------------------------------------------------------- */

/**
 * A new enquiry has arrived.
 *
 * The agent is told straight away, and a reply is drafted for them to send.
 */
async function runNewEnquiry(
  ctx: MutationCtx,
  agencyId: Id<'agencies'>,
  runId: Id<'automationRuns'>,
  config: WorkflowConfig,
  timestamp: number,
  outcome: WorkflowOutcome,
): Promise<void> {
  const since = timestamp - 24 * 60 * 60 * 1000;

  const inquiries = await ctx.db
    .query('inquiries')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();

  const recent = inquiries
    .filter((inquiry) => inquiry.createdAt >= since && !inquiry.isResolved)
    .slice(0, config.limit ?? 20);

  const properties = await ctx.db
    .query('properties')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();
  const propertyById = new Map(properties.map((property) => [property._id, property]));

  for (const inquiry of recent) {
    const property = propertyById.get(inquiry.propertyId);
    const who = inquiry.guestName ?? 'A customer';

    if (config.notifyAgent !== false) {
      const notificationId = await notify(
        ctx,
        agencyId,
        inquiry.agentId,
        `New enquiry from ${who}`,
        `${who} asked about "${property?.title ?? 'a listing'}".`,
        `/dashboard/leads`,
        timestamp,
      );
      outcome.notificationIds.push(notificationId);
    }

    if (config.requireApproval !== false) {
      const approvalId = await raiseMessageApproval(
        ctx,
        agencyId,
        runId,
        `Reply to ${who}`,
        `A customer asked about "${property?.title ?? 'a listing'}". Their message was: ${inquiry.message}`,
        {
          inquiryId: inquiry._id,
          propertyId: inquiry.propertyId,
          to: inquiry.guestEmail ?? inquiry.guestPhone ?? '',
          contactPreference: inquiry.contactPreference,
        },
        [inquiry._id],
        timestamp,
      );
      outcome.approvalIds.push(approvalId);
    }

    outcome.recordIds.push(inquiry._id);
    outcome.actions.push(`Told the agent about an enquiry from ${who}.`);
  }
}

/**
 * A viewing is coming up.
 */
async function runViewingReminder(
  ctx: MutationCtx,
  agencyId: Id<'agencies'>,
  _runId: Id<'automationRuns'>,
  config: WorkflowConfig,
  timestamp: number,
  outcome: WorkflowOutcome,
): Promise<void> {
  const horizon = timestamp + (config.withinDays ?? 7) * 24 * 60 * 60 * 1000;

  const reminders = await ctx.db
    .query('viewingReminders')
    .withIndex('by_due', (q) => q.eq('sentAt', undefined).lte('scheduledFor', horizon))
    .collect();

  const agencyReminders = reminders.filter((reminder) => reminder.agencyId === agencyId);

  const bookings = await ctx.db
    .query('viewingBookings')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();
  const bookingById = new Map(bookings.map((booking) => [booking._id, booking]));

  for (const reminder of agencyReminders.slice(0, config.limit ?? 20)) {
    const booking = bookingById.get(reminder.bookingId);
    if (!booking) continue;

    if (config.notifyAgent !== false) {
      const notificationId = await notify(
        ctx,
        agencyId,
        booking.agentId ?? reminder.userId,
        'Viewing coming up',
        `A viewing at ${new Date(booking.scheduledFor).toLocaleString('en-UG')} is due to be reminded about.`,
        `/dashboard/viewings/${booking._id}`,
        timestamp,
      );
      outcome.notificationIds.push(notificationId);
    }

    // The reminder is marked as sent so that the same viewing is not
    // reminded about twice.
    await ctx.db.patch(reminder._id, { sentAt: timestamp });

    outcome.recordIds.push(reminder._id);
    outcome.actions.push('Queued a viewing reminder.');
  }
}

/**
 * A payment has been taken but not matched.
 */
async function runPaymentConfirmation(
  ctx: MutationCtx,
  agencyId: Id<'agencies'>,
  runId: Id<'automationRuns'>,
  config: WorkflowConfig,
  timestamp: number,
  outcome: WorkflowOutcome,
): Promise<void> {
  const payments = await ctx.db
    .query('payments')
    .withIndex('by_agency_status', (q) => q.eq('agencyId', agencyId).eq('status', 'pending'))
    .collect();

  for (const payment of payments.slice(0, config.limit ?? 20)) {
    const approvalId = await ctx.db.insert('aiApprovals', {
      agencyId,
      kind: 'financial',
      title: `Confirm the payment of ${payment.amount.toLocaleString('en-UG')}`,
      detail: `A payment of ${payment.amount.toLocaleString('en-UG')} by ${payment.method} has been recorded but not confirmed against an invoice.`,
      payload: {
        paymentId: payment._id,
        leaseId: payment.leaseId,
        invoiceId: payment.invoiceId,
        amount: payment.amount,
      },
      recordIds: [payment._id],
      source: 'automation',
      runId,
      status: 'pending',
      createdAt: timestamp,
    });

    outcome.approvalIds.push(approvalId);
    outcome.recordIds.push(payment._id);
    outcome.actions.push(
      `Raised a request to confirm a payment of ${payment.amount.toLocaleString('en-UG')}.`,
    );
  }
}

/**
 * Rent is about to fall due.
 */
async function runRentReminder(
  ctx: MutationCtx,
  agencyId: Id<'agencies'>,
  runId: Id<'automationRuns'>,
  config: WorkflowConfig,
  timestamp: number,
  outcome: WorkflowOutcome,
): Promise<void> {
  const horizon = timestamp + (config.withinDays ?? 7) * 24 * 60 * 60 * 1000;

  const invoices = await ctx.db
    .query('rentInvoices')
    .withIndex('by_agency_due_date', (q) => q.eq('agencyId', agencyId).lte('dueDate', horizon))
    .collect();

  const due = invoices
    .filter(
      (invoice) => invoice.status !== 'paid' && invoice.status !== 'void' && invoice.balance > 0,
    )
    .slice(0, config.limit ?? 20);

  const leases = await ctx.db
    .query('leases')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();
  const leaseById = new Map(leases.map((lease) => [lease._id, lease]));

  for (const invoice of due) {
    const lease = leaseById.get(invoice.leaseId);
    const tenant = lease ? await ctx.db.get(lease.tenantId) : undefined;

    if (config.requireApproval !== false) {
      const approvalId = await raiseMessageApproval(
        ctx,
        agencyId,
        runId,
        `Rent reminder for ${invoice.invoiceNumber}`,
        `Rent of ${invoice.balance.toLocaleString('en-UG')} is due on ${new Date(invoice.dueDate).toLocaleDateString('en-UG')}.`,
        {
          invoiceId: invoice._id,
          leaseId: invoice.leaseId,
          to: tenant?.email ?? tenant?.phone ?? '',
          amount: invoice.balance,
        },
        [invoice._id],
        timestamp,
      );
      outcome.approvalIds.push(approvalId);
    }

    outcome.recordIds.push(invoice._id);
    outcome.actions.push(`Raised a rent reminder for ${invoice.invoiceNumber}.`);
  }
}

/**
 * A lease is running out.
 */
async function runLeaseExpiry(
  ctx: MutationCtx,
  agencyId: Id<'agencies'>,
  runId: Id<'automationRuns'>,
  config: WorkflowConfig,
  timestamp: number,
  outcome: WorkflowOutcome,
): Promise<void> {
  const horizon = timestamp + (config.withinDays ?? 60) * 24 * 60 * 60 * 1000;

  const leases = await ctx.db
    .query('leases')
    .withIndex('by_agency_end_date', (q) => q.eq('agencyId', agencyId).lte('endDate', horizon))
    .collect();

  const ending = leases.filter((lease) => lease.status === 'active').slice(0, config.limit ?? 20);

  const properties = await ctx.db
    .query('properties')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();
  const propertyById = new Map(properties.map((property) => [property._id, property]));

  for (const lease of ending) {
    const property = propertyById.get(lease.propertyId);
    const days = Math.round((lease.endDate - timestamp) / (24 * 60 * 60 * 1000));

    if (config.requireApproval !== false) {
      const approvalId = await ctx.db.insert('aiApprovals', {
        agencyId,
        kind: 'legal',
        title: `Lease for ${property?.title ?? 'a property'} ends in ${days} days`,
        detail: `The lease ends on ${new Date(lease.endDate).toLocaleDateString('en-UG')}. A renewal or a handover has to be arranged. The platform will not change the lease itself — the terms have to be agreed and recorded by a person.`,
        payload: {
          leaseId: lease._id,
          propertyId: lease.propertyId,
          endsAt: lease.endDate,
          rentAmount: lease.rentAmount,
        },
        recordIds: [lease._id],
        source: 'automation',
        runId,
        status: 'pending',
        createdAt: timestamp,
      });
      outcome.approvalIds.push(approvalId);
    }

    outcome.recordIds.push(lease._id);
    outcome.actions.push(`Raised a lease expiry notice for ${property?.title ?? 'a property'}.`);
  }
}

/**
 * A viewing has happened and nobody has followed it up.
 */
async function runFollowUp(
  ctx: MutationCtx,
  agencyId: Id<'agencies'>,
  runId: Id<'automationRuns'>,
  config: WorkflowConfig,
  timestamp: number,
  outcome: WorkflowOutcome,
): Promise<void> {
  const followUps = await ctx.db
    .query('viewingFollowUps')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();

  const pending = followUps
    .filter((followUp) => followUp.status === 'pending')
    .slice(0, config.limit ?? 20);

  const bookings = await ctx.db
    .query('viewingBookings')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();
  const bookingById = new Map(bookings.map((booking) => [booking._id, booking]));

  const properties = await ctx.db
    .query('properties')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();
  const propertyById = new Map(properties.map((property) => [property._id, property]));

  for (const followUp of pending) {
    const booking = bookingById.get(followUp.bookingId);
    const property = booking ? propertyById.get(booking.propertyId) : undefined;

    if (config.notifyAgent !== false) {
      const notificationId = await notify(
        ctx,
        agencyId,
        followUp.agentId,
        'A viewing needs following up',
        followUp.note,
        `/dashboard/viewings`,
        timestamp,
      );
      outcome.notificationIds.push(notificationId);
    }

    if (config.requireApproval !== false) {
      const approvalId = await raiseMessageApproval(
        ctx,
        agencyId,
        runId,
        `Follow up with ${booking?.guestName ?? 'the customer'}`,
        `The viewing of "${property?.title ?? 'the property'}" has not been followed up. ${followUp.note}`,
        {
          bookingId: followUp.bookingId,
          followUpId: followUp._id,
          to: booking?.guestEmail ?? booking?.guestPhone ?? '',
        },
        [followUp._id],
        timestamp,
      );
      outcome.approvalIds.push(approvalId);
    }

    outcome.recordIds.push(followUp._id);
    outcome.actions.push('Raised a follow-up on a viewing.');
  }
}

/**
 * A subscription is about to renew.
 */
async function runSubscriptionRenewal(
  ctx: MutationCtx,
  agencyId: Id<'agencies'>,
  runId: Id<'automationRuns'>,
  config: WorkflowConfig,
  timestamp: number,
  outcome: WorkflowOutcome,
): Promise<void> {
  const horizon = timestamp + (config.withinDays ?? 30) * 24 * 60 * 60 * 1000;

  const subscriptions = await ctx.db
    .query('subscriptions')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();

  const renewing = subscriptions
    .filter(
      (subscription) =>
        subscription.status === 'active' &&
        subscription.currentPeriodEnd >= timestamp &&
        subscription.currentPeriodEnd <= horizon,
    )
    .slice(0, config.limit ?? 20);

  for (const subscription of renewing) {
    const days = Math.round((subscription.currentPeriodEnd - timestamp) / (24 * 60 * 60 * 1000));

    const approvalId = await ctx.db.insert('aiApprovals', {
      agencyId,
      kind: 'financial',
      title: `${subscription.planName} renews in ${days} days`,
      detail: `The subscription renews on ${new Date(subscription.currentPeriodEnd).toLocaleDateString('en-UG')} for ${subscription.amount.toLocaleString('en-UG')}. Change or cancel it before then if you do not want it to renew.`,
      payload: {
        subscriptionId: subscription._id,
        amount: subscription.amount,
        renewsAt: subscription.currentPeriodEnd,
      },
      recordIds: [subscription._id],
      source: 'automation',
      runId,
      status: 'pending',
      createdAt: timestamp,
    });

    outcome.approvalIds.push(approvalId);
    outcome.recordIds.push(subscription._id);
    outcome.actions.push(`Raised a renewal notice for ${subscription.planName}.`);
  }
}
