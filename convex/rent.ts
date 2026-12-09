import { ConvexError, v } from 'convex/values';

import {
  applyPaymentToInvoice as applyPaymentToFigures,
  computeArrears,
  computeDueDate,
  computeLateFee,
  daysLate,
  planReminders,
  settleDeposit as settleDepositLedger,
  type PeriodInvoice,
  type RentPayment,
} from '@webinfo-net/business-logic';

import { writeAudit } from './lib/audit';
import { now, requireAgencyAccess, requireUser } from './lib/auth';
import { inAppPaymentMethodValidator, requireSettledInAppPayment } from './lib/inAppPayments';
import { notify } from './lib/notifications';
import {
  leasePayments,
  leasePeriods,
  nextInvoiceNumber,
  requireLeaseAccess,
  requireLeasePropertyAccess,
  scheduleFor,
  tenantsForUser,
} from './lib/tenancy';
import { mutation, query, type Id } from './lib/types';

/**
 * Rent: the invoices the agency raises, the money the tenants pay, the
 * arrears that build up when they do not, and the deposits that are held
 * against the lease.
 *
 * The distinction that shapes this whole module is between an **invoice** and
 * a **payment**. An invoice says what is owed for a period; a payment is the
 * transaction that records money changing hands. The two are separate
 * records, and a balance is always the difference between them.
 *
 * Every function here is scoped to one agency, and the money functions write
 * to the audit trail, because a rent ledger that cannot be explained is a
 * rent ledger nobody will trust.
 */

/* -------------------------------------------------------------------------- */
/* Invoices                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * The invoices the agency has raised.
 */
export const listRentInvoices = query({
  args: {
    agencyId: v.id('agencies'),
    leaseId: v.optional(v.id('leases')),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'invoice:manage');

    const invoices = args.leaseId
      ? await ctx.db
          .query('rentInvoices')
          .withIndex('by_lease', (q) => q.eq('leaseId', args.leaseId!))
          .collect()
      : await ctx.db
          .query('rentInvoices')
          .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
          .collect();

    // The index is scoped by lease, but the agency is checked anyway: a lease
    // id from another agency must not leak this agency's invoices.
    return invoices
      .filter((invoice) => invoice.agencyId === args.agencyId)
      .sort((a, b) => b.periodStart - a.periodStart);
  },
});

/**
 * The invoices on one lease, as its tenant may see them.
 *
 * A tenant sees the invoices on their own lease and nobody else's.
 */
export const listMyInvoices = query({
  args: { token: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const tenants = await tenantsForUser(ctx, user._id);
    const tenantIds = new Set(tenants.map((tenant) => tenant._id as string));

    const invoices = await ctx.db.query('rentInvoices').collect();

    return invoices
      .filter((invoice) => tenantIds.has(invoice.tenantId as string))
      .sort((a, b) => b.periodStart - a.periodStart);
  },
});

/**
 * Raise a single invoice against a lease.
 *
 * This is the manual route — for an extra charge, a correction or a period
 * the schedule did not cover. The ordinary route is `generateRentInvoices`,
 * which bills every period of a lease from its schedule.
 */
export const issueRentInvoice = mutation({
  args: {
    leaseId: v.id('leases'),
    periodStart: v.number(),
    periodEnd: v.number(),
    amount: v.number(),
    dueDate: v.number(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const { lease, access } = await requireLeaseAccess(ctx, user, args.leaseId, 'invoice:manage');
    await requireLeasePropertyAccess(ctx, user._id, access, lease);

    if (args.amount <= 0) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'The invoice amount must be greater than zero.',
      });
    }

    const timestamp = now();
    const invoiceNumber = await nextInvoiceNumber(ctx, lease.agencyId);
    const periodKey = periodKeyOf(args.periodStart);

    const invoiceId = await ctx.db.insert('rentInvoices', {
      agencyId: lease.agencyId,
      leaseId: lease._id,
      tenantId: lease.tenantId,
      invoiceNumber,
      periodStart: args.periodStart,
      periodEnd: args.periodEnd,
      amount: args.amount,
      amountPaid: 0,
      balance: args.amount,
      currency: 'UGX',
      status: 'issued',
      dueDate: args.dueDate,
      issuedAt: timestamp,
      periodKey,
      lateFee: 0,
      daysLate: 0,
      lineItems: [{ label: 'Rent', amount: args.amount }],
      issuedByUserId: user._id,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: lease.agencyId,
      action: 'rent-invoice.issue',
      entityType: 'rentInvoice',
      entityId: invoiceId,
      metadata: { invoiceNumber, amount: args.amount },
    });

    return invoiceId;
  },
});

