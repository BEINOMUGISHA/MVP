import { ConvexError, v } from 'convex/values';

import {
  canSeeSensitiveData,
  hasAgencyPermission,
  redactCustomer,
  redactLandlord,
} from './lib/auth';
import { writeAudit } from './lib/audit';
import { now, requireAgencyAccess, requireAgencyWriteAccess, requireUser } from './lib/auth';
import { assertWithinLimit, requireCapability } from './lib/subscriptions';
import { mutation, query, type Id } from './lib/types';

/**
 * The agency's own record of the people it deals with — landlords, customers
 * and the assignment of staff to properties.
 *
 * Two rules run through this module:
 *
 *  1. **The owning agency only.** Every read is scoped to the agency that
 *     holds the record, and the caller must be a live member of that agency.
 *     A record is never returned because the caller knew its id.
 *  2. **Personal data is not public.** Identity numbers and bank details are
 *     removed for anybody who may not see them, and a customer always sees
 *     their own record in full.
 */

/* -------------------------------------------------------------------------- */
/* Landlords                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * The landlords the agency works with.
 *
 * The sensitive fields — the identity number, the tax number and the bank
 * details — are stripped for anybody who does not hold `landlord:manage`.
 */
export const listLandlords = query({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const access = await requireAgencyAccess(ctx, user, args.agencyId, 'landlord:manage');

    const landlords = await ctx.db
      .query('landlords')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const canSeeSensitive = canSeeSensitiveData(
      access,
      args.agencyId as string,
      undefined,
      user._id as string,
    );

    return landlords.map((landlord) => redactLandlord(landlord, canSeeSensitive));
  },
});

/**
 * One landlord.
 */
export const getLandlord = query({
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
    const access = await requireAgencyAccess(ctx, user, landlord.agencyId, 'landlord:manage');

    const canSeeSensitive = canSeeSensitiveData(
      access,
      landlord.agencyId as string,
      landlord.userId,
      user._id as string,
    );

    return redactLandlord(landlord, canSeeSensitive);
  },
});

/**
 * The landlord records linked to the signed-in account.
 *
 * A landlord is normally an agency's counterparty rather than a user of the
 * platform, and most have no account at all. When one does, the link is the
 * `userId` on the record — and this query finds it, so that the person can
 * see the properties they own without having to be a member of the agency.
 *
 * Only records whose `userId` is this account come back. A landlord record
 * belonging to somebody else is never returned, however its id was learned,
 * and the sensitive fields are the landlord's own, so they are kept.
 */
export const myLandlordRecords = query({
  args: { token: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const records = await ctx.db
      .query('landlords')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();

    const results = [];

    for (const record of records) {
      const agency = await ctx.db.get(record.agencyId);

      const ownerships = await ctx.db
        .query('propertyOwnerships')
        .withIndex('by_landlord', (q) => q.eq('landlordId', record._id))
        .collect();

      // An ownership that has ended is a sale. It is kept on the record, but
      // it is no longer a property the landlord holds.
      const held = ownerships.filter((ownership) => !ownership.endedOn);

      const properties = await Promise.all(
        held.map(async (ownership) => {
          const property = await ctx.db.get(ownership.propertyId);
          if (!property) return null;

          return {
            ownershipId: ownership._id,
            ownershipType: ownership.ownershipType,
            sharePercent: ownership.sharePercent,
            isPrimary: ownership.isPrimary,
            property: {
              id: property._id,
              title: property.title,
              slug: property.slug,
              address: property.address,
              district: property.district,
              area: property.area,
              city: property.city,
              status: property.status,
              imageUrl: property.imageUrls[0] ?? null,
              rentAmount: property.rentAmount,
              price: property.price,
              currency: property.currency,
            },
          };
        }),
      );

      results.push({
        landlord: {
          id: record._id,
          fullName: record.fullName,
          companyName: record.companyName,
          email: record.email,
          phone: record.phone,
          district: record.district,
          isVerified: record.isVerified,
        },
        agency: agency ? { id: agency._id, name: agency.name, slug: agency.slug } : null,
        properties: properties.filter(
          (entry): entry is NonNullable<typeof entry> => entry !== null,
        ),
      });
    }

    return results;
  },
});

/**
 * Record a landlord.
 */
