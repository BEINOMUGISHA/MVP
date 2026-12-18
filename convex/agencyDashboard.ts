/**
 * The agency dashboard.
 *
 * One query answers "how is this agency doing" — the portfolio, the people,
 * the pipeline, the money and the conversion funnel — so the dashboard page
 * loads once and renders everything from a single round trip.
 *
 * Two rules govern everything in this file:
 *
 *  1. **The agency is the boundary.** Every read is scoped to the agency the
 *     caller belongs to, and the caller must hold `report:read` in it. A
 *     caller from another agency is refused before a single document is read.
 *  2. **The numbers are computed from the agency's own records.** Nothing here
 *     is a stored counter that could drift out of step with the documents it
 *     claims to summarise. Every figure is a count or a sum over rows the
 *     agency owns.
 */
import { v } from 'convex/values';

import { monthKey } from '@webinfo-net/shared';

import {
  conversionRate,
  isWithin,
  occupancyOf,
  percentageChange,
  sumBy,
  UGANDA_UTC_OFFSET_MINUTES,
  ugandaDayWindow,
  ugandaMonthWindow,
  ugandaTrailingDaysWindow,
  type Conversion,
  type Trend,
} from '@webinfo-net/business-logic';

import { now, requireAgencyAccess, requireUser } from './lib/auth';
import { requireCapability } from './lib/subscriptions';
import { query } from './lib/types';

/* -------------------------------------------------------------------------- */
/* Shapes                                                                      */
/* -------------------------------------------------------------------------- */

/** How the portfolio is divided up. */
export interface PropertySummary {
  /** Every listing the agency owns that is not archived. */
  total: number;
  /** Listings that can be occupied now or from a stated date. */
  available: number;
  /** Listings that are occupied or already let. */
  occupied: number;
  /** The share of the portfolio that is occupied. */
  occupancyRate: number;
  /** The share of the portfolio that is available. */
  availabilityRate: number;
  /** Listings that are live on the public site. */
  published: number;
  /** Listings still being written. */
  draft: number;
  /** Listings for sale. */
  forSale: number;
  /** Listings to rent. */
  forRent: number;
}

/** How many people the agency has and what they do. */
export interface AgentSummary {
  /** Every live member of the agency. */
  total: number;
  /** Members who have left or been deactivated. */
  inactive: number;
  /** Members who joined this month. */
  newThisMonth: number;
  /** How many members hold each role. */
  byRole: Record<string, number>;
}

/** How the pipeline is doing. */
export interface LeadSummary {
  /** Every customer record the agency holds. */
  total: number;
  /** Customers created in the last thirty days. */
  newLast30Days: number;
  /** Customers created this month. */
  newThisMonth: number;
  /** Customers created in the last seven days. */
  newThisWeek: number;
  /** Customers who are still in play. */
  active: number;
  /** How many customers there are of each kind. */
  byType: Record<string, number>;
  /** Every enquiry the agency has received. */
  enquiries: number;
  /** Enquiries nobody has closed yet. */
  openEnquiries: number;
  /** Enquiries that arrived this month. */
  newEnquiriesThisMonth: number;
}

/** How the viewing diary is doing. */
export interface ViewingSummary {
  /** Bookings scheduled for today. */
  today: number;
  /** Bookings scheduled in the last seven days. */
  thisWeek: number;
  /** Bookings scheduled this month. */
  thisMonth: number;
  /** Bookings that have happened. */
  completedThisMonth: number;
  /** Bookings that were cancelled. */
  cancelledThisMonth: number;
  /** Bookings that the customer did not attend. */
  noShowsThisMonth: number;
  /** How many of today's bookings are in each state. */
  todayByStatus: Record<string, number>;
}

/** How the agency's viewing products are selling. */
export interface PassSalesSummary {
  /** Packages sold and paid for, ever. */
  total: number;
  /** Packages sold and paid for this month. */
  thisMonth: number;
  /** The money taken this month. */
  revenueThisMonth: number;
  /** The money taken ever. */
  revenueTotal: number;
  /** Single viewing passes issued this month. */
  passesThisMonth: number;
}

