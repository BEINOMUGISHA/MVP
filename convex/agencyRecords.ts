/**
 * The agency's records, as tables.
 *
 * The agency dashboard needs three lists that no other module assembles: the
 * whole inventory including drafts, the pipeline of leads, and the two joined
 * with the name of the person who owns each row.
 *
 * These are agency-wide views, so they need `report:read`. An agent who is
 * not allowed to read the agency's books sees their own work in
 * `agentWorkspace` instead, which never returns another member's rows.
 */
import { v } from 'convex/values';

import { now, requireAgencyAccess, requireUser } from './lib/auth';
import { query } from './lib/types';

/** One listing in the agency's inventory. */
export interface InventoryRow {
  id: string;
  title: string;
  reference?: string;
  status: string;
  verificationStatus: string;
  availabilityStatus: string;
  transactionType: string;
  propertyType: string;
  district: string;
  area?: string;
  rentAmount?: number;
  price?: number;
  currency: string;
  bedrooms: number;
  /** The member of the agency who looks after the listing. */
  agentName?: string;
  /** The first photograph of the listing. */
  imageUrl?: string;
  inquiryCount: number;
  viewCount: number;
  createdAt: number;
}

/** One lead in the agency's pipeline. */
export interface LeadRow {
  id: string;
  fullName: string;
  email?: string;
  phone: string;
  /** Whether this is a buyer, a tenant, a landlord or a seller. */
  type: string;
  /** The stage the lead has reached. */
  stage?: string;
  budgetMax?: number;
  currency?: string;
  kycStatus: string;
  /** The member of the agency who is handling the lead. */
  agentName?: string;
  /** Where the lead came from. */
  source: string;
  /** The listing the lead asked about. */
  propertyTitle?: string;
  /** What the lead said. */
  message?: string;
  /** Whether the lead has been answered. */
  status: string;
  /** Whether the lead became a customer record. */
  converted: boolean;
  createdAt: number;
}

/**
 * The agency's inventory.
 *
 * Drafts and archived listings are included — the inventory is what the agency
 * is working on, not what the public can see — and the caller must hold
 * `report:read` to see the whole thing.
 */
export const listInventory = query({
  args: {
    agencyId: v.id('agencies'),
    includeArchived: v.optional(v.boolean()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<InventoryRow[]> => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'report:read');

    const properties = await ctx.db
      .query('properties')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const agentNames = new Map<string, string>();

    for (const property of properties) {
      if (!property.agentId || agentNames.has(property.agentId)) continue;

      const agent = await ctx.db.get(property.agentId);
      if (agent) agentNames.set(property.agentId as string, agent.fullName);
    }

    return properties
      .filter((property) => args.includeArchived || !property.isArchived)
      .map((property) => ({
        id: property._id as string,
        title: property.title,
        reference: property.reference,
        status: property.status,
        verificationStatus: property.verificationStatus,
        availabilityStatus: property.availabilityStatus,
        transactionType: property.transactionType,
        propertyType: property.propertyType,
        district: property.district,
        area: property.area,
        rentAmount: property.rentAmount,
        price: property.price,
        currency: property.currency,
        bedrooms: property.bedrooms,
        agentName: property.agentId ? agentNames.get(property.agentId as string) : undefined,
        imageUrl:
          property.imageUrls && property.imageUrls.length > 0 ? property.imageUrls[0] : undefined,
        inquiryCount: property.inquiryCount,
        viewCount: property.viewCount,
        createdAt: property.createdAt,
      }))
      .sort((a, b) => b.createdAt - a.createdAt);
  },
});

/**
 * The agency's leads.
 *
 * A lead is an enquiry that has not yet become a customer record, or an
 * enquiry that has. Both are shown, because the pipeline is the story of how
 * an enquiry became a customer — and the agent who handled it is named on
 * every row.
 */