/**
 * Raise the invoices for a lease's billing periods.
 *
 * The whole lease is billed from its schedule: every period between the
 * start date and the end date becomes an invoice, with the day it falls due
 * worked out from the schedule's terms.
 *
 * A period that has already been invoiced is left alone unless the caller
 * asks for it to be raised again, so running this twice does not bill a
 * tenant twice.
 */
export const generateRentInvoices = mutation({
  args: {
    leaseId: v.id('leases'),
    periodStart: v.optional(v.number()),
    periodEnd: v.optional(v.number()),
    skipExisting: v.optional(v.boolean()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const { lease, access } = await requireLeaseAccess(ctx, user, args.leaseId, 'invoice:manage');
    await requireLeasePropertyAccess(ctx, user._id, access, lease);

    if (lease.status === 'terminated') {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'That lease has been terminated and cannot be billed.',
      });
    }

    const schedule = await scheduleFor(ctx, lease);
    const periods = await leasePeriods(lease, schedule);
    const timestamp = now();

    const existing = await ctx.db
      .query('rentInvoices')
      .withIndex('by_lease', (q) => q.eq('leaseId', lease._id))
      .collect();

    const billed = new Set(existing.map((invoice) => invoice.periodKey));
    const skipExisting = args.skipExisting ?? true;

    const wanted = periods.filter((period) => {
      if (args.periodStart !== undefined && period.start < args.periodStart) return false;
      if (args.periodEnd !== undefined && period.start >= args.periodEnd) return false;
      return true;
    });

    const created: Id<'rentInvoices'>[] = [];
    let invoiceNumber = await nextInvoiceNumber(ctx, lease.agencyId);
    const taken = new Set(existing.map((invoice) => invoice.invoiceNumber));

    for (const period of wanted) {
      if (skipExisting && billed.has(period.key)) continue;

      const dueDate = computeDueDate(period.start, schedule);

      // A period that is already past its due date when it is billed carries
      // the late fee from the start, so the invoice says what is really owed.
      const lateBy = daysLate(dueDate, schedule.gracePeriodDays, timestamp);
      const lateFee = lateBy > 0 ? computeLateFee(period.amount, schedule, lateBy) : 0;
      const amount = period.amount + lateFee;

      while (taken.has(invoiceNumber)) {
        const sequence = Number.parseInt(invoiceNumber.replace('INV-', ''), 10) + 1;
        invoiceNumber = `INV-${String(sequence).padStart(5, '0')}`;
      }
      taken.add(invoiceNumber);

      const lineItems: { label: string; amount: number }[] = [
        { label: `Rent ${period.key}`, amount: period.amount },
      ];
      if (lateFee > 0) lineItems.push({ label: 'Late payment fee', amount: lateFee });

      const invoiceId = await ctx.db.insert('rentInvoices', {
        agencyId: lease.agencyId,
        leaseId: lease._id,
        tenantId: lease.tenantId,
        invoiceNumber,
        periodStart: period.start,
        periodEnd: period.end,
        amount,
        amountPaid: 0,
        balance: amount,
        currency: schedule.currency,
        status: 'issued',
        dueDate,
        issuedAt: timestamp,
        periodKey: period.key,
        lateFee,
        daysLate: lateBy,
        lineItems,
        issuedByUserId: user._id,
        createdAt: timestamp,
        updatedAt: timestamp,
      });

      billed.add(period.key);
      created.push(invoiceId);

      const sequence = Number.parseInt(invoiceNumber.replace('INV-', ''), 10) + 1;
      invoiceNumber = `INV-${String(sequence).padStart(5, '0')}`;
    }

    if (created.length > 0) {
      await writeAudit(ctx, {
        actorUserId: user._id,
        agencyId: lease.agencyId,
        action: 'rent-invoice.generate',
        entityType: 'lease',
        entityId: lease._id,
        metadata: { count: created.length, invoiceIds: created },
      });
    }

    return { created: created.length, invoiceIds: created };
  },
});

/**
 * Void an invoice.
 *
 * A voided invoice is kept, not deleted: the record that it was raised and
 * then withdrawn is part of the ledger's history.
 */
