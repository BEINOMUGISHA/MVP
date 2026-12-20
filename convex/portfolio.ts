import { ConvexError, v } from 'convex/values';

import { occupancyRate } from '@webinfo-net/business-logic';

import { writeAudit } from './lib/audit';
import { isAssignedToProperty, now, requireAgencyAccess, requireUser } from './lib/auth';
import { mutation, query, type Ctx, type Id } from './lib/types';

/**
 * The landlord side: who owns what, and what that ownership is earning.
 *
 * A landlord is the agency's counterparty. They own properties, the agency
 * lets them, and the rent collected is theirs less the agency's fee. This
 * module records who owns what and answers the question a landlord actually
 * has: *what is my property earning?*
 *
 * A landlord who has an account sees their own portfolio and nobody else's,
 * and what they see is money and occupancy — not the names of the tenants
 * living in their buildings.
 */

/* -------------------------------------------------------------------------- */
/* Registration                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Register as a landlord.
 *
 * This is the landlord's own route in: a person with an account signs up as a
 * landlord of an agency. The record is unverified until the agency checks it,
 * and the sensitive fields — the identity number, the bank details — are not
 * shown to anybody who may not manage landlords.
 */
export const registerLandlord = mutation({
  args: {
    agencyId: v.id('agencies'),
    fullName: v.string(),
    phone: v.string(),
    email: v.optional(v.string()),
    companyName: v.optional(v.string()),
    alternativePhone: v.optional(v.string()),
    nationalIdNumber: v.optional(v.string()),
    tinNumber: v.optional(v.string()),
    bankName: v.optional(v.string()),
    bankAccountName: v.optional(v.string()),
    bankAccountNumber: v.optional(v.string()),
    physicalAddress: v.optional(v.string()),
    district: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const agency = await ctx.db.get(args.agencyId);
    if (!agency || !agency.isActive) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That agency is not accepting landlords at the moment.',
      });
    }

    // One landlord record per account, per agency.
    const existing = await ctx.db
      .query('landlords')
      .withIndex('by_agency_user', (q) => q.eq('agencyId', args.agencyId).eq('userId', user._id))
      .first();

    if (existing) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'You are already registered as a landlord with this agency.',
      });
    }

    const timestamp = now();

    const landlordId = await ctx.db.insert('landlords', {
      agencyId: args.agencyId,
      userId: user._id,
      fullName: args.fullName.trim(),
      companyName: args.companyName,
      email: args.email,
      phone: args.phone,
      alternativePhone: args.alternativePhone,
      nationalIdNumber: args.nationalIdNumber,
      tinNumber: args.tinNumber,
      bankName: args.bankName,
      bankAccountName: args.bankAccountName,
      bankAccountNumber: args.bankAccountNumber,
      physicalAddress: args.physicalAddress,
      district: args.district as never,
      notes: undefined,
      isVerified: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'landlord.register',
      entityType: 'landlord',
      entityId: landlordId,
      metadata: { fullName: args.fullName },
      severity: 'notice',
    });

    return landlordId;
  },
});

/**
 * Record that a landlord owns a property.
 *
 * A landlord may own several properties and a property may be co-owned, so
 * this is a link rather than a column. The owner the rent is dealt with
 * through is marked as the primary one.
 */
