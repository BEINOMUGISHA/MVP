import { ConvexError, v } from 'convex/values';
import { MAX_IMAGE_BYTES } from '@webinfo-net/shared';

import { writeAudit } from './lib/audit';
import { isAssignedToProperty, now, requireAgencyAccess, requireUser } from './lib/auth';
import { notify } from './lib/notifications';
import { definedPatch } from './lib/patch';
import { tenantsForUser } from './lib/tenancy';
import { mutation, query, type Id, type MutationCtx } from './lib/types';

/**
 * Maintenance: the faults tenants report and the work the agency does about
 * them.
 *
 * A request moves from `open` to `in-progress` to `resolved`, and the cost of
 * the work is kept apart from the estimate. The difference between the two is
 * worth reporting: an agency that keeps underestimating repairs is a signal
 * about how the estimates are being set, and about how much the landlord
 * should be told to expect.
 */

/* -------------------------------------------------------------------------- */
/* Reading requests                                                             */
/* -------------------------------------------------------------------------- */

/**
 * The agency's maintenance requests.
 */
export const listMaintenanceRequests = query({
  args: {
    agencyId: v.id('agencies'),
    propertyId: v.optional(v.id('properties')),
    status: v.optional(v.string()),
    assignedToUserId: v.optional(v.id('users')),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const access = await requireAgencyAccess(ctx, user, args.agencyId, 'maintenance:manage');

    const requests = args.propertyId
      ? await ctx.db
          .query('maintenanceRequests')
          .withIndex('by_property', (q) => q.eq('propertyId', args.propertyId!))
          .collect()
      : await ctx.db
          .query('maintenanceRequests')
          .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
          .collect();

    const scoped = requests.filter(
      (request) =>
        request.agencyId === args.agencyId &&
        (!args.status || request.status === args.status) &&
        (!args.assignedToUserId || request.assignedToUserId === args.assignedToUserId),
    );

    if (access.membership?.scope !== 'assigned') {
      return scoped.sort((a, b) => b.createdAt - a.createdAt);
    }

    const allowed: Id<'maintenanceRequests'>[] = [];
    for (const request of scoped) {
      if (await isAssignedToProperty(ctx, user._id, request.propertyId)) allowed.push(request._id);
    }

    return scoped
      .filter((request) => allowed.includes(request._id))
      .sort((a, b) => b.createdAt - a.createdAt);
  },
});

/**
 * The requests the signed-in tenant has raised.
 *
 * A tenant sees their own requests and nobody else's.
 */
export const myMaintenanceRequests = query({
  args: { token: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const tenants = await tenantsForUser(ctx, user._id);
    const tenantIds = new Set(tenants.map((tenant) => tenant._id as string));

    const requests = await ctx.db.query('maintenanceRequests').collect();

    return requests
      .filter((request) => tenantIds.has(request.tenantId as string))
      .sort((a, b) => b.createdAt - a.createdAt);
  },
});

/**
 * One maintenance request.
 */