export const voidRentInvoice = mutation({
  args: {
    invoiceId: v.id('rentInvoices'),
    reason: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const invoice = await ctx.db.get(args.invoiceId);
    if (!invoice) {
      throw new ConvexError({ code: 'not-found', message: 'That invoice does not exist.' });
    }

    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, invoice.agencyId, 'invoice:manage');

    if (invoice.status === 'paid') {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'A paid invoice cannot be voided. Reverse the payment instead.',
      });
    }

    await ctx.db.patch(invoice._id, {
      status: 'void',
      updatedAt: now(),
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: invoice.agencyId,
      action: 'rent-invoice.void',
      entityType: 'rentInvoice',
      entityId: invoice._id,
      metadata: { reason: args.reason, amount: invoice.amount },
    });

    return { voided: true };
  },
});

/* -------------------------------------------------------------------------- */
/* Payments                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Apply a recorded payment to an invoice.
 *
 * Kept for callers that record the payment first and reconcile it afterwards.
 * `recordRentPayment` does both in one step and is the usual route.
 */
export const applyPaymentToInvoice = mutation({
  args: {
    invoiceId: v.id('rentInvoices'),
    paymentId: v.id('payments'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const invoice = await ctx.db.get(args.invoiceId);
    if (!invoice) {
      throw new ConvexError({ code: 'not-found', message: 'That invoice does not exist.' });
    }

    const payment = await ctx.db.get(args.paymentId);
    if (!payment) {
      throw new ConvexError({ code: 'not-found', message: 'That payment does not exist.' });
    }

    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, invoice.agencyId, 'invoice:manage');

    // The payment has to belong to the same lease as the invoice, otherwise
    // money could be counted against somebody else's bill.
    if (payment.leaseId !== invoice.leaseId) {
      throw new ConvexError({
        code: 'forbidden',
        message: 'That payment does not settle this invoice.',
      });
    }

    if (payment.status !== 'completed') {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'Only a completed payment can be applied to an invoice.',
      });
    }

    const applied = applyPaymentToFigures(invoice, payment.amount);

    await ctx.db.patch(invoice._id, {
      amountPaid: applied.amountPaid,
      balance: applied.balance,
      status: applied.status,
      paidAt: applied.settled ? now() : undefined,
      updatedAt: now(),
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: invoice.agencyId,
      action: 'rent-invoice.apply-payment',
      entityType: 'rentInvoice',
      entityId: invoice._id,
      metadata: { paymentId: payment._id, amount: payment.amount, balance: applied.balance },
    });

    return { amountPaid: applied.amountPaid, balance: applied.balance };
  },
});

/**
 * Record a rent payment.
 *
 * This is the transaction: money that actually changed hands. It is matched
 * against an invoice when one is named and against a period otherwise, and
 * the invoice is brought up to date in the same step — so the balance on an
 * invoice is never out of step with the payments against it.
 *
 * The money itself was taken by the app, not by the agent standing next to the
 * tenant. That is why this function cannot simply be told that a payment
 * happened: it has to be shown one. The `paymentReference` names the payment
 * the gateway took, and the gateway's own record has to say that the provider
 * confirmed it — for this agency, for this amount, by this method. A claim
 * that is not backed by such a payment is refused, which is the whole point:
 * money this platform cannot prove it received is money this platform will not
 * pretend it received.
 */
