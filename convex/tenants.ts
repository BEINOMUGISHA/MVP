import { ConvexError, v } from 'convex/values';

import { writeAudit } from './lib/audit';
import {
  isAssignedToProperty,
  now,
  requireAgencyAccess,
  requireRole,
  requireUser,
} from './lib/auth';
import { notify } from './lib/notifications';
import { definedPatch } from './lib/patch';
import { scheduleFor, tenantsForUser } from './lib/tenancy';
import { mutation, query, type Id } from './lib/types';

/**
 * Tenants: the people who rent, their profiles, and what they may see of
 * their own tenancy.
 *
 * A tenant is the agency's record of a person. It is not the person's
 * account — a tenant may rent without ever signing in — but when they do
 * sign in, the account is linked to the record so that they can see their
 * own lease, their own invoices and their own balance, and nothing else.
 */

/* -------------------------------------------------------------------------- */
/* The agency's tenant records                                                  */
/* -------------------------------------------------------------------------- */

/**
 * The agency's tenants.
 *
 * A membership scoped to assigned properties sees only the tenants of the
 * properties it has been given.
 */
export const listTenants = query({
  args: {
    agencyId: v.id('agencies'),
    propertyId: v.optional(v.id('properties')),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const access = await requireAgencyAccess(ctx, user, args.agencyId, 'tenant:manage');

    const tenants = args.propertyId
      ? await ctx.db
          .query('tenants')
          .withIndex('by_property', (q) => q.eq('propertyId', args.propertyId!))
          .collect()
      : await ctx.db
          .query('tenants')
          .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
          .collect();

    const scoped = tenants.filter((tenant) => tenant.agencyId === args.agencyId);

    if (access.membership?.scope !== 'assigned') {
      return scoped.sort((a, b) => a.fullName.localeCompare(b.fullName));
    }

    // An assigned membership only reaches the tenants of its own properties.
    const allowed: Id<'tenants'>[] = [];
    for (const tenant of scoped) {
      if (await isAssignedToProperty(ctx, user._id, tenant.propertyId)) allowed.push(tenant._id);
    }

    return scoped
      .filter((tenant) => allowed.includes(tenant._id))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  },
});

/**
 * One tenant's record.
 */
export const getTenant = query({
  args: {
    tenantId: v.id('tenants'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const tenant = await ctx.db.get(args.tenantId);
    if (!tenant) {
      throw new ConvexError({ code: 'not-found', message: 'That tenant does not exist.' });
    }

    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, tenant.agencyId, 'tenant:manage');

    return tenant;
  },
});

/**
 * Onboard a tenant.
 *
 * Onboarding is the moment the agency takes a person on: their details are
 * recorded, their identity is checked, and they are attached to the property
 * they are taking. The tenant starts in `onboarding` and becomes `active`
 * when their lease is signed.
 */
export const onboardTenant = mutation({
  args: {
    agencyId: v.id('agencies'),
    propertyId: v.id('properties'),
    fullName: v.string(),
    phone: v.string(),
    email: v.optional(v.string()),
    nationalIdNumber: v.optional(v.string()),
    occupation: v.optional(v.string()),
    emergencyContactName: v.optional(v.string()),
    emergencyContactPhone: v.optional(v.string()),
    notes: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const access = await requireAgencyAccess(ctx, user, args.agencyId, 'tenant:manage');

    const property = await ctx.db.get(args.propertyId);
    if (!property || property.agencyId !== args.agencyId) {
      throw new ConvexError({
        code: 'forbidden',
        message: 'That property does not belong to this agency.',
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

    // A person may hold only one tenancy with the agency at a time; a second
    // one is a second record for the same person, not a new tenant.
    const existing = await ctx.db
      .query('tenants')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const duplicate = existing.find(
      (tenant) =>
        tenant.fullName.trim().toLowerCase() === args.fullName.trim().toLowerCase() &&
        tenant.phone === args.phone &&
        tenant.status !== 'moved-out',
    );

    if (duplicate) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'That tenant is already on the agency’s books.',
      });
    }

    const timestamp = now();

    // When the tenant already has an account, it is linked to the record so
    // that they can see their own tenancy.
    let linkedUserId: Id<'users'> | undefined;
    if (args.email) {
      const candidates = await ctx.db
        .query('users')
        .withIndex('by_email', (q) => q.eq('email', args.email!))
        .collect();

      const account = candidates[0];
      if (account) linkedUserId = account._id;
    }

    const tenantId = await ctx.db.insert('tenants', {
      agencyId: args.agencyId,
      propertyId: args.propertyId,
      userId: linkedUserId,
      fullName: args.fullName.trim(),
      phone: args.phone,
      email: args.email,
      nationalIdNumber: args.nationalIdNumber,
      occupation: args.occupation,
      emergencyContactName: args.emergencyContactName,
      emergencyContactPhone: args.emergencyContactPhone,
      kycStatus: args.nationalIdNumber ? 'pending' : 'unverified',
      status: 'onboarding',
      notes: args.notes,
      onboardedAt: timestamp,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'tenant.onboard',
      entityType: 'tenant',
      entityId: tenantId,
      metadata: { propertyId: args.propertyId, fullName: args.fullName },
      severity: 'notice',
    });

    return tenantId;
  },
});