export const recordPropertyOwnership = mutation({
  args: {
    propertyId: v.id('properties'),
    landlordId: v.id('landlords'),
    ownershipType: v.optional(
      v.union(
        v.literal('freehold'),
        v.literal('leasehold'),
        v.literal('rental'),
        v.literal('other'),
      ),
    ),
    sharePercent: v.optional(v.number()),
    isPrimary: v.optional(v.boolean()),
    acquiredOn: v.optional(v.number()),
    notes: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new ConvexError({ code: 'not-found', message: 'That property does not exist.' });
    }

    const landlord = await ctx.db.get(args.landlordId);
    if (!landlord) {
      throw new ConvexError({ code: 'not-found', message: 'That landlord does not exist.' });
    }

    const user = await requireUser(ctx, args.token);
    const access = await requireAgencyAccess(ctx, user, property.agencyId, 'landlord:manage');

    // The property and the landlord have to belong to the same agency, or
    // the link would point across the tenant boundary.
    if (landlord.agencyId !== property.agencyId) {
      throw new ConvexError({
        code: 'forbidden',
        message: 'That landlord does not belong to this agency.',
      });
    }

    if (access.membership?.scope === 'assigned') {
      const assigned = await isAssignedToProperty(ctx, user._id, property._id);
      if (!assigned) {
        throw new ConvexError({
          code: 'forbidden',
          message: 'You are not authorised to manage that property.',
        });
      }
    }

    const sharePercent = args.sharePercent ?? 100;
    if (sharePercent <= 0 || sharePercent > 100) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'The share must be more than zero and at most a hundred.',
      });
    }

    const timestamp = now();

    const existing = await ctx.db
      .query('propertyOwnerships')
      .withIndex('by_property_landlord', (q) =>
        q.eq('propertyId', args.propertyId).eq('landlordId', args.landlordId),
      )
      .first();

    let ownershipId: Id<'propertyOwnerships'>;

    if (existing) {
      ownershipId = existing._id;
      await ctx.db.patch(existing._id, {
        ownershipType: args.ownershipType ?? existing.ownershipType,
        sharePercent,
        isPrimary: args.isPrimary ?? existing.isPrimary,
        acquiredOn: args.acquiredOn ?? existing.acquiredOn,
        notes: args.notes ?? existing.notes,
        updatedAt: timestamp,
      });
    } else {
      ownershipId = await ctx.db.insert('propertyOwnerships', {
        agencyId: property.agencyId,
        propertyId: args.propertyId,
        landlordId: args.landlordId,
        ownershipType: args.ownershipType ?? 'freehold',
        sharePercent,
        isPrimary: args.isPrimary ?? false,
        acquiredOn: args.acquiredOn,
        notes: args.notes,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    }

    // There is only ever one primary owner of a property, so a new primary
    // owner demotes the one before it.
    if (args.isPrimary) {
      const others = await ctx.db
        .query('propertyOwnerships')
        .withIndex('by_property', (q) => q.eq('propertyId', args.propertyId))
        .collect();

      for (const other of others) {
        if (other._id === ownershipId || !other.isPrimary) continue;
        await ctx.db.patch(other._id, { isPrimary: false, updatedAt: timestamp });
      }
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: property.agencyId,
      action: 'property-ownership.record',
      entityType: 'propertyOwnership',
      entityId: ownershipId,
      metadata: { propertyId: args.propertyId, landlordId: args.landlordId, sharePercent },
      severity: 'notice',
    });

    return ownershipId;
  },
});

/**
 * The ownership records for a property.
 */
export const listPropertyOwnerships = query({
  args: {
    propertyId: v.id('properties'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new ConvexError({ code: 'not-found', message: 'That property does not exist.' });
    }

    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, property.agencyId, 'landlord:manage');

    const ownerships = await ctx.db
      .query('propertyOwnerships')
      .withIndex('by_property', (q) => q.eq('propertyId', args.propertyId))
      .collect();

    return ownerships.filter((ownership) => ownership.agencyId === property.agencyId);
  },
});

/**
 * The ownership records for a landlord.
 */
export const listLandlordOwnerships = query({
  args: {
    landlordId: v.id('landlords'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const landlord = await ctx.db.get(args.landlordId);
    if (!landlord) {
      throw new ConvexError({ code: 'not-found', message: 'That landlord does not exist.' });
    }

    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, landlord.agencyId, 'landlord:manage');

    const ownerships = await ctx.db
      .query('propertyOwnerships')
      .withIndex('by_landlord', (q) => q.eq('landlordId', args.landlordId))
      .collect();

    return ownerships.filter((ownership) => ownership.agencyId === landlord.agencyId);
  },
});

/* -------------------------------------------------------------------------- */
/* The portfolio                                                                */
/* -------------------------------------------------------------------------- */