export const recordRentPayment = mutation({
  args: {
    leaseId: v.id('leases'),
    amount: v.number(),
    invoiceId: v.optional(v.id('rentInvoices')),
    periodKey: v.optional(v.string()),
    /**
     * How the money was paid.
     *
     * Only the three methods the app takes itself. There is no way to record
     * a rent payment that was handed over in cash.
     */
    method: inAppPaymentMethodValidator,
    /**
     * The gateway's reference for the payment that was taken in the app.
     */
    paymentReference: v.string(),
    reference: v.optional(v.string()),
    kind: v.optional(
      v.union(
        v.literal('rent'),
        v.literal('deposit'),
        v.literal('late-fee'),
        v.literal('utility'),
        v.literal('other'),
      ),
    ),
    receivedAt: v.optional(v.number()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const { lease, access } = await requireLeaseAccess(ctx, user, args.leaseId, 'payment:record');
    await requireLeasePropertyAccess(ctx, user._id, access, lease);

    if (args.amount <= 0) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'The payment amount must be greater than zero.',
      });
    }

    // The money has to be money the app took and the provider confirmed.
    //
    // A bill that was paid through the gateway is a "rent" payment; a payment
    // taken outside a particular bill — an arrear settled without an invoice
    // against it — is an authorised transaction. Both are in-app payments by
    // this agency for this amount, and the check below holds either of them to
    // the same standard.
    const payment = await requireSettledInAppPayment(ctx, {
      reference: args.paymentReference,
      amount: args.amount,
      agencyId: lease.agencyId,
      purposes: ['rent', 'property-management-fee', 'authorized-transaction'],
      method: args.method,
    });

    let invoice = null;
    if (args.invoiceId) {
      invoice = await ctx.db.get(args.invoiceId);
      if (!invoice) {
        throw new ConvexError({ code: 'not-found', message: 'That invoice does not exist.' });
      }
      if (invoice.leaseId !== lease._id) {
        throw new ConvexError({
          code: 'forbidden',
          message: 'That invoice does not belong to this lease.',
        });
      }
    }

    const periodKey = invoice?.periodKey ?? args.periodKey;
    if (!periodKey) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'Name the invoice or the period the payment settles.',
      });
    }

    const timestamp = now();
    const receivedAt = args.receivedAt ?? timestamp;

    // The late fee is recorded with the payment when the payment was late,
    // so that the ledger says what the money was carrying.
    let feeAmount = 0;
    let lateByDays = 0;
    if (invoice) {
      const schedule = await scheduleFor(ctx, lease);
      lateByDays = daysLate(invoice.dueDate, schedule.gracePeriodDays, receivedAt);
      feeAmount = invoice.lateFee ?? 0;
    }

    const paymentId = await ctx.db.insert('payments', {
      agencyId: lease.agencyId,
      leaseId: lease._id,
      tenantId: lease.tenantId,
      amount: args.amount,
      periodStart: invoice?.periodStart ?? periodStartOf(periodKey),
      periodEnd: invoice?.periodEnd ?? periodStartOf(periodKey),
      method: args.method,
      /** The provider's own reference, when the caller has one. */
      reference: args.reference ?? payment.providerReference,
      status: 'completed',
      invoiceId: invoice?._id,
      kind: args.kind ?? 'rent',
      lateFee: feeAmount || undefined,
      daysLate: lateByDays || undefined,
      periodKey,
      recordedByUserId: user._id,
      createdAt: timestamp,
    });

    if (invoice) {
      const applied = applyPaymentToFigures(invoice, args.amount);

      await ctx.db.patch(invoice._id, {
        amountPaid: applied.amountPaid,
        balance: applied.balance,
        status: applied.status,
        paidAt: applied.settled ? timestamp : undefined,
        updatedAt: timestamp,
      });
    }

    // A deposit is money held against the lease, not rent received, so it is
    // not income for the landlord until it is applied.
    if ((args.kind ?? 'rent') !== 'deposit') {
      const tenant = await ctx.db.get(lease.tenantId);
      if (tenant?.userId) {
        await notify(ctx, {
          userId: tenant.userId,
          agencyId: lease.agencyId,
          type: 'payment',
          title: 'Payment received',
          body: `We have received UGX ${args.amount.toLocaleString('en-UG')} for rent covering ${periodKey}.`,
          href: '/dashboard/rent',
        });
      }
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: lease.agencyId,
      action: 'rent-payment.record',
      entityType: 'payment',
      entityId: paymentId,
      metadata: { amount: args.amount, periodKey, method: args.method, kind: args.kind ?? 'rent' },
      severity: 'notice',
    });

    return { paymentId, invoiceId: invoice?._id ?? null };
  },
});

/**
 * The payments recorded against a lease.
 */