/**
 * Update a tenant's profile.
 */
export const updateTenant = mutation({
  args: {
    tenantId: v.id('tenants'),
    fullName: v.optional(v.string()),
    phone: v.optional(v.string()),
    email: v.optional(v.string()),
    occupation: v.optional(v.string()),
    emergencyContactName: v.optional(v.string()),
    emergencyContactPhone: v.optional(v.string()),
    nationalIdNumber: v.optional(v.string()),
    kycStatus: v.optional(
      v.union(v.literal('unverified'), v.literal('pending'), v.literal('verified')),
    ),
    status: v.optional(
      v.union(
        v.literal('onboarding'),
        v.literal('active'),
        v.literal('notice-given'),
        v.literal('moved-out'),
      ),
    ),
    notes: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const tenant = await ctx.db.get(args.tenantId);
    if (!tenant) {
      throw new ConvexError({ code: 'not-found', message: 'That tenant does not exist.' });
    }

    const user = await requireUser(ctx, args.token);
    const access = await requireAgencyAccess(ctx, user, tenant.agencyId, 'tenant:manage');

    if (access.membership?.scope === 'assigned') {
      const assigned = await isAssignedToProperty(ctx, user._id, tenant.propertyId);
      if (!assigned) {
        throw new ConvexError({
          code: 'forbidden',
          message: 'You are not authorised to manage that property.',
        });
      }
    }

    const timestamp = now();

    // Only the fields the caller named are changed: Convex removes a field
    // that is patched with `undefined`, so building the patch from the raw
    // arguments would wipe out everything that was left out.
    await ctx.db.patch(
      tenant._id,
      definedPatch({
        fullName: args.fullName?.trim(),
        phone: args.phone,
        email: args.email,
        occupation: args.occupation,
        emergencyContactName: args.emergencyContactName,
        emergencyContactPhone: args.emergencyContactPhone,
        nationalIdNumber: args.nationalIdNumber,
        kycStatus: args.kycStatus,
        status: args.status,
        notes: args.notes,
        updatedAt: timestamp,
      }),
    );

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: tenant.agencyId,
      action: 'tenant.update',
      entityType: 'tenant',
      entityId: tenant._id,
      metadata: { fields: Object.keys(args).filter((key) => key !== 'token') },
    });

    return { updated: true };
  },
});

/**
 * Tenants for a verified landlord to review.
 *
 * A landlord may only see tenants occupying properties they own. Their
 * landlord record must belong to their account and have been verified by the
 * platform super administrator.
 */
export const listLandlordTenants = query({
  args: { token: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireRole(user, ['landlord']);

    const landlordRecords = await ctx.db
      .query('landlords')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();

    const verifiedLandlords = landlordRecords.filter((landlord) => landlord.isVerified);
    if (verifiedLandlords.length === 0) return [];

    const ownedPropertyIds = new Set<Id<'properties'>>();
    for (const landlord of verifiedLandlords) {
      const ownerships = await ctx.db
        .query('propertyOwnerships')
        .withIndex('by_landlord', (q) => q.eq('landlordId', landlord._id))
        .collect();

      for (const ownership of ownerships) {
        if (!ownership.endedOn) ownedPropertyIds.add(ownership.propertyId);
      }
    }

    const tenants: Array<{
      id: string;
      agencyId: string;
      propertyId: string;
      fullName: string;
      phone: string;
      email?: string;
      nationalIdNumber?: string;
      kycStatus: 'unverified' | 'pending' | 'verified' | 'rejected';
      status: 'onboarding' | 'active' | 'notice-given' | 'moved-out';
      createdAt: number;
    }> = [];

    for (const propertyId of ownedPropertyIds) {
      const rows = await ctx.db
        .query('tenants')
        .withIndex('by_property', (q) => q.eq('propertyId', propertyId))
        .collect();

      for (const tenant of rows) {
        tenants.push({
          id: tenant._id as string,
          agencyId: tenant.agencyId as string,
          propertyId: tenant.propertyId as string,
          fullName: tenant.fullName,
          phone: tenant.phone,
          email: tenant.email,
          nationalIdNumber: tenant.nationalIdNumber,
          kycStatus: tenant.kycStatus,
          status: tenant.status,
          createdAt: tenant.createdAt,
        });
      }
    }

    return tenants.sort((a, b) => a.fullName.localeCompare(b.fullName));
  },
});

/**
 * Verify or unverify a tenant for a landlord-owned property.
 */