export const createLandlord = mutation({
  args: {
    agencyId: v.id('agencies'),
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyWriteAccess(ctx, user, args.agencyId, 'landlord:manage');

    // Landlord management is a capability the plan buys: a Starter agency
    // keeps the landlords it has, but may not take on another one.
    await requireCapability(ctx, args.agencyId, 'landlord-management', 'Landlord management');
    await assertWithinLimit(ctx, args.agencyId, 'maxLandlords', 'landlord records');

    const input = args.input as {
      fullName: string;
      companyName?: string;
      email?: string;
      phone: string;
      alternativePhone?: string;
      nationalIdNumber?: string;
      tinNumber?: string;
      bankName?: string;
      bankAccountName?: string;
      bankAccountNumber?: string;
      physicalAddress?: string;
      district?: string;
      notes?: string;
      userId?: Id<'users'>;
    };

    const timestamp = now();

    const landlordId = await ctx.db.insert('landlords', {
      agencyId: args.agencyId,
      userId: input.userId,
      fullName: input.fullName,
      companyName: input.companyName,
      email: input.email,
      phone: input.phone,
      alternativePhone: input.alternativePhone,
      nationalIdNumber: input.nationalIdNumber,
      tinNumber: input.tinNumber,
      bankName: input.bankName,
      bankAccountName: input.bankAccountName,
      bankAccountNumber: input.bankAccountNumber,
      physicalAddress: input.physicalAddress,
      district: input.district as never,
      notes: input.notes,
      isVerified: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'landlord.create',
      entityType: 'landlord',
      entityId: landlordId,
      metadata: { fullName: input.fullName },
    });

    return landlordId;
  },
});

/**
 * Edit a landlord.
 */
export const updateLandlord = mutation({
  args: {
    landlordId: v.id('landlords'),
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const landlord = await ctx.db.get(args.landlordId);
    if (!landlord) {
      throw new ConvexError({ code: 'not-found', message: 'That landlord does not exist.' });
    }

    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, landlord.agencyId, 'landlord:manage');

    const input = args.input as Record<string, unknown>;

    const patch: Record<string, unknown> = { updatedAt: now() };
    for (const field of [
      'fullName',
      'companyName',
      'email',
      'phone',
      'alternativePhone',
      'nationalIdNumber',
      'tinNumber',
      'bankName',
      'bankAccountName',
      'bankAccountNumber',
      'physicalAddress',
      'notes',
      'isVerified',
    ]) {
      if (input[field] !== undefined) patch[field] = input[field];
    }

    await ctx.db.patch(landlord._id, patch);

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: landlord.agencyId,
      action: 'landlord.update',
      entityType: 'landlord',
      entityId: landlord._id,
      metadata: { fields: Object.keys(patch).filter((key) => key !== 'updatedAt') },
    });

    return { landlordId: landlord._id };
  },
});

/* -------------------------------------------------------------------------- */
/* Customers                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * The customers the agency is dealing with.
 */
export const listCustomers = query({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const access = await requireAgencyAccess(ctx, user, args.agencyId, 'customer:manage');

    const customers = await ctx.db
      .query('customers')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const canSeeSensitive = canSeeSensitiveData(
      access,
      args.agencyId as string,
      undefined,
      user._id as string,
    );

    return customers.map((customer) => redactCustomer(customer, canSeeSensitive));
  },
});

/**
 * One customer.
 *
 * A customer always sees their own record in full. Everybody else must be a
 * member of the agency that holds it.
 */
export const getCustomer = query({
  args: {
    customerId: v.id('customers'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const customer = await ctx.db.get(args.customerId);
    if (!customer) {
      throw new ConvexError({ code: 'not-found', message: 'That customer does not exist.' });
    }

    const user = await requireUser(ctx, args.token);

    // The customer's own record comes first: it is theirs, and it is not
    // governed by the agency's tenant boundary.
    if (customer.userId && customer.userId === user._id) {
      return customer;
    }

    const access = await requireAgencyAccess(ctx, user, customer.agencyId, 'customer:manage');

    const canSeeSensitive = canSeeSensitiveData(
      access,
      customer.agencyId as string,
      customer.userId,
      user._id as string,
    );

    return redactCustomer(customer, canSeeSensitive);
  },
});

/**
 * Record a customer.
 */
export const createCustomer = mutation({
  args: {
    agencyId: v.id('agencies'),
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyWriteAccess(ctx, user, args.agencyId, 'customer:manage');

    const input = args.input as {
      fullName: string;
      email?: string;
      phone: string;
      type: 'buyer' | 'tenant' | 'investor' | 'landlord';
      budgetMin?: number;
      budgetMax?: number;
      currency?: string;
      preferredDistricts?: string[];
      preferredPropertyTypes?: string[];
      requirements?: string;
      source?: string;
      assignedAgentId?: Id<'users'>;
      stage?: string;
      nationalIdNumber?: string;
      userId?: Id<'users'>;
    };

    const timestamp = now();

    const customerId = await ctx.db.insert('customers', {
      agencyId: args.agencyId,
      userId: input.userId,
      fullName: input.fullName,
      email: input.email,
      phone: input.phone,
      type: input.type,
      budgetMin: input.budgetMin,
      budgetMax: input.budgetMax,
      currency: input.currency as never,
      preferredDistricts: input.preferredDistricts as never,
      preferredPropertyTypes: input.preferredPropertyTypes as never,
      requirements: input.requirements,
      source: input.source,
      assignedAgentId: input.assignedAgentId,
      stage: input.stage,
      nationalIdNumber: input.nationalIdNumber,
      kycStatus: 'unverified',
      isArchived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'customer.create',
      entityType: 'customer',
      entityId: customerId,
      metadata: { type: input.type },
    });

    return customerId;
  },
});

/**
 * Edit a customer.
 */
export const updateCustomer = mutation({
  args: {
    customerId: v.id('customers'),
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const customer = await ctx.db.get(args.customerId);
    if (!customer) {
      throw new ConvexError({ code: 'not-found', message: 'That customer does not exist.' });
    }

    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, customer.agencyId, 'customer:manage');

    const input = args.input as Record<string, unknown>;

    const patch: Record<string, unknown> = { updatedAt: now() };
    for (const field of [
      'fullName',
      'email',
      'phone',
      'type',
      'budgetMin',
      'budgetMax',
      'requirements',
      'source',
      'assignedAgentId',
      'stage',
      'nationalIdNumber',
      'kycStatus',
      'isArchived',
    ]) {
      if (input[field] !== undefined) patch[field] = input[field];
    }

    await ctx.db.patch(customer._id, patch);

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: customer.agencyId,
      action: 'customer.update',
      entityType: 'customer',
      entityId: customer._id,
      metadata: { fields: Object.keys(patch).filter((key) => key !== 'updatedAt') },
    });

    return { customerId: customer._id };
  },
});