export const listLeasePayments = query({
  args: {
    leaseId: v.id('leases'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const { lease } = await requireLeaseAccess(ctx, user, args.leaseId, 'invoice:manage');

    const payments = await ctx.db
      .query('payments')
      .withIndex('by_lease', (q) => q.eq('leaseId', lease._id))
      .collect();

    return payments.sort((a, b) => b.createdAt - a.createdAt);
  },
});

/**
 * The payments the signed-in tenant has made.
 *
 * A tenant sees their own payments and nobody else's.
 */
export const listMyPayments = query({
  args: { token: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const tenants = await tenantsForUser(ctx, user._id);
    const tenantIds = new Set(tenants.map((tenant) => tenant._id as string));

    const payments = await ctx.db.query('payments').collect();

    return payments
      .filter((payment) => tenantIds.has(payment.tenantId as string))
      .sort((a, b) => b.createdAt - a.createdAt);
  },
});

/* -------------------------------------------------------------------------- */
/* The ledger                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Everything one lease owes and has received.
 *
 * This is the single answer to "where does this tenancy stand": the
 * invoices, the payments, and the arrears worked out from them.
 */
export const getLeaseLedger = query({
  args: {
    leaseId: v.id('leases'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const { lease } = await requireLeaseAccess(ctx, user, args.leaseId, 'invoice:manage');

    const schedule = await scheduleFor(ctx, lease);
    const periods = await leasePeriods(lease, schedule);
    const payments = await leasePayments(ctx, lease._id);

    const invoices = await ctx.db
      .query('rentInvoices')
      .withIndex('by_lease', (q) => q.eq('leaseId', lease._id))
      .collect();

    const periodInvoices: PeriodInvoice[] = invoices
      .filter((invoice) => invoice.status !== 'void' && invoice.periodKey)
      .map((invoice) => ({
        periodKey: invoice.periodKey!,
        amount: invoice.amount,
        amountPaid: invoice.amountPaid,
        lateFee: invoice.lateFee,
        dueDate: invoice.dueDate,
        status: invoice.status,
        invoiceId: invoice._id as string,
      }));

    const summary = computeArrears(periods, payments, schedule, now(), periodInvoices);

    const deposit = await ctx.db
      .query('deposits')
      .withIndex('by_lease', (q) => q.eq('leaseId', lease._id))
      .first();

    return {
      lease: {
        _id: lease._id,
        propertyId: lease.propertyId,
        tenantId: lease.tenantId,
        status: lease.status,
        startDate: lease.startDate,
        endDate: lease.endDate,
        rentAmount: lease.rentAmount,
        paymentPeriod: lease.paymentPeriod,
        securityDeposit: lease.securityDeposit,
      },
      schedule,
      summary,
      invoices: invoices.sort((a, b) => b.periodStart - a.periodStart),
      payments: payments.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)),
      deposit: deposit ?? null,
    };
  },
});

/**
 * The arrears across the agency.
 *
 * Every lease that is behind is reported, with the oldest debt first — the
 * order an agency chasing rent actually wants them in.
 */
export const getArrearsReport = query({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'report:read');

    const leases = await ctx.db
      .query('leases')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const timestamp = now();
    const rows: {
      leaseId: Id<'leases'>;
      propertyId: Id<'properties'>;
      tenantId: Id<'tenants'>;
      arrears: number;
      outstanding: number;
      periodsInArrears: number;
      oldestUnpaidPeriod: string | null;
      daysLate: number;
    }[] = [];

    for (const lease of leases) {
      if (lease.status !== 'active') continue;

      const schedule = await scheduleFor(ctx, lease);
      const periods = await leasePeriods(lease, schedule);
      const payments = await leasePayments(ctx, lease._id);

      const invoices = await ctx.db
        .query('rentInvoices')
        .withIndex('by_lease', (q) => q.eq('leaseId', lease._id))
        .collect();

      const periodInvoices: PeriodInvoice[] = invoices
        .filter((invoice) => invoice.status !== 'void' && invoice.periodKey)
        .map((invoice) => ({
          periodKey: invoice.periodKey!,
          amount: invoice.amount,
          amountPaid: invoice.amountPaid,
          lateFee: invoice.lateFee,
          dueDate: invoice.dueDate,
          status: invoice.status,
          invoiceId: invoice._id as string,
        }));

      const summary = computeArrears(periods, payments, schedule, timestamp, periodInvoices);
      if (summary.periodsInArrears === 0) continue;

      const worst = summary.lines
        .filter((line) => line.daysLate > 0 && line.balance > 0)
        .sort((a, b) => b.daysLate - a.daysLate)[0];

      rows.push({
        leaseId: lease._id,
        propertyId: lease.propertyId,
        tenantId: lease.tenantId,
        arrears: summary.totalArrears,
        outstanding: summary.totalOutstanding,
        periodsInArrears: summary.periodsInArrears,
        oldestUnpaidPeriod: summary.oldestUnpaidPeriod,
        daysLate: worst?.daysLate ?? 0,
      });
    }

    return rows.sort((a, b) => b.daysLate - a.daysLate);
  },
});

