import { ConvexError, v } from 'convex/values';

import { viewingPackageInputSchema, viewingPackagePatchSchema } from '@webinfo-net/validation';

import { writeAudit } from './lib/audit';
import { now, requireAgencyAccess, requirePlatformPermission, requireUser } from './lib/auth';
import { mutation, query, asId, type Doc, type Id } from './lib/types';

/**
 * The package catalogue.
 *
 * A package is what an agency — or the platform — puts on sale: how much it
 * costs, how many viewing credits it grants, how long they last, which
 * agencies and which listings they reach, and the three policies that govern
 * what happens when a customer cancels, reschedules or asks for their money
 * back.
 *
 * Every one of those is administrator-configured and stored on the package.
 * Nothing here is derived from the package's kind: a package called
 * "Five-property pass" may be sold with any number of credits at any price,
 * because the label and the terms are separate things.
 */
type PackageDoc = Doc<'viewingPackages'>;

/* -------------------------------------------------------------------------- */
/* Presentation                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * The public shape of a package.
 *
 * Both the catalogue and the administrator's screen read the same shape, so
 * what a customer sees and what an administrator edits cannot drift apart.
 */
function presentPackage(pkg: PackageDoc) {
  return {
    id: pkg._id as string,
    agencyId: pkg.agencyId as string,
    packageType: pkg.packageType,
    scope: pkg.scope,
    name: pkg.name,
    description: pkg.description,
    price: pkg.price,
    currency: pkg.currency,
    credits: pkg.credits,
    validityDays: pkg.validityDays,
    participatingAgencyIds: (pkg.participatingAgencyIds ?? []).map((id) => id as string),
    eligiblePropertyIds: (pkg.eligiblePropertyIds ?? []).map((id) => id as string),
    cancellationPolicy: pkg.cancellationPolicy,
    reschedulingPolicy: pkg.reschedulingPolicy,
    refundPolicy: pkg.refundPolicy,
    promoLabel: pkg.promoLabel,
    isActive: pkg.isActive,
    isPublished: pkg.isPublished,
    createdAt: pkg.createdAt,
    updatedAt: pkg.updatedAt,
  };
}

/* -------------------------------------------------------------------------- */
/* Catalogue                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * The packages on sale across the platform.
 *
 * Only published, active packages appear. This is the list a customer sees
 * before they pay, so it carries the policies and the scope — the customer
 * buys a package knowing which listings it reaches and what happens if they
 * change their mind.
 */
export const listCatalogue = query({
  args: {
    /** Narrows the catalogue to one agency's own packages. */
    agencyId: v.optional(v.id('agencies')),
  },
  handler: async (ctx, args) => {
    const packages = args.agencyId
      ? await ctx.db
          .query('viewingPackages')
          .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId!))
          .collect()
      : await ctx.db.query('viewingPackages').collect();

    return packages
      .filter((pkg) => pkg.isActive && pkg.isPublished)
      .sort((a, b) => a.price - b.price || a.name.localeCompare(b.name))
      .map(presentPackage);
  },
});

/**
 * Read one package.
 *
 * An unpublished package is still readable by the agency that owns it, so an
 * administrator can preview the card before publishing it.
 */
export const getPackage = query({
  args: {
    packageId: v.id('viewingPackages'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const pkg = await ctx.db.get(args.packageId);
    if (!pkg) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That viewing pass does not exist.',
      });
    }

    if (pkg.isActive && pkg.isPublished) return presentPackage(pkg);

    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, pkg.agencyId, 'viewing:manage');

    return presentPackage(pkg);
  },
});

/* -------------------------------------------------------------------------- */
/* Administration                                                                */
/* -------------------------------------------------------------------------- */

/**
 * Every package an agency sells, including the ones it has taken off sale.
 *
 * This is the administrator's list: it is scoped to the tenant and it shows
 * the draft and retired packages as well as the live ones.
 */
export const listPackages = query({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'viewing:manage');

    const packages = await ctx.db
      .query('viewingPackages')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    return Promise.all(
      packages
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map(async (pkg) => {
          const sold = await ctx.db
            .query('passEntitlements')
            .withIndex('by_package', (q) => q.eq('packageId', pkg._id))
            .collect();

          return {
            ...presentPackage(pkg),
            /** How many passes this package has sold, for the administrator's list. */
            soldCount: sold.length,
            /** How many credits those passes are worth in total. */
            creditsSold: sold.reduce((sum, entitlement) => sum + entitlement.creditsTotal, 0),
          };
        }),
    );
  },
});

/**
 * Put a package on sale.
 *
 * The administrator may configure everything about the offer: the name, the
 * price, the number of credits, the validity period, the agencies and
 * listings it reaches, and the cancellation, rescheduling and refund policies.
 */