export const listLeads = query({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<LeadRow[]> => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'report:read');

    const enquiries = await ctx.db
      .query('inquiries')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const properties = await ctx.db
      .query('properties')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const customers = await ctx.db
      .query('customers')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const propertyTitles = new Map(
      properties.map((property) => [property._id as string, property.title]),
    );

    const agentNames = new Map<string, string>();
    const customerIds = new Set<string>();

    for (const customer of customers) {
      customerIds.add(customer._id as string);
    }

    for (const enquiry of enquiries) {
      if (!enquiry.agentId || agentNames.has(enquiry.agentId)) continue;

      const agent = await ctx.db.get(enquiry.agentId);
      if (agent) agentNames.set(enquiry.agentId as string, agent.fullName);
    }

    const customerAgentNames = new Map<string, string>();

    for (const customer of customers) {
      if (!customer.assignedAgentId) continue;

      const agent = await ctx.db.get(customer.assignedAgentId);
      if (agent) {
        customerAgentNames.set(customer._id as string, agent.fullName);
      }
    }

    const rows: LeadRow[] = [];

    for (const enquiry of enquiries) {
      const matchedCustomer = customers.find(
        (customer) => customer.userId && customer.userId === enquiry.userId,
      );

      rows.push({
        id: enquiry._id as string,
        fullName: enquiry.guestName ?? matchedCustomer?.fullName ?? 'Unknown guest',
        email: enquiry.guestEmail ?? matchedCustomer?.email,
        phone: enquiry.guestPhone ?? matchedCustomer?.phone ?? '',
        type: matchedCustomer?.type ?? 'buyer',
        stage: matchedCustomer?.stage,
        budgetMax: matchedCustomer?.budgetMax,
        currency: matchedCustomer?.currency,
        kycStatus: matchedCustomer?.kycStatus ?? 'unverified',
        agentName: enquiry.agentId ? agentNames.get(enquiry.agentId as string) : undefined,
        source: 'enquiry',
        propertyTitle: propertyTitles.get(enquiry.propertyId as string),
        message: enquiry.message,
        status: enquiry.isResolved ? 'resolved' : enquiry.isRead ? 'read' : 'new',
        converted: matchedCustomer ? customerIds.has(matchedCustomer._id as string) : false,
        createdAt: enquiry.createdAt,
      });
    }

    // A customer record that never came through an enquiry is still a lead the
    // agency is working.
    for (const customer of customers) {
      const hasEnquiry = enquiries.some(
        (enquiry) => customer.userId && enquiry.userId === customer.userId,
      );

      if (hasEnquiry) continue;

      rows.push({
        id: customer._id as string,
        fullName: customer.fullName,
        email: customer.email,
        phone: customer.phone,
        type: customer.type,
        stage: customer.stage,
        budgetMax: customer.budgetMax,
        currency: customer.currency,
        kycStatus: customer.kycStatus,
        agentName: customerAgentNames.get(customer._id as string),
        source: 'record',
        status: customer.isArchived ? 'archived' : 'active',
        converted: true,
        createdAt: customer.createdAt,
      });
    }

    return rows.sort((a, b) => b.createdAt - a.createdAt);
  },
});

/**
 * The agency's commission ledger, joined to the people and listings it names.
 *
 * `finance:listCommissions` returns the raw rows for anybody who may manage
 * commissions; this one adds the names, which is what a ledger on screen
 * needs to be readable.
 */
export const listCommissionLedger = query({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'commission:manage');

    const commissions = await ctx.db
      .query('commissions')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const properties = await ctx.db
      .query('properties')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const propertyTitles = new Map(
      properties.map((property) => [property._id as string, property.title]),
    );

    const agentNames = new Map<string, string>();

    for (const commission of commissions) {
      if (!commission.agentId || agentNames.has(commission.agentId)) continue;

      const agent = await ctx.db.get(commission.agentId);
      if (agent) agentNames.set(commission.agentId as string, agent.fullName);
    }

    const timestamp = now();

    return commissions
      .map((commission) => ({
        id: commission._id as string,
        propertyTitle: commission.propertyId
          ? propertyTitles.get(commission.propertyId as string)
          : undefined,
        agentName: commission.agentId ? agentNames.get(commission.agentId as string) : undefined,
        type: commission.type,
        basis: commission.basis,
        amount: commission.amount,
        currency: commission.currency,
        rate: commission.rate,
        status: commission.status,
        dueDate: commission.dueDate,
        paidAt: commission.paidAt,
        notes: commission.notes,
        overdue:
          commission.status !== 'paid' &&
          commission.status !== 'cancelled' &&
          commission.dueDate !== undefined &&
          commission.dueDate < timestamp,
        createdAt: commission.createdAt,
      }))
      .sort((a, b) => b.createdAt - a.createdAt);
  },
});