/**
 * The rent position of the signed-in tenant.
 *
 * A tenant sees their own lease, their own invoices and their own balance —
 * and nobody else's.
 */
export const myRentSummary = query({
  args: { token: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const tenants = await tenantsForUser(ctx, user._id);
    const results = [];

    for (const tenant of tenants) {
      const leases = await ctx.db
        .query('leases')
        .withIndex('by_tenant', (q) => q.eq('tenantId', tenant._id))
        .collect();

      for (const lease of leases) {
        const schedule = await scheduleFor(ctx, lease);
        const periods = await leasePeriods(lease, schedule);
        const payments = await leasePayments(ctx, lease._id);

        const invoices = await ctx.db
          .query('rentInvoices')
          .withIndex('by_lease', (q) => q.eq('leaseId', lease._id))
          .collect();

        const periodInvoices: PeriodInvoice[] = invoices
          .filter((invoice) => invoice.status !== 'void' && invoice.periodKey)
          .map((invoice) => ({
            periodKey: invoice.periodKey!,
            amount: invoice.amount,
            amountPaid: invoice.amountPaid,
            lateFee: invoice.lateFee,
            dueDate: invoice.dueDate,
            status: invoice.status,
            invoiceId: invoice._id as string,
          }));

        const summary = computeArrears(periods, payments, schedule, now(), periodInvoices);

        results.push({
          leaseId: lease._id,
          propertyId: lease.propertyId,
          status: lease.status,
          startDate: lease.startDate,
          endDate: lease.endDate,
          rentAmount: lease.rentAmount,
          paymentPeriod: lease.paymentPeriod,
          schedule,
          summary,
        });
      }
    }

    return results;
  },
});

/* -------------------------------------------------------------------------- */
/* Deposits                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Record the deposit a tenant has paid.
 */
export const recordDeposit = mutation({
  args: {
    leaseId: v.id('leases'),
    amount: v.number(),
    currency: v.optional(v.string()),
    receivedAt: v.optional(v.number()),
    notes: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const { lease, access } = await requireLeaseAccess(ctx, user, args.leaseId, 'payment:record');
    await requireLeasePropertyAccess(ctx, user._id, access, lease);

    if (args.amount <= 0) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'The deposit amount must be greater than zero.',
      });
    }

    const timestamp = now();
    const existing = await ctx.db
      .query('deposits')
      .withIndex('by_lease', (q) => q.eq('leaseId', lease._id))
      .first();

    const amountHeld = (existing?.amountHeld ?? 0) + args.amount;

    let depositId: Id<'deposits'>;
    if (existing) {
      depositId = existing._id;
      await ctx.db.patch(existing._id, {
        amountHeld,
        status: existing.status === 'owed' ? 'held' : existing.status,
        receivedAt: existing.receivedAt ?? args.receivedAt ?? timestamp,
        updatedAt: timestamp,
      });
    } else {
      depositId = await ctx.db.insert('deposits', {
        agencyId: lease.agencyId,
        leaseId: lease._id,
        tenantId: lease.tenantId,
        amount: lease.securityDeposit,
        amountHeld,
        amountDeducted: 0,
        amountRefunded: 0,
        currency: (args.currency ?? 'UGX') as never,
        status: 'held',
        deductions: [],
        receivedAt: args.receivedAt ?? timestamp,
        notes: args.notes,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    }

    // The deposit is money the agency is holding, so it is a transaction like
    // any other and belongs in the ledger.
    const periodKey = periodKeyOf(lease.startDate);
    await ctx.db.insert('payments', {
      agencyId: lease.agencyId,
      leaseId: lease._id,
      tenantId: lease.tenantId,
      amount: args.amount,
      periodStart: lease.startDate,
      periodEnd: lease.startDate,
      method: 'bank-transfer',
      status: 'completed',
      kind: 'deposit',
      periodKey,
      recordedByUserId: user._id,
      createdAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: lease.agencyId,
      action: 'deposit.record',
      entityType: 'deposit',
      entityId: depositId,
      metadata: { amount: args.amount, amountHeld },
      severity: 'notice',
    });

    return { depositId, amountHeld };
  },
});

/**
 * Settle a deposit at the end of a tenancy.
 *
 * The deductions and the refund come out of the deposit that is held. The
 * tenant is told what was kept and why.
 */
