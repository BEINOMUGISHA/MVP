/**
 * The agent's workspace.
 *
 * Everything one agent sees about their own work: the listings they are
 * responsible for, the customers they are looking after, the enquiries that
 * have come in, their diary, the offers they are negotiating, the commission
 * they have earned and how they are performing against everybody else in the
 * agency.
 *
 * The rule here is narrower than the agency dashboard's. An agent may see
 * *their own* records in full, and may see how the rest of the agency is
 * doing in summary — never another agent's customer list, their commission
 * or their diary. That is why the summary is an aggregate and the detail is
 * filtered by the caller's own id before it leaves this file.
 */
import { ConvexError, v } from 'convex/values';

import {
  conversionRate,
  isWithin,
  percentageChange,
  sumBy,
  ugandaMonthWindow,
  type Conversion,
  type Trend,
} from '@webinfo-net/business-logic';

import { listMemberships, now, requireUser } from './lib/auth';
import { query } from './lib/types';

/* -------------------------------------------------------------------------- */
/* Shapes                                                                      */
/* -------------------------------------------------------------------------- */

/** A listing, as the agent sees it. */
export interface AgentProperty {
  id: string;
  title: string;
  status: string;
  availabilityStatus: string;
  transactionType: string;
  district: string;
  area?: string;
  rentAmount?: number;
  price?: number;
  currency: string;
  bedrooms: number;
  imageUrl?: string;
  inquiryCount: number;
  viewCount: number;
  publishedAt?: number;
  createdAt: number;
}

/** A customer, as the agent sees them. */
export interface AgentCustomer {
  id: string;
  fullName: string;
  email?: string;
  phone: string;
  type: string;
  stage?: string;
  budgetMin?: number;
  budgetMax?: number;
  currency?: string;
  kycStatus: string;
  inquiryCount: number;
  viewingCount: number;
  offerCount: number;
  lastActivityAt: number;
  createdAt: number;
}

/** An enquiry the agent has to answer. */
export interface AgentEnquiry {
  id: string;
  propertyId: string;
  propertyTitle: string;
  guestName: string;
  guestPhone: string;
  guestEmail?: string;
  message: string;
  contactPreference: string;
  isRead: boolean;
  isResolved: boolean;
  createdAt: number;
}

/** A viewing on the agent's diary. */
export interface AgentViewing {
  id: string;
  propertyId: string;
  propertyTitle: string;
  guestName: string;
  guestPhone: string;
  scheduledFor: number;
  slot: string;
  status: string;
  attended?: boolean;
  notes?: string;
  createdAt: number;
}

/** A task to follow up on. */
export interface AgentFollowUp {
  id: string;
  bookingId: string;
  propertyTitle: string;
  guestName: string;
  note: string;
  outcome?: string;
  status: string;
  dueAt?: number;
  createdAt: number;
}

/** An offer the agent is dealing with. */
export interface AgentOffer {
  id: string;
  propertyId: string;
  propertyTitle: string;
  customerName?: string;
  offeredBy: string;
  amount: number;
  currency: string;
  paymentPeriod?: string;
  status: string;
  conditions?: string;
  expiresAt?: number;
  createdAt: number;
}

/** A commission the agent has earned. */
export interface AgentCommission {
  id: string;
  propertyTitle?: string;
  type: string;
  basis: string;
  amount: number;
  currency: string;
  rate: number;
  status: string;
  dueDate?: number;
  paidAt?: number;
  createdAt: number;
}

/** How the agent is doing. */
export interface AgentPerformance {
  /** Listings the agent is responsible for. */
  properties: number;
  /** Enquiries the agent has been given. */
  enquiries: number;
  /** Enquiries nobody has closed. */
  openEnquiries: number;
  /** Viewings the agent is hosting this month. */
  viewingsThisMonth: number;
  /** Viewings the agent has completed. */
  completedViewings: number;
  /** Offers the agent has raised. */
  offers: number;
  /** Customers the agent is looking after. */
  customers: number;
  /** Commission earned this month. */
  commissionThisMonth: number;
  /** Commission earned ever. */
  commissionTotal: number;
  /** Commission waiting to be paid. */
  commissionPending: number;
  /** The share of enquiries that became a completed viewing. */
  conversionRate: Conversion;
  /** How the enquiry count moved against last month. */
  enquiryTrend: Trend;
  /** How the viewing count moved against last month. */
  viewingTrend: Trend;
  /** How the agent's share of the agency's viewings compares with the rest. */
  agencyShare: number;
}