/** What one property in a landlord's portfolio is doing. */
interface PortfolioProperty {
  propertyId: Id<'properties'>;
  title: string;
  address: string;
  area: string | null;
  district: string | null;
  imageUrl: string | null;
  /** The owner's share of the property. */
  sharePercent: number;
  isPrimary: boolean;
  /** Whether somebody is living in it now. */
  isOccupied: boolean;
  /** The rent the lease is charging. */
  rentAmount: number;
  /** The rent collected in the period the report covers. */
  income: number;
  /** The lease the property is on, when it has one. */
  leaseId: Id<'leases'> | null;
  leaseEndDate: number | null;
  /** The agent the property is listed with. */
  agentName: string | null;
  /** The person looking after the property for the agency. */
  managerName: string | null;
}

/**
 * Who looks after a property for the agency.
 *
 * The listing agent and the property manager are different people doing
 * different jobs — the agent brings the tenant in, the manager looks after
 * the property once they are in — and a landlord is entitled to know who to
 * speak to about which.
 */
async function propertyTeam(
  ctx: Ctx,
  property: { _id: Id<'properties'>; agentId?: Id<'users'> },
): Promise<{ agentName: string | null; managerName: string | null }> {
  const assignments = await ctx.db
    .query('propertyAssignments')
    .withIndex('by_property', (q) => q.eq('propertyId', property._id))
    .collect();

  const manager = assignments.find(
    (assignment) => assignment.role === 'property-manager' && assignment.isPrimary,
  );

  const agent = property.agentId ? await ctx.db.get(property.agentId) : null;
  const managerUser = manager ? await ctx.db.get(manager.assigneeUserId) : null;

  return {
    agentName: agent?.fullName ?? null,
    managerName: managerUser?.fullName ?? null,
  };
}

/**
 * The agency's view of a landlord's portfolio.
 *
 * Staff see the whole portfolio: the properties, whether they are let, and
 * what they collected.
 */