export const settleDeposit = mutation({
  args: {
    depositId: v.id('deposits'),
    /**
     * What is being kept, and why.
     *
     * The shape is stated rather than left as `v.any()`, because the ledger
     * writes these straight onto the deposit record. The amounts are still
     * capped by the ledger itself — this only says what a deduction is.
     */
    deductions: v.optional(
      v.array(
        v.object({
          /** Why the money was taken. */
          reason: v.string(),
          /** How much was taken, in shillings. */
          amount: v.number(),
        }),
      ),
    ),
    refundAmount: v.optional(v.number()),
    notes: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const deposit = await ctx.db.get(args.depositId);
    if (!deposit) {
      throw new ConvexError({ code: 'not-found', message: 'That deposit does not exist.' });
    }

    const user = await requireUser(ctx, args.token);
    const { lease, access } = await requireLeaseAccess(
      ctx,
      user,
      deposit.leaseId,
      'payment:record',
    );
    await requireLeasePropertyAccess(ctx, user._id, access, lease);

    if (deposit.status === 'refunded' || deposit.status === 'forfeited') {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'That deposit has already been settled.',
      });
    }

    const deductions = args.deductions ?? [];
    const timestamp = now();

    const claimed = deductions.reduce((total, deduction) => total + (deduction?.amount ?? 0), 0);
    const available = Math.max(0, deposit.amountHeld - deposit.amountDeducted);

    if (claimed > available) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'The deductions are more than the deposit that is held.',
      });
    }

    // The deposit rules live in the shared package, so the ledger, the
    // arrears report and the end-of-tenancy screen all agree on what a
    // settled deposit looks like.
    const settled = settleDepositLedger(
      {
        amount: deposit.amount,
        amountHeld: deposit.amountHeld,
        amountDeducted: deposit.amountDeducted,
        amountRefunded: deposit.amountRefunded,
        status: deposit.status,
      },
      deductions,
      args.refundAmount,
    );

    await ctx.db.patch(deposit._id, {
      amountDeducted: settled.amountDeducted,
      amountRefunded: settled.amountRefunded,
      status: settled.status,
      deductions: [...deposit.deductions, ...deductions],
      refundedAt: timestamp,
      notes: args.notes ?? deposit.notes,
      updatedAt: timestamp,
    });

    const { amountDeducted, amountRefunded, status } = settled;

    const tenant = await ctx.db.get(lease.tenantId);
    if (tenant?.userId) {
      await notify(ctx, {
        userId: tenant.userId,
        agencyId: lease.agencyId,
        type: 'lease',
        title: 'Deposit settled',
        body:
          amountDeducted > 0
            ? `Your deposit has been settled. UGX ${amountDeducted.toLocaleString('en-UG')} was kept${
                deductions.length > 0 ? ` for ${deductions.map((d) => d.reason).join(', ')}` : ''
              }, and UGX ${amountRefunded.toLocaleString('en-UG')} has been returned.`
            : `Your deposit of UGX ${amountRefunded.toLocaleString('en-UG')} has been returned.`,
        href: '/dashboard/rent',
      });
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: lease.agencyId,
      action: 'deposit.settle',
      entityType: 'deposit',
      entityId: deposit._id,
      metadata: { amountDeducted, amountRefunded, status },
      severity: 'notice',
    });

    return { amountDeducted, amountRefunded, status };
  },
});

/* -------------------------------------------------------------------------- */
/* Reminders                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * The rent reminders the agency has scheduled.
 */
export const listRentReminders = query({
  args: {
    agencyId: v.id('agencies'),
    status: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'invoice:manage');

    const reminders = await ctx.db
      .query('rentReminders')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    return reminders
      .filter((reminder) => !args.status || reminder.status === args.status)
      .sort((a, b) => a.scheduledFor - b.scheduledFor);
  },
});

/**
 * Plan the reminders a lease owes.
 *
 * The plan is written down as reminder rows, so that what the platform meant
 * to tell a tenant is on record before anything is sent.
 */