export const getMaintenanceRequest = query({
  args: {
    requestId: v.id('maintenanceRequests'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const request = await ctx.db.get(args.requestId);
    if (!request) {
      throw new ConvexError({ code: 'not-found', message: 'That request does not exist.' });
    }

    const user = await requireUser(ctx, args.token);

    // A tenant may see their own request; anybody else needs to be staff of
    // the agency that owns it.
    const tenant = await ctx.db.get(request.tenantId);
    if (!tenant || tenant.userId !== user._id) {
      await requireAgencyAccess(ctx, user, request.agencyId, 'maintenance:manage');
    }

    return request;
  },
});

/* -------------------------------------------------------------------------- */
/* Reporting                                                                    */
/* -------------------------------------------------------------------------- */

/** A tenant may only upload a fault photo for their own active property. */
async function requireTenantPhotoAccess(
  ctx: MutationCtx,
  token: string | undefined,
  propertyId: Id<'properties'>,
  tenantId: Id<'tenants'>,
) {
  const user = await requireUser(ctx, token);
  const tenant = await ctx.db.get(tenantId);
  const property = await ctx.db.get(propertyId);

  if (
    !tenant ||
    tenant.userId !== user._id ||
    tenant.propertyId !== propertyId ||
    !property ||
    property.agencyId !== tenant.agencyId
  ) {
    throw new ConvexError({
      code: 'forbidden',
      message: 'You can only attach photographs to a fault report for your own home.',
    });
  }

  return { user, tenant, property };
}

/** Issue a short lived Convex upload URL after checking the tenant and property. */
export const createTenantPhotoUploadUrl = mutation({
  args: {
    token: v.optional(v.string()),
    propertyId: v.id('properties'),
    tenantId: v.id('tenants'),
    contentType: v.string(),
    sizeBytes: v.number(),
  },
  handler: async (ctx, args) => {
    await requireTenantPhotoAccess(ctx, args.token, args.propertyId, args.tenantId);
    if (
      args.contentType !== 'image/webp' ||
      !Number.isSafeInteger(args.sizeBytes) ||
      args.sizeBytes < 1 ||
      args.sizeBytes > MAX_IMAGE_BYTES
    ) {
      throw new ConvexError({
        code: 'validation-failed',
        message: 'Fault photographs must be WebP images no larger than 2 MB.',
      });
    }

    return { uploadUrl: await ctx.storage.generateUploadUrl() };
  },
});

/** Resolve an uploaded tenant photo only after validating its actual storage metadata. */
export const registerTenantPhoto = mutation({
  args: {
    token: v.optional(v.string()),
    propertyId: v.id('properties'),
    tenantId: v.id('tenants'),
    storageId: v.id('_storage'),
  },
  handler: async (ctx, args) => {
    await requireTenantPhotoAccess(ctx, args.token, args.propertyId, args.tenantId);
    const metadata = await ctx.storage.getMetadata(args.storageId);
    if (
      !metadata ||
      metadata.contentType !== 'image/webp' ||
      metadata.size < 1 ||
      metadata.size > MAX_IMAGE_BYTES
    ) {
      throw new ConvexError({
        code: 'validation-failed',
        message: 'That fault photograph is not a valid WebP image under 2 MB.',
      });
    }

    const url = await ctx.storage.getUrl(args.storageId);
    if (!url) {
      throw new ConvexError({ code: 'not-found', message: 'That photograph is unavailable.' });
    }
    return { url };
  },
});

/**
 * Report a fault.
 *
 * A tenant reports the problem on their own property; staff may report on a
 * tenant's behalf, which is how a fault found during an inspection is
 * recorded.
 */
export const reportMaintenanceIssue = mutation({
  args: {
    agencyId: v.id('agencies'),
    propertyId: v.id('properties'),
    tenantId: v.id('tenants'),
    title: v.string(),
    description: v.string(),
    category: v.union(
      v.literal('plumbing'),
      v.literal('electrical'),
      v.literal('structural'),
      v.literal('appliance'),
      v.literal('pest-control'),
      v.literal('other'),
    ),
    priority: v.optional(
      v.union(v.literal('low'), v.literal('medium'), v.literal('high'), v.literal('urgent')),
    ),
    photoUrls: v.optional(v.array(v.string())),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const tenant = await ctx.db.get(args.tenantId);
    if (!tenant || tenant.agencyId !== args.agencyId) {
      throw new ConvexError({
        code: 'forbidden',
        message: 'That tenant does not belong to this agency.',
      });
    }

    const property = await ctx.db.get(args.propertyId);
    if (!property || property.agencyId !== args.agencyId) {
      throw new ConvexError({
        code: 'forbidden',
        message: 'That property does not belong to this agency.',
      });
    }

    // A tenant may only report a fault on their own home. Staff may report on
    // anybody's behalf.
    const isTheTenant = tenant.userId === user._id;

    if (!isTheTenant) {
      const access = await requireAgencyAccess(ctx, user, args.agencyId, 'maintenance:manage');
      if (access.membership?.scope === 'assigned') {
        const assigned = await isAssignedToProperty(ctx, user._id, property._id);
        if (!assigned) {
          throw new ConvexError({
            code: 'forbidden',
            message: 'You are not authorised to manage that property.',
          });
        }
      }
    } else if (tenant.propertyId !== args.propertyId) {
      throw new ConvexError({
        code: 'forbidden',
        message: 'You can only report a fault on your own property.',
      });
    }

    const timestamp = now();

    // The landlord is told about the fault, so that they hear it from the
    // agency rather than from the tenant.
    const ownership = await ctx.db
      .query('propertyOwnerships')
      .withIndex('by_property', (q) => q.eq('propertyId', args.propertyId))
      .collect();

    const landlordId =
      ownership.find((record) => record.isPrimary)?.landlordId ?? ownership[0]?.landlordId;

    const requestId = await ctx.db.insert('maintenanceRequests', {
      agencyId: args.agencyId,
      propertyId: args.propertyId,
      tenantId: args.tenantId,
      title: args.title.trim(),
      description: args.description.trim(),
      category: args.category,
      priority: args.priority ?? 'medium',
      status: 'open',
      photoUrls: args.photoUrls ?? [],
      reportedByUserId: isTheTenant ? user._id : undefined,
      landlordId,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'maintenance.report',
      entityType: 'maintenanceRequest',
      entityId: requestId,
      metadata: {
        propertyId: args.propertyId,
        category: args.category,
        priority: args.priority ?? 'medium',
      },
      severity: 'notice',
    });

    return requestId;
  },
});

/* -------------------------------------------------------------------------- */
/* Managing the work                                                            */
/* -------------------------------------------------------------------------- */

/**
 * Hand a job to somebody.
 *
 * The assignee is told, so that a request does not sit in a queue that
 * nobody is looking at.
 */
export const assignMaintenanceTask = mutation({
  args: {
    requestId: v.id('maintenanceRequests'),
    assignedToUserId: v.id('users'),
    priority: v.optional(
      v.union(v.literal('low'), v.literal('medium'), v.literal('high'), v.literal('urgent')),
    ),
    estimatedCost: v.optional(v.number()),
    scheduledFor: v.optional(v.number()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const request = await ctx.db.get(args.requestId);
    if (!request) {
      throw new ConvexError({ code: 'not-found', message: 'That request does not exist.' });
    }

    const user = await requireUser(ctx, args.token);
    const access = await requireAgencyAccess(ctx, user, request.agencyId, 'maintenance:manage');

    if (access.membership?.scope === 'assigned') {
      const assigned = await isAssignedToProperty(ctx, user._id, request.propertyId);
      if (!assigned) {
        throw new ConvexError({
          code: 'forbidden',
          message: 'You are not authorised to manage that property.',
        });
      }
    }

    // The assignee has to be somebody in the agency that owns the request.
    const membership = await ctx.db
      .query('agencyMemberships')
      .withIndex('by_user_agency', (q) =>
        q.eq('userId', args.assignedToUserId).eq('agencyId', request.agencyId),
      )
      .first();

    if (!membership || !membership.isActive) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'That person is not a member of this agency.',
      });
    }

    const timestamp = now();

    await ctx.db.patch(
      request._id,
      definedPatch({
        assignedToUserId: args.assignedToUserId,
        assignedAt: timestamp,
        priority: args.priority,
        estimatedCost: args.estimatedCost,
        scheduledFor: args.scheduledFor,
        status: request.status === 'open' ? 'in-progress' : request.status,
        updatedAt: timestamp,
      }),
    );

    await notify(ctx, {
      userId: args.assignedToUserId,
      agencyId: request.agencyId,
      type: 'maintenance',
      title: 'A maintenance job has been assigned to you',
      body: `${request.title} — ${request.description}`,
      href: '/dashboard/maintenance',
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: request.agencyId,
      action: 'maintenance.assign',
      entityType: 'maintenanceRequest',
      entityId: request._id,
      metadata: { assignedToUserId: args.assignedToUserId, priority: args.priority },
      severity: 'notice',
    });

    return { assigned: true };
  },
});