export const verifyLandlordTenant = mutation({
  args: {
    tenantId: v.id('tenants'),
    kycStatus: v.union(v.literal('pending'), v.literal('verified'), v.literal('unverified')),
    notes: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireRole(user, ['landlord']);

    const tenant = await ctx.db.get(args.tenantId);
    if (!tenant) {
      throw new ConvexError({ code: 'not-found', message: 'That tenant does not exist.' });
    }

    const landlordRecords = await ctx.db
      .query('landlords')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();

    let isOwner = false;
    for (const landlord of landlordRecords) {
      if (!landlord.isVerified) continue;

      const ownership = await ctx.db
        .query('propertyOwnerships')
        .withIndex('by_property_landlord', (q) =>
          q.eq('propertyId', tenant.propertyId).eq('landlordId', landlord._id),
        )
        .first();

      if (ownership && !ownership.endedOn) {
        isOwner = true;
        break;
      }
    }

    if (!isOwner) {
      throw new ConvexError({
        code: 'forbidden',
        message: 'You may only verify tenants for properties you own.',
      });
    }

    await ctx.db.patch(tenant._id, {
      kycStatus: args.kycStatus,
      notes: args.notes ?? tenant.notes,
      updatedAt: now(),
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: tenant.agencyId,
      action: `tenant.kyc.${args.kycStatus}`,
      entityType: 'tenant',
      entityId: tenant._id,
      metadata: { propertyId: tenant.propertyId, notes: args.notes },
      severity: 'notice',
    });

    return { tenantId: tenant._id as string, kycStatus: args.kycStatus };
  },
});

/* -------------------------------------------------------------------------- */
/* The tenant's own view                                                        */
/* -------------------------------------------------------------------------- */

/**
 * The signed-in tenant's own tenancy.
 *
 * A tenant sees their lease, the property they rent, who to contact, and
 * their own rent position — and nothing that belongs to anybody else.
 */
export const myTenancy = query({
  args: { token: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const tenants = await tenantsForUser(ctx, user._id);

    if (tenants.length === 0) return [];

    const results = [];

    for (const tenant of tenants) {
      const property = await ctx.db.get(tenant.propertyId);

      const leases = await ctx.db
        .query('leases')
        .withIndex('by_tenant', (q) => q.eq('tenantId', tenant._id))
        .collect();

      const current =
        leases.find((lease) => lease.status === 'active') ??
        leases.sort((a, b) => b.startDate - a.startDate)[0];

      const schedule = current ? await scheduleFor(ctx, current) : null;

      results.push({
        tenant,
        property: property
          ? {
              _id: property._id,
              title: property.title,
              address: property.address,
              area: property.area,
              district: property.district,
              city: property.city,
              agentId: property.agentId,
            }
          : null,
        lease: current ?? null,
        schedule,
      });
    }

    return results;
  },
});

/**
 * The renewals the signed-in tenant has been offered.
 *
 * A tenant sees the offers that are live on their own leases and nothing
 * else, so that they can accept or decline one without asking the agency to
 * do it for them.
 */
export const myRenewals = query({
  args: { token: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const tenants = await tenantsForUser(ctx, user._id);
    const tenantIds = new Set(tenants.map((tenant) => tenant._id as string));

    const renewals = await ctx.db.query('leaseRenewals').collect();

    return renewals
      .filter((renewal) => tenantIds.has(renewal.tenantId as string))
      .sort((a, b) => b.createdAt - a.createdAt);
  },
});

/**
 * The signed-in tenant's notifications.
 *
 * The tenant is told about rent, maintenance and their lease here.
 */
export const myNotifications = query({
  args: { token: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const notifications = await ctx.db
      .query('notifications')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();

    return notifications.sort((a, b) => b.createdAt - a.createdAt);
  },
});

/**
 * Mark the signed-in user's notifications as read.
 */
export const markNotificationsRead = mutation({
  args: {
    notificationIds: v.optional(v.array(v.id('notifications'))),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    if (args.notificationIds && args.notificationIds.length > 0) {
      for (const notificationId of args.notificationIds) {
        const notification = await ctx.db.get(notificationId);
        if (!notification || notification.userId !== user._id) continue;
        await ctx.db.patch(notificationId, { isRead: true });
      }
      return { updated: args.notificationIds.length };
    }

    const notifications = await ctx.db
      .query('notifications')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();

    let updated = 0;
    for (const notification of notifications) {
      if (notification.isRead) continue;
      await ctx.db.patch(notification._id, { isRead: true });
      updated += 1;
    }

    return { updated };
  },
});

/**
 * Tell the tenant something.
 *
 * The only way a member of staff reaches a tenant's inbox.
 */
export const notifyTenant = mutation({
  args: {
    tenantId: v.id('tenants'),
    title: v.string(),
    body: v.string(),
    href: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const tenant = await ctx.db.get(args.tenantId);
    if (!tenant) {
      throw new ConvexError({ code: 'not-found', message: 'That tenant does not exist.' });
    }

    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, tenant.agencyId, 'tenant:manage');

    if (!tenant.userId) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'That tenant does not have an account to notify.',
      });
    }

    await notify(ctx, {
      userId: tenant.userId,
      agencyId: tenant.agencyId,
      type: 'lease',
      title: args.title,
      body: args.body,
      href: args.href,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: tenant.agencyId,
      action: 'tenant.notify',
      entityType: 'tenant',
      entityId: tenant._id,
      metadata: { title: args.title },
    });

    return { notified: true };
  },
});