/** Everything the agent's workspace shows. */
export interface AgentWorkspace {
  /** The agent's own account. */
  profile: {
    id: string;
    fullName: string;
    email: string;
    phone: string;
    avatarUrl?: string;
    title?: string;
    bio?: string;
    specialisations: string[];
    agencyId: string;
    agencyName: string;
    agencySlug: string;
    agencyVerified: boolean;
    agencyRole: string;
    scope: string;
    canManageListings: boolean;
    canManageTeam: boolean;
    isVerified: boolean;
    joinedAt: number;
  };
  /** The listings the agent is responsible for. */
  properties: AgentProperty[];
  /** The customers the agent is looking after. */
  customers: AgentCustomer[];
  /** The enquiries the agent has to answer. */
  enquiries: AgentEnquiry[];
  /** The viewing diary. */
  viewings: AgentViewing[];
  /** The follow-up tasks. */
  followUps: AgentFollowUp[];
  /** The offers being negotiated. */
  offers: AgentOffer[];
  /** The commission earned. */
  commissions: AgentCommission[];
  /** How the agent is doing. */
  performance: AgentPerformance;
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

/** The first image of a listing, if it has one. */
function firstImage(imageUrls: string[] | undefined): string | undefined {
  return imageUrls && imageUrls.length > 0 ? imageUrls[0] : undefined;
}

/* -------------------------------------------------------------------------- */
/* The workspace                                                               */
/* -------------------------------------------------------------------------- */

/**
 * The signed-in agent's workspace.
 *
 * The caller must hold a live membership somewhere; the workspace is built
 * from that membership and from nothing else.
 */
export const agentWorkspace = query({
  args: { token: v.optional(v.string()) },
  handler: async (ctx, args): Promise<AgentWorkspace> => {
    const user = await requireUser(ctx, args.token);

    const memberships = await listMemberships(ctx, user._id);
    const membership = memberships[0];

    if (!membership) {
      throw new ConvexError({
        code: 'forbidden',
        message: 'You do not belong to an agency.',
      });
    }

    const timestamp = now();
    const month = ugandaMonthWindow(timestamp);
    const previousMonth = ugandaMonthWindow(month.start - 1);

    const agency = await ctx.db.get(membership.agencyId);

    const profile = await ctx.db
      .query('agentProfiles')
      .withIndex('by_agency_user', (q) =>
        q.eq('agencyId', membership.agencyId).eq('userId', user._id),
      )
      .first();

    /* ------------------------------------------------------------------ */
    /* The listings                                                        */
    /* ------------------------------------------------------------------ */

    const allProperties = await ctx.db
      .query('properties')
      .withIndex('by_agency', (q) => q.eq('agencyId', membership.agencyId))
      .collect();

    const assignments = await ctx.db
      .query('propertyAssignments')
      .withIndex('by_agency_user', (q) =>
        q.eq('agencyId', membership.agencyId).eq('assigneeUserId', user._id),
      )
      .collect();

    const assignedPropertyIds = new Set(
      assignments
        .filter(
          (assignment) =>
            assignment.startsAt <= timestamp &&
            (!assignment.endsAt || assignment.endsAt > timestamp),
        )
        .map((assignment) => assignment.propertyId),
    );

    const properties: AgentProperty[] = allProperties
      .filter((property) => property.agentId === user._id || assignedPropertyIds.has(property._id))
      .filter((property) => !property.isArchived)
      .map((property) => ({
        id: property._id as string,
        title: property.title,
        status: property.status,
        availabilityStatus: property.availabilityStatus,
        transactionType: property.transactionType,
        district: property.district,
        area: property.area,
        rentAmount: property.rentAmount,
        price: property.price,
        currency: property.currency,
        bedrooms: property.bedrooms,
        imageUrl: firstImage(property.imageUrls),
        inquiryCount: property.inquiryCount,
        viewCount: property.viewCount,
        publishedAt: property.publishedAt,
        createdAt: property.createdAt,
      }))
      .sort((a, b) => b.createdAt - a.createdAt);

    const propertyTitles = new Map(
      allProperties.map((property) => [property._id as string, property.title]),
    );

    /* ------------------------------------------------------------------ */
    /* The customers                                                       */
    /* ------------------------------------------------------------------ */

    const allCustomers = await ctx.db
      .query('customers')
      .withIndex('by_agency', (q) => q.eq('agencyId', membership.agencyId))
      .collect();

    const enquiries = await ctx.db
      .query('inquiries')
      .withIndex('by_agency', (q) => q.eq('agencyId', membership.agencyId))
      .collect();

    const bookings = await ctx.db
      .query('viewingBookings')
      .withIndex('by_agency_scheduled', (q) =>
        q.eq('agencyId', membership.agencyId).gte('scheduledFor', previousMonth.start),
      )
      .collect();

    const offers = await ctx.db
      .query('offers')
      .withIndex('by_agency', (q) => q.eq('agencyId', membership.agencyId))
      .collect();

    const myEnquiries = enquiries.filter((enquiry) => enquiry.agentId === user._id);

    const myBookings = bookings.filter((booking) => booking.agentId === user._id);

    const myCustomers = allCustomers.filter(
      (customer) =>
        customer.assignedAgentId === user._id ||
        myEnquiries.some((enquiry) => enquiry.userId === customer.userId),
    );

    const customers: AgentCustomer[] = myCustomers
      .map((customer) => {
        const customerEnquiries = myEnquiries.filter(
          (enquiry) => enquiry.userId === customer.userId,
        );

        const customerBookings = myBookings.filter((booking) => booking.userId === customer.userId);

        const customerOffers = offers.filter((offer) => offer.customerId === customer._id);

        const activity = [
          customer.updatedAt,
          ...customerEnquiries.map((enquiry) => enquiry.createdAt),
          ...customerBookings.map((booking) => booking.createdAt),
          ...customerOffers.map((offer) => offer.createdAt),
        ];

        return {
          id: customer._id as string,
          fullName: customer.fullName,
          email: customer.email,
          phone: customer.phone,
          type: customer.type,
          stage: customer.stage,
          budgetMin: customer.budgetMin,
          budgetMax: customer.budgetMax,
          currency: customer.currency,
          kycStatus: customer.kycStatus,
          inquiryCount: customerEnquiries.length,
          viewingCount: customerBookings.length,
          offerCount: customerOffers.length,
          lastActivityAt: Math.max(...activity, customer.createdAt),
          createdAt: customer.createdAt,
        };
      })
      .sort((a, b) => b.lastActivityAt - a.lastActivityAt);

    /* ------------------------------------------------------------------ */
    /* The enquiries                                                       */
    /* ------------------------------------------------------------------ */

    const enquiryRows: AgentEnquiry[] = myEnquiries
      .map((enquiry) => ({
        id: enquiry._id as string,
        propertyId: enquiry.propertyId as string,
        propertyTitle: propertyTitles.get(enquiry.propertyId as string) ?? 'Unknown property',
        guestName: enquiry.guestName ?? enquiry.userId ?? 'Unknown guest',
        guestPhone: enquiry.guestPhone ?? '',
        guestEmail: enquiry.guestEmail,
        message: enquiry.message,
        contactPreference: enquiry.contactPreference,
        isRead: enquiry.isRead,
        isResolved: enquiry.isResolved,
        createdAt: enquiry.createdAt,
      }))
      .sort((a, b) => b.createdAt - a.createdAt);

    /* ------------------------------------------------------------------ */
    /* The diary                                                           */
    /* ------------------------------------------------------------------ */

    const viewingRows: AgentViewing[] = myBookings
      .map((booking) => ({
        id: booking._id as string,
        propertyId: booking.propertyId as string,
        propertyTitle: propertyTitles.get(booking.propertyId as string) ?? 'Unknown property',
        guestName: booking.guestName,
        guestPhone: booking.guestPhone,
        scheduledFor: booking.scheduledFor,
        slot: booking.slot,
        status: booking.status,
        attended: booking.attended,
        notes: booking.notes,
        createdAt: booking.createdAt,
      }))
      .sort((a, b) => a.scheduledFor - b.scheduledFor);

    /* ------------------------------------------------------------------ */
    /* The follow-up tasks                                                 */
    /* ------------------------------------------------------------------ */

    const followUps = await ctx.db
      .query('viewingFollowUps')
      .withIndex('by_agent', (q) => q.eq('agentId', user._id))
      .collect();

    const followUpRows: AgentFollowUp[] = followUps
      .map((followUp) => {
        const booking = bookings.find((entry) => entry._id === followUp.bookingId);

        return {
          id: followUp._id as string,
          bookingId: followUp.bookingId as string,
          propertyTitle: booking
            ? (propertyTitles.get(booking.propertyId as string) ?? 'Unknown property')
            : 'Unknown property',
          guestName: booking?.guestName ?? 'Unknown guest',
          note: followUp.note,
          outcome: followUp.outcome,
          status: followUp.status,
          dueAt: followUp.dueAt,
          createdAt: followUp.createdAt,
        };
      })
      .sort((a, b) => (a.dueAt ?? Number.MAX_SAFE_INTEGER) - (b.dueAt ?? Number.MAX_SAFE_INTEGER));

    /* ------------------------------------------------------------------ */
    /* The offers                                                          */
    /* ------------------------------------------------------------------ */

    // The customer names are resolved first, because the offer list is built
    // with a plain map and a promise inside it would never be awaited.
    const customerNames = new Map<string, string>();

    for (const offer of offers) {
      if (!offer.customerId || customerNames.has(offer.customerId)) continue;

      const customer = await ctx.db.get(offer.customerId);
      if (customer) customerNames.set(offer.customerId as string, customer.fullName);
    }

    const offerRows: AgentOffer[] = offers
      .filter(
        (offer) =>
          offer.respondedByUserId === user._id ||
          offer.userId === user._id ||
          properties.some((property) => property.id === (offer.propertyId as string)),
      )
      .map((offer) => ({
        id: offer._id as string,
        propertyId: offer.propertyId as string,
        propertyTitle: propertyTitles.get(offer.propertyId as string) ?? 'Unknown property',
        customerName: offer.customerId ? customerNames.get(offer.customerId as string) : undefined,
        offeredBy: offer.offeredBy,
        amount: offer.amount,
        currency: offer.currency,
        paymentPeriod: offer.paymentPeriod,
        status: offer.status,
        conditions: offer.conditions,
        expiresAt: offer.expiresAt,
        createdAt: offer.createdAt,
      }))
      .sort((a, b) => b.createdAt - a.createdAt);

    /* ------------------------------------------------------------------ */
    /* The commission                                                      */
    /* ------------------------------------------------------------------ */

    const allCommissions = await ctx.db
      .query('commissions')
      .withIndex('by_agency', (q) => q.eq('agencyId', membership.agencyId))
      .collect();

    const myCommissions = allCommissions.filter(
      (commission) => commission.agentId === user._id && commission.status !== 'cancelled',
    );

    const commissionRows: AgentCommission[] = myCommissions
      .map((commission) => ({
        id: commission._id as string,
        propertyTitle: commission.propertyId
          ? propertyTitles.get(commission.propertyId as string)
          : undefined,
        type: commission.type,
        basis: commission.basis,
        amount: commission.amount,
        currency: commission.currency,
        rate: commission.rate,
        status: commission.status,
        dueDate: commission.dueDate,
        paidAt: commission.paidAt,
        createdAt: commission.createdAt,
      }))
      .sort((a, b) => b.createdAt - a.createdAt);

    /* ------------------------------------------------------------------ */
    /* The performance                                                     */
    /* ------------------------------------------------------------------ */

    const monthBookings = myBookings.filter((booking) => isWithin(booking.scheduledFor, month));
    const previousBookings = myBookings.filter((booking) =>
      isWithin(booking.scheduledFor, previousMonth),
    );

    const completedBookings = myBookings.filter((booking) => booking.status === 'completed');

    const agencyCompleted = bookings.filter((booking) => booking.status === 'completed');
    const agencyShare = agencyCompleted.length
      ? Math.round((completedBookings.length / agencyCompleted.length) * 1000) / 10
      : 0;

    const performance: AgentPerformance = {
      properties: properties.length,
      enquiries: myEnquiries.length,
      openEnquiries: myEnquiries.filter((enquiry) => !enquiry.isResolved).length,
      viewingsThisMonth: monthBookings.length,
      completedViewings: completedBookings.length,
      offers: offerRows.length,
      customers: customers.length,
      commissionThisMonth: sumBy(
        myCommissions.filter((commission) => isWithin(commission.createdAt, month)),
        (commission) => commission.amount,
      ),
      commissionTotal: sumBy(myCommissions, (commission) => commission.amount),
      commissionPending: sumBy(
        myCommissions.filter(
          (commission) => commission.status === 'pending' || commission.status === 'approved',
        ),
        (commission) => commission.amount,
      ),
      conversionRate: conversionRate(completedBookings.length, myEnquiries.length),
      enquiryTrend: percentageChange(
        myEnquiries.filter((enquiry) => isWithin(enquiry.createdAt, month)).length,
        myEnquiries.filter((enquiry) => isWithin(enquiry.createdAt, previousMonth)).length,
      ),
      viewingTrend: percentageChange(monthBookings.length, previousBookings.length),
      agencyShare,
    };

    return {
      profile: {
        id: user._id as string,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        avatarUrl: user.avatarUrl,
        title: profile?.title,
        bio: profile?.bio,
        specialisations: profile?.specialisations ?? [],
        agencyId: membership.agencyId as string,
        agencyName: agency?.name ?? 'Unknown agency',
        agencySlug: agency?.slug ?? '',
        agencyVerified: agency?.isVerified ?? false,
        agencyRole: membership.agencyRole,
        scope: membership.scope,
        canManageListings: membership.canManageListings,
        canManageTeam: membership.canManageTeam,
        isVerified: user.isVerified,
        joinedAt: membership.joinedAt ?? 0,
      },
      properties,
      customers,
      enquiries: enquiryRows,
      viewings: viewingRows,
      followUps: followUpRows,
      offers: offerRows,
      commissions: commissionRows,
      performance,
    };
  },
});

/**
 * One agent's record, as their manager sees it.
 *
 * A manager may look at any agent in their own agency; an agent may look at
 * themselves. Nobody may look at an agent in another agency.
 */
export const getAgentPerformance = query({
  args: {
    agencyId: v.id('agencies'),
    userId: v.id('users'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const caller = await requireUser(ctx, args.token);

    const memberships = await listMemberships(ctx, caller._id);
    const membership = memberships.find((entry) => entry.agencyId === args.agencyId);

    if (!membership) {
      throw new ConvexError({
        code: 'forbidden',
        message: 'You are not authorised to access this agency.',
      });
    }

    const isSelf = caller._id === args.userId;

    if (!isSelf && !membership.canManageTeam && membership.agencyRole !== 'agency-manager') {
      throw new ConvexError({
        code: 'forbidden',
        message: 'You do not have permission to perform this action.',
      });
    }

    const subject = await ctx.db
      .query('agencyMemberships')
      .withIndex('by_user_agency', (q) => q.eq('userId', args.userId).eq('agencyId', args.agencyId))
      .first();

    if (!subject) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That person does not work for this agency.',
      });
    }

    const timestamp = now();
    const month = ugandaMonthWindow(timestamp);

    const properties = await ctx.db
      .query('properties')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const enquiries = await ctx.db
      .query('inquiries')
      .withIndex('by_agent', (q) => q.eq('agentId', args.userId))
      .collect();

    const bookings = await ctx.db
      .query('viewingBookings')
      .withIndex('by_agent', (q) => q.eq('agentId', args.userId))
      .collect();

    const customers = await ctx.db
      .query('customers')
      .withIndex('by_agency_agent', (q) =>
        q.eq('agencyId', args.agencyId).eq('assignedAgentId', args.userId),
      )
      .collect();

    const commissions = await ctx.db
      .query('commissions')
      .withIndex('by_agent', (q) => q.eq('agentId', args.userId))
      .collect();

    const member = await ctx.db.get(args.userId);

    const completed = bookings.filter((booking) => booking.status === 'completed');

    return {
      userId: args.userId as string,
      fullName: member?.fullName ?? 'Unknown',
      email: member?.email,
      phone: member?.phone,
      avatarUrl: member?.avatarUrl,
      agencyRole: subject.agencyRole,
      scope: subject.scope,
      isActive: subject.isActive,
      joinedAt: subject.joinedAt ?? 0,
      properties: properties.filter((property) => property.agentId === args.userId).length,
      enquiries: enquiries.length,
      openEnquiries: enquiries.filter((enquiry) => !enquiry.isResolved).length,
      viewings: bookings.length,
      viewingsThisMonth: bookings.filter((booking) => isWithin(booking.scheduledFor, month)).length,
      completedViewings: completed.length,
      customers: customers.length,
      commissions: commissions
        .filter((commission) => commission.status !== 'cancelled')
        .map((commission) => ({
          id: commission._id as string,
          amount: commission.amount,
          currency: commission.currency,
          type: commission.type,
          basis: commission.basis,
          rate: commission.rate,
          status: commission.status,
          dueDate: commission.dueDate,
          createdAt: commission.createdAt,
        })),
      commissionEarned: sumBy(
        commissions.filter((commission) => commission.status !== 'cancelled'),
        (commission) => commission.amount,
      ),
      commissionPending: sumBy(
        commissions.filter(
          (commission) => commission.status === 'pending' || commission.status === 'approved',
        ),
        (commission) => commission.amount,
      ),
      conversionRate: conversionRate(completed.length, enquiries.length),
    };
  },
});