/** The money the agency took in. */
export interface RevenueSummary {
  /** Everything the agency earned this month. */
  total: number;
  /** What the agency earned last month. */
  previousTotal: number;
  /** How the month's figure compares with last month's. */
  trend: Trend;
  /** The part of the month that came from viewing packages. */
  passSales: number;
  /** The part that came from rent collected on managed leases. */
  rentCollected: number;
  /** The part that came from commission on completed deals. */
  commissions: number;
  /** The money the agency still has to collect. */
  outstanding: number;
  /** How many invoices are overdue. */
  overdueInvoices: number;
  /** The arrears as a share of everything billed. */
  arrearsRate: number;
}

/** The commission ledger. */
export interface CommissionSummary {
  /** Commission earned but not yet approved or paid. */
  pendingAmount: number;
  /** How many commissions that is. */
  pendingCount: number;
  /** Commission approved but not yet paid. */
  approvedAmount: number;
  /** Commission paid out. */
  paidAmount: number;
  /** Commission forecast from deals still in progress. */
  projectedAmount: number;
  /** Every commission that has not been cancelled. */
  totalAmount: number;
  /** How many commissions there are in each state. */
  byStatus: Record<string, number>;
}

/** The conversion funnel. */
export interface ConversionSummary {
  /** Enquiries that became a completed viewing. */
  enquiryToViewing: Conversion;
  /** Completed viewings that became a submitted offer. */
  viewingToOffer: Conversion;
  /** Submitted offers that were accepted. */
  offerToAccepted: Conversion;
  /** Enquiries that became a customer record. */
  enquiryToCustomer: Conversion;
  /** Enquiries that ended in an accepted offer. */
  overall: Conversion;
}

/** One month of agency activity and collections. */
export interface MonthlyTrend {
  monthKey: string;
  enquiries: number;
  viewings: number;
  revenue: number;
}

/** Everything the agency dashboard shows. */
export interface AgencyOverview {
  /** The agency the figures belong to. */
  agency: {
    id: string;
    name: string;
    slug: string;
    isVerified: boolean;
    logoUrl?: string;
    primaryColour?: string;
    tagline?: string;
  };
  /** The portfolio. */
  properties: PropertySummary;
  /** The team. */
  agents: AgentSummary;
  /** The pipeline. */
  leads: LeadSummary;
  /** The viewing diary. */
  viewings: ViewingSummary;
  /** The viewing products. */
  passSales: PassSalesSummary;
  /** The money. */
  revenue: RevenueSummary;
  /** The commission ledger. */
  commissions: CommissionSummary;
  /** The funnel. */
  conversion: ConversionSummary;
  monthlyTrends: MonthlyTrend[];
  /** The period the figures describe. */
  period: {
    /** The month the revenue figures belong to, as `YYYY-MM`. */
    monthKey: string;
    /** The number of days the conversion figures cover. */
    conversionDays: number;
    /** The window the conversion figures cover. */
    conversionStart: number;
    /** The end of the conversion window. */
    conversionEnd: number;
  };
}

/** Six Kampala calendar months, ending with the month containing `timestamp`. */
function trailingMonthWindows(timestamp: number, count: number) {
  const shifted = new Date(timestamp + UGANDA_UTC_OFFSET_MINUTES * 60_000);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth();
  const offsetMs = UGANDA_UTC_OFFSET_MINUTES * 60_000;

  return Array.from({ length: count }, (_, index) => {
    const monthOffset = index - count + 1;
    const start = Date.UTC(year, month + monthOffset, 1) - offsetMs;
    const end = Date.UTC(year, month + monthOffset + 1, 1) - offsetMs;
    return { start, end, monthKey: monthKey(start) };
  });
}