export const scheduleReminders = mutation({
  args: {
    leaseId: v.id('leases'),
    channel: v.optional(v.union(v.literal('email'), v.literal('sms'), v.literal('in-app'))),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const { lease, access } = await requireLeaseAccess(ctx, user, args.leaseId, 'invoice:manage');
    await requireLeasePropertyAccess(ctx, user._id, access, lease);

    const schedule = await scheduleFor(ctx, lease);
    const periods = await leasePeriods(lease, schedule);
    const payments = await leasePayments(ctx, lease._id);

    const invoices = await ctx.db
      .query('rentInvoices')
      .withIndex('by_lease', (q) => q.eq('leaseId', lease._id))
      .collect();

    const periodInvoices: PeriodInvoice[] = invoices
      .filter((invoice) => invoice.status !== 'void' && invoice.periodKey)
      .map((invoice) => ({
        periodKey: invoice.periodKey!,
        amount: invoice.amount,
        amountPaid: invoice.amountPaid,
        lateFee: invoice.lateFee,
        dueDate: invoice.dueDate,
        status: invoice.status,
        invoiceId: invoice._id as string,
      }));

    const plan = planReminders(periods, payments, schedule, now(), { invoices: periodInvoices });

    const timestamp = now();
    const channel = args.channel ?? 'in-app';
    const created: Id<'rentReminders'>[] = [];

    // The reminders already on file are read once, not once per reminder
    // being planned.
    const existing = await ctx.db
      .query('rentReminders')
      .withIndex('by_lease', (q) => q.eq('leaseId', lease._id))
      .collect();

    for (const reminder of plan) {
      // A reminder that has already been sent for this period is not sent
      // again on the same day.
      const duplicate = existing.some(
        (candidate) =>
          candidate.kind === reminder.kind &&
          candidate.message === reminder.message &&
          candidate.status !== 'cancelled' &&
          Math.abs(candidate.scheduledFor - reminder.scheduledFor) < 24 * 60 * 60 * 1000,
      );

      if (duplicate) continue;

      const invoice = invoices.find((candidate) => candidate.periodKey === reminder.periodKey);

      const reminderId = await ctx.db.insert('rentReminders', {
        agencyId: lease.agencyId,
        leaseId: lease._id,
        tenantId: lease.tenantId,
        invoiceId: invoice?._id,
        kind: reminder.kind,
        channel,
        scheduledFor: reminder.scheduledFor,
        status: 'scheduled',
        message: reminder.message,
        createdAt: timestamp,
        updatedAt: timestamp,
      });

      created.push(reminderId);
    }

    if (created.length > 0) {
      await writeAudit(ctx, {
        actorUserId: user._id,
        agencyId: lease.agencyId,
        action: 'rent-reminder.schedule',
        entityType: 'lease',
        entityId: lease._id,
        metadata: { count: created.length },
      });
    }

    return { scheduled: created.length, reminderIds: created };
  },
});

/**
 * Send a scheduled reminder.
 *
 * The reminder is written to the tenant's notifications in the same
 * transaction, so a reminder that says it was sent really was.
 */
export const sendReminder = mutation({
  args: {
    reminderId: v.id('rentReminders'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const reminder = await ctx.db.get(args.reminderId);
    if (!reminder) {
      throw new ConvexError({ code: 'not-found', message: 'That reminder does not exist.' });
    }

    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, reminder.agencyId, 'invoice:manage');

    if (reminder.status === 'sent') {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'That reminder has already been sent.',
      });
    }

    const tenant = await ctx.db.get(reminder.tenantId);
    if (tenant?.userId) {
      await notify(ctx, {
        userId: tenant.userId,
        agencyId: reminder.agencyId,
        type: 'payment',
        title: 'Rent reminder',
        body: reminder.message,
        href: '/dashboard/rent',
      });
    }

    const timestamp = now();
    await ctx.db.patch(reminder._id, {
      status: 'sent',
      sentAt: timestamp,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: reminder.agencyId,
      action: 'rent-reminder.send',
      entityType: 'rentReminder',
      entityId: reminder._id,
      metadata: { kind: reminder.kind, channel: reminder.channel },
    });

    return { sent: true };
  },
});

/* -------------------------------------------------------------------------- */
/* Helpers                                                                      */
/* -------------------------------------------------------------------------- */

/** The `YYYY-MM` label for a timestamp. */
function periodKeyOf(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** The first millisecond of the month a `YYYY-MM` label names. */
function periodStartOf(periodKey: string): number {
  const [year, month] = periodKey.split('-').map((part) => Number.parseInt(part, 10));
  return Date.UTC(year ?? 1970, (month ?? 1) - 1, 1);
}

/** Kept for callers that want the payments as plain figures. */
export type { RentPayment };