/**
 * Change the details of a request.
 *
 * The priority, the photographs and the estimate are all things that change
 * while the work is being arranged, and each of them is part of the record.
 */
export const updateMaintenanceRequest = mutation({
  args: {
    requestId: v.id('maintenanceRequests'),
    status: v.optional(
      v.union(
        v.literal('open'),
        v.literal('in-progress'),
        v.literal('resolved'),
        v.literal('cancelled'),
      ),
    ),
    priority: v.optional(
      v.union(v.literal('low'), v.literal('medium'), v.literal('high'), v.literal('urgent')),
    ),
    estimatedCost: v.optional(v.number()),
    actualCost: v.optional(v.number()),
    photoUrls: v.optional(v.array(v.string())),
    scheduledFor: v.optional(v.number()),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const request = await ctx.db.get(args.requestId);
    if (!request) {
      throw new ConvexError({ code: 'not-found', message: 'That request does not exist.' });
    }

    const user = await requireUser(ctx, args.token);
    const access = await requireAgencyAccess(ctx, user, request.agencyId, 'maintenance:manage');

    if (access.membership?.scope === 'assigned') {
      const assigned = await isAssignedToProperty(ctx, user._id, request.propertyId);
      if (!assigned) {
        throw new ConvexError({
          code: 'forbidden',
          message: 'You are not authorised to manage that property.',
        });
      }
    }

    const timestamp = now();

    // The patch changes only the fields it names: Convex removes a field that
    // is patched with `undefined`, so the details of the request must not be
    // dropped when only the priority is being changed.
    await ctx.db.patch(
      request._id,
      definedPatch({
        status: args.status,
        priority: args.priority,
        estimatedCost: args.estimatedCost,
        actualCost: args.actualCost,
        photoUrls: args.photoUrls,
        scheduledFor: args.scheduledFor,
        title: args.title?.trim(),
        description: args.description?.trim(),
        updatedAt: timestamp,
      }),
    );

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: request.agencyId,
      action: 'maintenance.update',
      entityType: 'maintenanceRequest',
      entityId: request._id,
      metadata: {
        status: args.status,
        priority: args.priority,
        estimatedCost: args.estimatedCost,
        actualCost: args.actualCost,
      },
    });

    return { updated: true };
  },
});

