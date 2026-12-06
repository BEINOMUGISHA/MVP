/**
 * The agency's money, as a report.
 *
 * A report is a ledger, so every row says what the money was for, who paid it,
 * how much it was and whether it went through. The report is read-only and it
 * is scoped to one agency — the caller must hold `report:read` in the agency
 * that owns the rows.
 *
 * Two kinds of money come through the agency:
 *
 *  - **rent**, collected from a tenant on a managed lease, and
 *  - **viewing packages**, sold to a customer who wants to see a property.
 *
 * They are different products with different references, so they are kept as
 * separate categories in one ledger rather than as two reports the reader has
 * to add up themselves.
 */
import { v } from 'convex/values';

import { sumBy } from '@webinfo-net/business-logic';

import { now, requireAgencyAccess, requireUser } from './lib/auth';
import { query, type Id } from './lib/types';

/** One line of the report. */
export interface PaymentReportRow {
  /** A stable reference for the row, unique within the report. */
  id: string;
  /** The reference the payer was given, e.g. an invoice number. */
  reference: string;
  /** When the money arrived. */
  paidAt: number;
  /** What the money was for. */
  category: 'rent' | 'viewing-package';
  /** Who paid. */
  customerName: string;
  /** Which listing it was for, when it was for one. */
  propertyTitle?: string;
  /** Which member of the agency recorded it. */
  agentName?: string;
  /** How much. */
  amount: number;
  /** What it was in. */
  currency: string;
  /** How it was paid. */
  method: string;
  /** Where it got to. */
  status: string;
}

/** The totals that sit above the ledger. */
export interface PaymentReportSummary {
  /** Every row in the report. */
  count: number;
  /** Everything in the report. */
  total: number;
  /** The part that came from rent. */
  rentTotal: number;
  /** The part that came from viewing packages. */
  passTotal: number;
  /** The money that did not go through. */
  failedTotal: number;
  /** The money still waiting to be confirmed. */
  pendingTotal: number;
  /** The month the report covers, as `YYYY-MM`. */
  monthKey: string;
}

/** The filters the report may be narrowed by. */
export interface PaymentReportFilters {
  /** The month to report on, as `YYYY-MM`. Empty means everything. */
  month?: string;
  /** Only rows recorded by this member of the agency. */
  agentId?: string;
  /** Only rows of this kind. */
  category?: 'rent' | 'viewing-package';
  /** Only rows in this state. */
  status?: string;
  /** Only rows paid this way. */
  method?: string;
}

/** The report and its totals. */
export interface PaymentReport {
  summary: PaymentReportSummary;
  rows: PaymentReportRow[];
}

/**
 * The `YYYY-MM` a timestamp falls in, in Uganda time.
 */
function monthKeyOf(timestamp: number): string {
  const shifted = new Date(timestamp + 180 * 60_000);

  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}`;
}

/**
 * The agency's payment report.
 *
 * `filters` narrows the ledger. Nothing here is a stored total — the summary
 * is computed from the rows that are returned, so the totals can never
 * disagree with the ledger underneath them.
 */
export const agencyPaymentReport = query({
  args: {
    agencyId: v.id('agencies'),
    filters: v.optional(v.any()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<PaymentReport> => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'report:read');

    const filters = (args.filters ?? {}) as PaymentReportFilters;

    const timestamp = now();

    /* ------------------------------------------------------------------ */
    /* Rent                                                                */
    /* ------------------------------------------------------------------ */

    const payments = await ctx.db
      .query('payments')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const leases = await ctx.db
      .query('leases')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const properties = await ctx.db
      .query('properties')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const tenants = await ctx.db
      .query('tenants')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const propertyTitles = new Map(
      properties.map((property) => [property._id as string, property.title]),
    );

    const tenantNames = new Map(tenants.map((tenant) => [tenant._id as string, tenant.fullName]));

    const leaseProperties = new Map(
      leases.map((lease) => [lease._id as string, lease.propertyId as string]),
    );

    /* ------------------------------------------------------------------ */
    /* Viewing packages                                                    */
    /* ------------------------------------------------------------------ */

    const passPayments = await ctx.db
      .query('passPayments')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const packages = await ctx.db
      .query('viewingPackages')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const packageNames = new Map(packages.map((entry) => [entry._id as string, entry.name]));

    /* ------------------------------------------------------------------ */
    /* The names of the people involved                                    */
    /* ------------------------------------------------------------------ */

    const userIds = new Set<string>();

    for (const payment of payments) userIds.add(payment.recordedByUserId as string);
    for (const payment of passPayments) {
      if (payment.userId) userIds.add(payment.userId as string);
    }

    const userNames = new Map<string, string>();

    for (const userId of userIds) {
      const member = await ctx.db.get(userId as Id<'users'>);
      if (member) userNames.set(userId, member.fullName);
    }

    /* ------------------------------------------------------------------ */
    /* The ledger                                                          */
    /* ------------------------------------------------------------------ */

    const rows: PaymentReportRow[] = [];

    for (const payment of payments) {
      const propertyId = leaseProperties.get(payment.leaseId as string);

      rows.push({
        id: `rent:${payment._id}`,
        reference: payment.reference ?? `Rent · ${monthKeyOf(payment.createdAt)}`,
        paidAt: payment.createdAt,
        category: 'rent',
        customerName: tenantNames.get(payment.tenantId as string) ?? 'Unknown tenant',
        propertyTitle: propertyId ? propertyTitles.get(propertyId) : undefined,
        agentName: userNames.get(payment.recordedByUserId as string),
        amount: payment.amount,
        currency: 'UGX',
        method: payment.method,
        status: payment.status,
      });
    }

    for (const payment of passPayments) {
      rows.push({
        id: `pass:${payment._id}`,
        reference: payment.paymentReference,
        paidAt: payment.verifiedAt ?? payment.createdAt,
        category: 'viewing-package',
        customerName: payment.userId
          ? (userNames.get(payment.userId as string) ?? 'Unknown customer')
          : 'Unknown customer',
        propertyTitle: packageNames.get(payment.packageId as string),
        agentName: undefined,
        amount: payment.amount,
        currency: payment.currency,
        method: payment.method,
        status: payment.status,
      });
    }

    /* ------------------------------------------------------------------ */
    /* The filters                                                         */
    /* ------------------------------------------------------------------ */

    const search = filters.month
      ? (paidAt: number) => monthKeyOf(paidAt) === filters.month
      : () => true;

    const filtered = rows
      .filter((row) => search(row.paidAt))
      .filter((row) => !filters.category || row.category === filters.category)
      .filter((row) => !filters.status || row.status === filters.status)
      .filter((row) => !filters.method || row.method === filters.method)
      .sort((a, b) => b.paidAt - a.paidAt);

    /* ------------------------------------------------------------------ */
    /* The totals                                                          */
    /* ------------------------------------------------------------------ */

    const summary: PaymentReportSummary = {
      count: filtered.length,
      total: sumBy(filtered, (row) => row.amount),
      rentTotal: sumBy(
        filtered.filter((row) => row.category === 'rent'),
        (row) => row.amount,
      ),
      passTotal: sumBy(
        filtered.filter((row) => row.category === 'viewing-package'),
        (row) => row.amount,
      ),
      failedTotal: sumBy(
        filtered.filter((row) => row.status === 'failed'),
        (row) => row.amount,
      ),
      pendingTotal: sumBy(
        filtered.filter((row) => row.status === 'pending' || row.status === 'issued'),
        (row) => row.amount,
      ),
      monthKey: monthKeyOf(timestamp),
    };

    return { summary, rows: filtered };
  },
});