/* -------------------------------------------------------------------------- */
/* Property assignments                                                        */
/* -------------------------------------------------------------------------- */

/**
 * Hand a property to a member of staff.
 *
 * This is what gives a membership with `assigned` scope something to reach.
 */
export const assignProperty = mutation({
  args: {
    propertyId: v.id('properties'),
    assigneeUserId: v.id('users'),
    role: v.string(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new ConvexError({ code: 'not-found', message: 'That listing does not exist.' });
    }

    const user = await requireUser(ctx, args.token);
    await requireAgencyWriteAccess(ctx, user, property.agencyId, 'property:assign');

    // The person being given the property must belong to the same agency.
    const membership = await ctx.db
      .query('agencyMemberships')
      .withIndex('by_user_agency', (q) =>
        q.eq('userId', args.assigneeUserId).eq('agencyId', property.agencyId),
      )
      .first();

    if (!membership || !membership.isActive) {
      throw new ConvexError({
        code: 'forbidden',
        message: 'That person is not a member of this agency.',
      });
    }

    const timestamp = now();

    const assignmentId = await ctx.db.insert('propertyAssignments', {
      agencyId: property.agencyId,
      propertyId: property._id,
      assigneeUserId: args.assigneeUserId,
      role: args.role as never,
      assignedByUserId: user._id,
      startsAt: timestamp,
      isPrimary: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: property.agencyId,
      action: 'property.assign',
      entityType: 'propertyAssignment',
      entityId: assignmentId,
      targetUserId: args.assigneeUserId,
      metadata: { propertyId: property._id, role: args.role },
    });

    return assignmentId;
  },
});

/**
 * The staff responsible for a property.
 *:
 * Whoever may hand properties around sees the whole list. An assignee sees
 * their own assignments, which is wat they need to know what they are
 * responsible for.
 */
export const listAssignments = query({
  args: {
    propertyId: v.id('properties'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new ConvexError({ code: 'not-found', message: 'That listing does not exist.' });
    }

    const user = await requireUser(ctx, args.token);

    const canManage = await hasAgencyPermission(ctx, user, property.agencyId, 'property:assign');

    if (!canManage) {
      const own = await ctx.db
        .query('propertyAssignments')
        .withIndex('by_property_user', (q) =>
          q.eq('propertyId', property._id).eq('assigneeUserId', user._id),
        )
        .first();

      if (!own) {
        throw new ConvexError({
          code: 'forbidden',
          message: 'You are not authorised to view the assignments for that listing.',
        });
      }
    }

    const assignments = await ctx.db
      .query('propertyAssignments')
      .withIndex('by_property', (q) => q.eq('propertyId', property._id))
      .collect();

    return Promise.all(
      assignments.map(async (assignment) => {
        const assignee = await ctx.db.get(assignment.assigneeUserId);

        return {
          id: assignment._id as string,
          assigneeUserId: assignment.assigneeUserId as string,
          assigneeName: assignee?.fullName ?? 'Unknown',
          role: assignment.role,
          startsAt: assignment.startsAt,
          endsAt: assignment.endsAt,
          isPrimary: assignment.isPrimary,
        };
      }),
    );
  },
});

/**
 * Take a property back from a member of staff.
 */
export const removeAssignment = mutation({
  args: {
    assignmentId: v.id('propertyAssignments'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const assignment = await ctx.db.get(args.assignmentId);
    if (!assignment) {
      throw new ConvexError({ code: 'not-found', message: 'That assignment does not exist.' });
    }

    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, assignment.agencyId, 'property:assign');

    await ctx.db.delete(assignment._id);

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: assignment.agencyId,
      action: 'property.unassign',
      entityType: 'propertyAssignment',
      entityId: assignment._id,
      targetUserId: assignment.assigneeUserId,
      severity: 'notice',
    });

    return { removed: true };
  },
});