export const createPackage = mutation({
  args: {
    agencyId: v.id('agencies'),
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'viewing:manage');

    const input = viewingPackageInputSchema.parse({
      ...(args.input as Record<string, unknown>),
      agencyId: args.agencyId,
    });

    // A platform-wide package reaches into every agency on the platform, so
    // only platform staff may create one.
    if (input.scope === 'platform-wide') {
      await requirePlatformPermission(user, 'platform:configure');
    }

    const timestamp = now();

    const packageId = await ctx.db.insert('viewingPackages', {
      agencyId: args.agencyId,
      packageType: input.packageType,
      scope: input.scope,
      name: input.name,
      description: input.description,
      price: input.price,
      currency: input.currency,
      credits: input.credits,
      validityDays: input.validityDays,
      participatingAgencyIds:
        input.scope === 'participating' && input.participatingAgencyIds
          ? input.participatingAgencyIds.map((id) => asId<'agencies'>(id))
          : undefined,
      eligiblePropertyIds: input.eligiblePropertyIds?.map((id) => asId<'properties'>(id)),
      cancellationPolicy: input.cancellationPolicy,
      reschedulingPolicy: input.reschedulingPolicy,
      refundPolicy: input.refundPolicy,
      promoLabel: input.promoLabel,
      isActive: input.isActive,
      isPublished: input.isPublished,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'viewing-package.create',
      entityType: 'viewingPackage',
      entityId: packageId,
      metadata: {
        name: input.name,
        packageType: input.packageType,
        scope: input.scope,
        credits: input.credits,
        price: input.price,
      },
    });

    return packageId;
  },
});

/**
 * Change a package.
 *
 * The price, the number of credits and the validity period may be changed at
 * any time: they govern passes sold *from now on*, and the terms of a pass
 * already bought are frozen on the entitlement that was issued. The agency
 * that owns a package may never change — moving a package between agencies
 * would silently move every pass already sold under it.
 */
export const updatePackage = mutation({
  args: {
    packageId: v.id('viewingPackages'),
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const pkg = await ctx.db.get(args.packageId);
    if (!pkg) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That viewing pass does not exist.',
      });
    }

    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, pkg.agencyId, 'viewing:manage');

    const patch = viewingPackagePatchSchema.parse(args.input);

    if (patch.scope === 'platform-wide' || pkg.scope === 'platform-wide') {
      await requirePlatformPermission(user, 'platform:configure');
    }

    const timestamp = now();

    const participatingAgencyIds =
      patch.participatingAgencyIds !== undefined
        ? patch.participatingAgencyIds.map((id) => asId<'agencies'>(id))
        : pkg.participatingAgencyIds;

    const eligiblePropertyIds =
      patch.eligiblePropertyIds !== undefined
        ? patch.eligiblePropertyIds.map((id) => asId<'properties'>(id))
        : pkg.eligiblePropertyIds;

    await ctx.db.patch(args.packageId, {
      packageType: patch.packageType ?? pkg.packageType,
      scope: patch.scope ?? pkg.scope,
      name: patch.name ?? pkg.name,
      description: patch.description ?? pkg.description,
      price: patch.price ?? pkg.price,
      credits: patch.credits ?? pkg.credits,
      validityDays: patch.validityDays ?? pkg.validityDays,
      participatingAgencyIds,
      eligiblePropertyIds,
      cancellationPolicy: patch.cancellationPolicy ?? pkg.cancellationPolicy,
      reschedulingPolicy: patch.reschedulingPolicy ?? pkg.reschedulingPolicy,
      refundPolicy: patch.refundPolicy ?? pkg.refundPolicy,
      promoLabel: patch.promoLabel ?? pkg.promoLabel,
      isActive: patch.isActive ?? pkg.isActive,
      isPublished: patch.isPublished ?? pkg.isPublished,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: pkg.agencyId,
      action: 'viewing-package.update',
      entityType: 'viewingPackage',
      entityId: args.packageId,
      metadata: { changed: Object.keys(patch) },
    });

    return args.packageId;
  },
});

/**
 * Take a package off sale, or put it back on.
 *
 * A package is never deleted: passes bought under it still refer to it, and
 * the record of what a customer paid for has to survive.
 */
export const setPackageState = mutation({
  args: {
    packageId: v.id('viewingPackages'),
    isActive: v.optional(v.boolean()),
    isPublished: v.optional(v.boolean()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const pkg = await ctx.db.get(args.packageId);
    if (!pkg) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That viewing pass does not exist.',
      });
    }

    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, pkg.agencyId, 'viewing:manage');

    if ((args.isPublished ?? pkg.isPublished) && pkg.scope === 'platform-wide') {
      await requirePlatformPermission(user, 'platform:configure');
    }

    const timestamp = now();

    await ctx.db.patch(args.packageId, {
      isActive: args.isActive ?? pkg.isActive,
      isPublished: args.isPublished ?? pkg.isPublished,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: pkg.agencyId,
      action: 'viewing-package.state',
      entityType: 'viewingPackage',
      entityId: args.packageId,
      metadata: {
        isActive: args.isActive ?? pkg.isActive,
        isPublished: args.isPublished ?? pkg.isPublished,
      },
    });

    return args.packageId;
  },
});

/**
 * The agencies a package may be used against, ready for the administrator's
 * picker.
 */
export const listParticipatingAgencies = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireUser(ctx, args.token);
    const agencies = await ctx.db.query('agencies').collect();

    return agencies.map((agency) => ({
      id: agency._id as string,
      name: agency.name,
      slug: agency.slug,
      district: agency.district,
    }));
  },
});

/**
 * The listings a package may be used against, ready for the administrator's
 * picker.
 */
export const listEligibleProperties = query({
  args: {
    agencyId: v.optional(v.id('agencies')),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    if (args.agencyId) {
      await requireAgencyAccess(ctx, user, args.agencyId, 'viewing:manage');
    }

    const properties = args.agencyId
      ? await ctx.db
          .query('properties')
          .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId!))
          .collect()
      : await ctx.db.query('properties').collect();

    return properties.map((property) => ({
      id: property._id as string,
      title: property.title,
      agencyId: property.agencyId as string,
      status: property.status,
    }));
  },
});

/** Re-exported for callers that need the package id type. */
export type { Id };