/**
 * Add photographs to a request.
 *
 * The photographs are kept beside the description so that whoever picks the
 * job up can see what they are dealing with.
 */
export const addMaintenancePhotos = mutation({
  args: {
    requestId: v.id('maintenanceRequests'),
    photoUrls: v.array(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const request = await ctx.db.get(args.requestId);
    if (!request) {
      throw new ConvexError({ code: 'not-found', message: 'That request does not exist.' });
    }

    const user = await requireUser(ctx, args.token);

    const tenant = await ctx.db.get(request.tenantId);
    const isTheTenant = tenant?.userId === user._id;

    if (!isTheTenant) {
      await requireAgencyAccess(ctx, user, request.agencyId, 'maintenance:manage');
    }

    const merged = [...request.photoUrls, ...args.photoUrls].slice(0, 20);

    await ctx.db.patch(request._id, { photoUrls: merged, updatedAt: now() });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: request.agencyId,
      action: 'maintenance.add-photos',
      entityType: 'maintenanceRequest',
      entityId: request._id,
      metadata: { count: args.photoUrls.length, total: merged.length },
    });

    return { photoUrls: merged };
  },
});

/**
 * Sign a job off.
 *
 * The work is finished when somebody says so: the cost is recorded, what was
 * done is written down, and the tenant is told that it is over.
 */
export const completeMaintenance = mutation({
  args: {
    requestId: v.id('maintenanceRequests'),
    actualCost: v.optional(v.number()),
    resolutionNotes: v.string(),
    photoUrls: v.optional(v.array(v.string())),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const request = await ctx.db.get(args.requestId);
    if (!request) {
      throw new ConvexError({ code: 'not-found', message: 'That request does not exist.' });
    }

    const user = await requireUser(ctx, args.token);
    const access = await requireAgencyAccess(ctx, user, request.agencyId, 'maintenance:manage');

    if (access.membership?.scope === 'assigned') {
      const assigned = await isAssignedToProperty(ctx, user._id, request.propertyId);
      if (!assigned) {
        throw new ConvexError({
          code: 'forbidden',
          message: 'You are not authorised to manage that property.',
        });
      }
    }

    if (request.status === 'cancelled') {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'That request has been cancelled.',
      });
    }

    const timestamp = now();

    await ctx.db.patch(request._id, {
      status: 'resolved',
      actualCost: args.actualCost,
      resolutionNotes: args.resolutionNotes.trim(),
      photoUrls: args.photoUrls
        ? [...request.photoUrls, ...args.photoUrls].slice(0, 20)
        : request.photoUrls,
      completedByUserId: user._id,
      completedAt: timestamp,
      resolvedAt: timestamp,
      updatedAt: timestamp,
    });

    // The tenant is told the work is done, and what it cost, so that they
    // are not left wondering.
    const tenant = await ctx.db.get(request.tenantId);
    if (tenant?.userId) {
      await notify(ctx, {
        userId: tenant.userId,
        agencyId: request.agencyId,
        type: 'maintenance',
        title: 'Your maintenance request is resolved',
        body:
          args.actualCost !== undefined
            ? `${request.title} has been fixed. The cost was UGX ${args.actualCost.toLocaleString('en-UG')}.`
            : `${request.title} has been fixed.`,
        href: '/dashboard/maintenance',
      });
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: request.agencyId,
      action: 'maintenance.complete',
      entityType: 'maintenanceRequest',
      entityId: request._id,
      metadata: { actualCost: args.actualCost, estimatedCost: request.estimatedCost },
      severity: 'notice',
    });

    return { completed: true };
  },
});

/**
 * Cancel a request.
 *
 * A cancelled request keeps its record: it is not the same thing as a fault
 * that was never reported.
 */
export const cancelMaintenance = mutation({
  args: {
    requestId: v.id('maintenanceRequests'),
    reason: v.string(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const request = await ctx.db.get(args.requestId);
    if (!request) {
      throw new ConvexError({ code: 'not-found', message: 'That request does not exist.' });
    }

    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, request.agencyId, 'maintenance:manage');

    const timestamp = now();

    await ctx.db.patch(request._id, {
      status: 'cancelled',
      resolutionNotes: args.reason.trim(),
      updatedAt: timestamp,
    });

    const tenant = await ctx.db.get(request.tenantId);
    if (tenant?.userId) {
      await notify(ctx, {
        userId: tenant.userId,
        agencyId: request.agencyId,
        type: 'maintenance',
        title: 'Your maintenance request was cancelled',
        body: `${request.title} — ${args.reason}`,
        href: '/dashboard/maintenance',
      });
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: request.agencyId,
      action: 'maintenance.cancel',
      entityType: 'maintenanceRequest',
      entityId: request._id,
      metadata: { reason: args.reason },
      severity: 'warning',
    });

    return { cancelled: true };
  },
});