/** One row of the agent performance table. */
export interface AgentPerformanceRow {
  userId: string;
  fullName: string;
  email?: string;
  phone?: string;
  avatarUrl?: string;
  agencyRole: string;
  scope: string;
  isActive: boolean;
  /** Listings the agent is responsible for. */
  properties: number;
  /** Enquiries the agent has been given. */
  enquiries: number;
  /** Viewings the agent is hosting. */
  viewings: number;
  /** Viewings the agent has hosted and completed. */
  completedViewings: number;
  /** Offers the agent has raised. */
  offers: number;
  /** Customers the agent is looking after. */
  customers: number;
  /** Commission earned by the agent. */
  commissionEarned: number;
  /** The share of the agent's enquiries that became viewings. */
  conversionRate: Conversion;
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

/** Count the items in each state, keyed by state. */
function countByStatus<T extends { status: string }>(items: readonly T[]): Record<string, number> {
  const counts: Record<string, number> = {};

  for (const item of items) {
    counts[item.status] = (counts[item.status] ?? 0) + 1;
  }

  return counts;
}

/* -------------------------------------------------------------------------- */
/* The overview                                                                */
/* -------------------------------------------------------------------------- */

/**
 * The agency dashboard, in one query.
 *
 * `conversionDays` sets the window the funnel is measured over — thirty days
 * by default, because a funnel measured over a single month is too short to
 * mean anything and one measured over a year is too long to act on.
 */
export const agencyOverview = query({
  args: {
    agencyId: v.id('agencies'),
    conversionDays: v.optional(v.number()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<AgencyOverview> => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'report:read');

    const timestamp = now();
    const conversionDays = Math.min(365, Math.max(1, args.conversionDays ?? 30));

    const today = ugandaDayWindow(timestamp);
    const month = ugandaMonthWindow(timestamp);
    const previousMonth = ugandaMonthWindow(month.start - 1);
    const week = ugandaTrailingDaysWindow(7, timestamp);
    const thirtyDays = ugandaTrailingDaysWindow(30, timestamp);
    const conversion = ugandaTrailingDaysWindow(conversionDays, timestamp);
    const monthlyWindows = trailingMonthWindows(timestamp, 6);

    const agency = await ctx.db.get(args.agencyId);

    /* ------------------------------------------------------------------ */
    /* The portfolio                                                       */
    /* ------------------------------------------------------------------ */

    const properties = await ctx.db
      .query('properties')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const liveProperties = properties.filter((property) => !property.isArchived);

    const availableProperties = liveProperties.filter(
      (property) =>
        property.availabilityStatus === 'available-now' ||
        property.availabilityStatus === 'available-from',
    );

    const occupiedProperties = liveProperties.filter(
      (property) =>
        property.availabilityStatus === 'occupied' || property.availabilityStatus === 'let-agreed',
    );

    const occupancy = occupancyOf(availableProperties.length, occupiedProperties.length);

    const propertySummary: PropertySummary = {
      total: liveProperties.length,
      available: occupancy.available,
      occupied: occupancy.occupied,
      occupancyRate: occupancy.occupancyRate,
      availabilityRate: occupancy.availabilityRate,
      published: liveProperties.filter((property) => property.status === 'published').length,
      draft: liveProperties.filter((property) => property.status === 'draft').length,
      forSale: liveProperties.filter((property) => property.transactionType === 'sale').length,
      forRent: liveProperties.filter(
        (property) => property.transactionType === 'rent' || property.transactionType === 'lease',
      ).length,
    };

    /* ------------------------------------------------------------------ */
    /* The team                                                            */
    /* ------------------------------------------------------------------ */

    const memberships = await ctx.db
      .query('agencyMemberships')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const activeMemberships = memberships.filter((membership) => membership.isActive);

    const byRole: Record<string, number> = {};
    for (const membership of activeMemberships) {
      byRole[membership.agencyRole] = (byRole[membership.agencyRole] ?? 0) + 1;
    }

    const agentSummary: AgentSummary = {
      total: activeMemberships.length,
      inactive: memberships.length - activeMemberships.length,
      newThisMonth: activeMemberships.filter((membership) =>
        membership.joinedAt ? isWithin(membership.joinedAt, month) : false,
      ).length,
      byRole,
    };

    /* ------------------------------------------------------------------ */
    /* The pipeline                                                        */
    /* ------------------------------------------------------------------ */

    const customers = await ctx.db
      .query('customers')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const customerTypes: Record<string, number> = {};
    for (const customer of customers) {
      customerTypes[customer.type] = (customerTypes[customer.type] ?? 0) + 1;
    }

    const enquiries = await ctx.db
      .query('inquiries')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const leadSummary: LeadSummary = {
      total: customers.length,
      newLast30Days: customers.filter((customer) => isWithin(customer.createdAt, thirtyDays))
        .length,
      newThisMonth: customers.filter((customer) => isWithin(customer.createdAt, month)).length,
      newThisWeek: customers.filter((customer) => isWithin(customer.createdAt, week)).length,
      active: customers.filter((customer) => !customer.isArchived).length,
      byType: customerTypes,
      enquiries: enquiries.length,
      openEnquiries: enquiries.filter((enquiry) => !enquiry.isResolved).length,
      newEnquiriesThisMonth: enquiries.filter((enquiry) => isWithin(enquiry.createdAt, month))
        .length,
    };

    /* ------------------------------------------------------------------ */
    /* The viewing diary                                                   */
    /* ------------------------------------------------------------------ */

    const bookings = await ctx.db
      .query('viewingBookings')
      .withIndex('by_agency_scheduled', (q) =>
        q
          .eq('agencyId', args.agencyId)
          .gte('scheduledFor', monthlyWindows[0]!.start)
          .lt('scheduledFor', month.end),
      )
      .collect();

    const todayBookings = bookings.filter((booking) => isWithin(booking.scheduledFor, today));

    const viewingSummary: ViewingSummary = {
      today: todayBookings.length,
      thisWeek: bookings.filter((booking) => isWithin(booking.scheduledFor, week)).length,
      thisMonth: bookings.length,
      completedThisMonth: bookings.filter((booking) => booking.status === 'completed').length,
      cancelledThisMonth: bookings.filter((booking) => booking.status === 'cancelled').length,
      noShowsThisMonth: bookings.filter((booking) => booking.status === 'no-show').length,
      todayByStatus: countByStatus(todayBookings),
    };

    /* ------------------------------------------------------------------ */
    /* The viewing products                                                */
    /* ------------------------------------------------------------------ */

    const passPayments = await ctx.db
      .query('passPayments')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const verifiedPayments = passPayments.filter((payment) => payment.status === 'verified');

    const passes = await ctx.db
      .query('viewingPasses')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const passSales: PassSalesSummary = {
      total: verifiedPayments.length,
      thisMonth: verifiedPayments.filter((payment) => isWithin(payment.createdAt, month)).length,
      revenueThisMonth: sumBy(
        verifiedPayments.filter((payment) => isWithin(payment.createdAt, month)),
        (payment) => payment.amount,
      ),
      revenueTotal: sumBy(verifiedPayments, (payment) => payment.amount),
      passesThisMonth: passes.filter((pass) => isWithin(pass.createdAt, month)).length,
    };

    /* ------------------------------------------------------------------ */
    /* The money                                                           */
    /* ------------------------------------------------------------------ */

    const payments = await ctx.db
      .query('payments')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const completedPayments = payments.filter((payment) => payment.status === 'completed');

    const rentCollectedThisMonth = sumBy(
      completedPayments.filter((payment) => isWithin(payment.createdAt, month)),
      (payment) => payment.amount,
    );

    const rentCollectedPreviousMonth = sumBy(
      completedPayments.filter((payment) => isWithin(payment.createdAt, previousMonth)),
      (payment) => payment.amount,
    );

    const commissions = await ctx.db
      .query('commissions')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const liveCommissions = commissions.filter((commission) => commission.status !== 'cancelled');

    const agencyCommissions = liveCommissions.filter((commission) => commission.type === 'agency');

    const commissionEarnedThisMonth = sumBy(
      agencyCommissions.filter((commission) => isWithin(commission.createdAt, month)),
      (commission) => commission.amount,
    );

    const commissionEarnedPreviousMonth = sumBy(
      agencyCommissions.filter((commission) => isWithin(commission.createdAt, previousMonth)),
      (commission) => commission.amount,
    );

    const revenueTotal =
      passSales.revenueThisMonth + rentCollectedThisMonth + commissionEarnedThisMonth;

    const previousTotal =
      sumBy(
        verifiedPayments.filter((payment) => isWithin(payment.createdAt, previousMonth)),
        (payment) => payment.amount,
      ) +
      rentCollectedPreviousMonth +
      commissionEarnedPreviousMonth;

    const invoices = await ctx.db
      .query('rentInvoices')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const outstandingInvoices = invoices.filter(
      (invoice) => invoice.status !== 'paid' && invoice.status !== 'void' && invoice.balance > 0,
    );

    const outstanding = sumBy(outstandingInvoices, (invoice) => invoice.balance);
    const billed = sumBy(
      invoices.filter((invoice) => invoice.status !== 'void'),
      (invoice) => invoice.amount,
    );

    const revenue: RevenueSummary = {
      total: revenueTotal,
      previousTotal: previousTotal,
      trend: percentageChange(revenueTotal, previousTotal),
      passSales: passSales.revenueThisMonth,
      rentCollected: rentCollectedThisMonth,
      commissions: commissionEarnedThisMonth,
      outstanding,
      overdueInvoices: invoices.filter((invoice) => invoice.status === 'overdue').length,
      arrearsRate: billed > 0 ? Math.round((outstanding / billed) * 1000) / 10 : 0,
    };

    /* ------------------------------------------------------------------ */
    /* The commission ledger                                               */
    /* ------------------------------------------------------------------ */

    const pendingCommissions = liveCommissions.filter(
      (commission) => commission.status === 'pending' || commission.status === 'approved',
    );

    const commissionSummary: CommissionSummary = {
      pendingAmount: sumBy(pendingCommissions, (commission) => commission.amount),
      pendingCount: pendingCommissions.length,
      approvedAmount: sumBy(
        liveCommissions.filter((commission) => commission.status === 'approved'),
        (commission) => commission.amount,
      ),
      paidAmount: sumBy(
        liveCommissions.filter((commission) => commission.status === 'paid'),
        (commission) => commission.amount,
      ),
      projectedAmount: sumBy(
        liveCommissions.filter((commission) => commission.status === 'projected'),
        (commission) => commission.amount,
      ),
      totalAmount: sumBy(liveCommissions, (commission) => commission.amount),
      byStatus: countByStatus(liveCommissions),
    };

    /* ------------------------------------------------------------------ */
    /* The funnel                                                          */
    /* ------------------------------------------------------------------ */

    const windowEnquiries = enquiries.filter((enquiry) => isWithin(enquiry.createdAt, conversion));
    const windowBookings = bookings.filter((booking) => isWithin(booking.createdAt, conversion));
    const windowCompletedBookings = windowBookings.filter(
      (booking) => booking.status === 'completed',
    );

    const offers = await ctx.db
      .query('offers')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const windowOffers = offers.filter((offer) => isWithin(offer.createdAt, conversion));
    const submittedOffers = windowOffers.filter(
      (offer) => offer.status !== 'draft' && offer.status !== 'withdrawn',
    );

    const windowCustomers = customers.filter((customer) =>
      isWithin(customer.createdAt, conversion),
    );

    const conversionSummary: ConversionSummary = {
      enquiryToViewing: conversionRate(windowCompletedBookings.length, windowEnquiries.length),
      viewingToOffer: conversionRate(submittedOffers.length, windowCompletedBookings.length),
      offerToAccepted: conversionRate(
        submittedOffers.filter((offer) => offer.status === 'accepted').length,
        submittedOffers.length,
      ),
      enquiryToCustomer: conversionRate(windowCustomers.length, windowEnquiries.length),
      overall: conversionRate(
        submittedOffers.filter((offer) => offer.status === 'accepted').length,
        windowEnquiries.length,
      ),
    };

    const monthlyTrends: MonthlyTrend[] = monthlyWindows.map((window) => {
      const monthPassPayments = verifiedPayments.filter((payment) =>
        isWithin(payment.createdAt, window),
      );
      const monthRentPayments = completedPayments.filter((payment) =>
        isWithin(payment.createdAt, window),
      );
      const monthAgencyCommissions = agencyCommissions.filter((commission) =>
        isWithin(commission.createdAt, window),
      );

      return {
        monthKey: window.monthKey,
        enquiries: enquiries.filter((enquiry) => isWithin(enquiry.createdAt, window)).length,
        viewings: bookings.filter((booking) => isWithin(booking.scheduledFor, window)).length,
        revenue:
          sumBy(monthPassPayments, (payment) => payment.amount) +
          sumBy(monthRentPayments, (payment) => payment.amount) +
          sumBy(monthAgencyCommissions, (commission) => commission.amount),
      };
    });

    return {
      agency: {
        id: args.agencyId as string,
        name: agency?.name ?? 'Your agency',
        slug: agency?.slug ?? '',
        isVerified: agency?.isVerified ?? false,
        logoUrl: agency?.logoUrl,
        primaryColour: agency?.primaryColour,
        tagline: agency?.tagline,
      },
      properties: propertySummary,
      agents: agentSummary,
      leads: leadSummary,
      viewings: viewingSummary,
      passSales,
      revenue,
      commissions: commissionSummary,
      conversion: conversionSummary,
      monthlyTrends,
      period: {
        monthKey: monthKey(timestamp),
        conversionDays,
        conversionStart: conversion.start,
        conversionEnd: conversion.end,
      },
    };
  },
});

/* -------------------------------------------------------------------------- */
/* Agent performance                                                            */
/* -------------------------------------------------------------------------- */

/**
 * How each member of the agency is doing.
 *
 * The table is what an agency owner looks at when deciding who needs help and
 * who needs more listings.
 */
export const agentPerformance = query({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<AgentPerformanceRow[]> => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'report:read');

    // Comparing agents against each other is the advanced part of the
    // reporting, and the plan says whether the agency has it.
    await requireCapability(ctx, args.agencyId, 'advanced-analytics', 'Advanced analytics');

    const timestamp = now();
    const month = ugandaMonthWindow(timestamp);

    const memberships = await ctx.db
      .query('agencyMemberships')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const properties = await ctx.db
      .query('properties')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const enquiries = await ctx.db
      .query('inquiries')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const bookings = await ctx.db
      .query('viewingBookings')
      .withIndex('by_agency_scheduled', (q) =>
        q.eq('agencyId', args.agencyId).gte('scheduledFor', month.start),
      )
      .collect();

    const offers = await ctx.db
      .query('offers')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const customers = await ctx.db
      .query('customers')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const commissions = await ctx.db
      .query('commissions')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const rows: AgentPerformanceRow[] = [];

    for (const membership of memberships) {
      const member = await ctx.db.get(membership.userId);

      const agentEnquiries = enquiries.filter((enquiry) => enquiry.agentId === membership.userId);
      const agentBookings = bookings.filter((booking) => booking.agentId === membership.userId);
      const completedBookings = agentBookings.filter((booking) => booking.status === 'completed');

      const agentOffers = offers.filter(
        (offer) =>
          offer.respondedByUserId === membership.userId || offer.userId === membership.userId,
      );

      const agentCommissions = commissions.filter(
        (commission) =>
          commission.agentId === membership.userId && commission.status !== 'cancelled',
      );

      rows.push({
        userId: membership.userId as string,
        fullName: member?.fullName ?? 'Unknown',
        email: member?.email,
        phone: member?.phone,
        avatarUrl: member?.avatarUrl,
        agencyRole: membership.agencyRole,
        scope: membership.scope,
        isActive: membership.isActive,
        properties: properties.filter((property) => property.agentId === membership.userId).length,
        enquiries: agentEnquiries.length,
        viewings: agentBookings.length,
        completedViewings: completedBookings.length,
        offers: agentOffers.length,
        customers: customers.filter((customer) => customer.assignedAgentId === membership.userId)
          .length,
        commissionEarned: sumBy(agentCommissions, (commission) => commission.amount),
        conversionRate: conversionRate(completedBookings.length, agentEnquiries.length),
      });
    }

    return rows.sort(
      (a, b) => b.completedViewings - a.completedViewings || a.fullName.localeCompare(b.fullName),
    );
  },
});