export const getLandlordPortfolio = query({
  args: {
    landlordId: v.id('landlords'),
    periodStart: v.optional(v.number()),
    periodEnd: v.optional(v.number()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const landlord = await ctx.db.get(args.landlordId);
    if (!landlord) {
      throw new ConvexError({ code: 'not-found', message: 'That landlord does not exist.' });
    }

    const user = await requireUser(ctx, args.token);
    const access = await requireAgencyAccess(ctx, user, landlord.agencyId, 'landlord:manage');

    const ownerships = await ctx.db
      .query('propertyOwnerships')
      .withIndex('by_landlord', (q) => q.eq('landlordId', args.landlordId))
      .collect();

    const scoped = ownerships.filter((ownership) => ownership.agencyId === landlord.agencyId);

    const properties: PortfolioProperty[] = [];
    let totalIncome = 0;

    for (const ownership of scoped) {
      const property = await ctx.db.get(ownership.propertyId);
      if (!property) continue;

      if (access.membership?.scope === 'assigned') {
        const assigned = await isAssignedToProperty(ctx, user._id, property._id);
        if (!assigned) continue;
      }

      const leases = await ctx.db
        .query('leases')
        .withIndex('by_property', (q) => q.eq('propertyId', property._id))
        .collect();

      const lease =
        leases.find((candidate) => candidate.status === 'active') ??
        leases.sort((a, b) => b.startDate - a.startDate)[0] ??
        null;

      const income = lease
        ? await incomeForLease(ctx, lease._id, args.periodStart, args.periodEnd)
        : 0;
      totalIncome += income;

      const team = await propertyTeam(ctx, property);

      properties.push({
        propertyId: property._id,
        title: property.title,
        address: property.address ?? '',
        area: property.area ?? null,
        district: property.district ?? null,
        imageUrl: property.imageUrls[0] ?? null,
        sharePercent: ownership.sharePercent,
        isPrimary: ownership.isPrimary,
        isOccupied: lease?.status === 'active',
        rentAmount: lease?.rentAmount ?? property.rentAmount ?? 0,
        income,
        leaseId: lease?._id ?? null,
        leaseEndDate: lease?.endDate ?? null,
        agentName: team.agentName,
        managerName: team.managerName,
      });
    }

    return {
      landlord: {
        _id: landlord._id,
        fullName: landlord.fullName,
        companyName: landlord.companyName,
        isVerified: landlord.isVerified,
      },
      properties,
      totalProperties: properties.length,
      occupiedProperties: properties.filter((property) => property.isOccupied).length,
      occupancyRate: occupancyRate(
        properties.filter((property) => property.isOccupied).length,
        properties.length,
      ),
      totalIncome,
    };
  },
});

/**
 * The signed-in landlord's own portfolio.
 *
 * A landlord sees what their properties are earning. They do not see the
 * tenants' names, their phone numbers or their identity documents — the
 * agency holds that, and the landlord's interest is in the rent.
 */
export const myPortfolio = query({
  args: {
    periodStart: v.optional(v.number()),
    periodEnd: v.optional(v.number()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const landlords = await ctx.db
      .query('landlords')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();

    const results = [];

    for (const landlord of landlords) {
      const ownerships = await ctx.db
        .query('propertyOwnerships')
        .withIndex('by_landlord', (q) => q.eq('landlordId', landlord._id))
        .collect();

      const properties: PortfolioProperty[] = [];
      let totalIncome = 0;

      for (const ownership of ownerships) {
        const property = await ctx.db.get(ownership.propertyId);
        if (!property) continue;

        const leases = await ctx.db
          .query('leases')
          .withIndex('by_property', (q) => q.eq('propertyId', property._id))
          .collect();

        const lease =
          leases.find((candidate) => candidate.status === 'active') ??
          leases.sort((a, b) => b.startDate - a.startDate)[0] ??
          null;

        const income = lease
          ? await incomeForLease(ctx, lease._id, args.periodStart, args.periodEnd)
          : 0;
        totalIncome += income;

        const team = await propertyTeam(ctx, property);

        properties.push({
          propertyId: property._id,
          title: property.title,
          address: property.address ?? '',
          area: property.area ?? null,
          district: property.district ?? null,
          imageUrl: property.imageUrls[0] ?? null,
          sharePercent: ownership.sharePercent,
          isPrimary: ownership.isPrimary,
          isOccupied: lease?.status === 'active',
          rentAmount: lease?.rentAmount ?? property.rentAmount ?? 0,
          income,
          leaseId: lease?._id ?? null,
          leaseEndDate: lease?.endDate ?? null,
          agentName: team.agentName,
          managerName: team.managerName,
        });
      }

      const statements = await ctx.db
        .query('landlordStatements')
        .withIndex('by_landlord', (q) => q.eq('landlordId', landlord._id))
        .collect();

      results.push({
        landlord: {
          _id: landlord._id,
          fullName: landlord.fullName,
          companyName: landlord.companyName,
          isVerified: landlord.isVerified,
        },
        properties,
        totalProperties: properties.length,
        occupiedProperties: properties.filter((property) => property.isOccupied).length,
        occupancyRate: occupancyRate(
          properties.filter((property) => property.isOccupied).length,
          properties.length,
        ),
        totalIncome,
        statements: statements
          .filter((statement) => statement.agencyId === landlord.agencyId)
          .sort((a, b) => b.periodStart - a.periodStart),
      });
    }

    return results;
  },
});

/**
 * The rent collected on a lease in a period.
 *
 * Only completed payments count: a pending payment is a promise and a failed
 * one never happened.
 */
async function incomeForLease(
  ctx: Ctx,
  leaseId: Id<'leases'>,
  periodStart?: number,
  periodEnd?: number,
): Promise<number> {
  const payments = await ctx.db
    .query('payments')
    .withIndex('by_lease', (q) => q.eq('leaseId', leaseId))
    .collect();

  const timestamp = now();

  return payments
    .filter((payment) => {
      if (payment.status !== 'completed') return false;
      if (payment.kind === 'deposit') return false;
      if (periodStart !== undefined && payment.createdAt < periodStart) return false;
      if (periodEnd !== undefined && payment.createdAt >= periodEnd) return false;
      return payment.createdAt <= timestamp;
    })
    .reduce((total, payment) => total + payment.amount, 0);
}
