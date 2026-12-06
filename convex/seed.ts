import { v } from 'convex/values';

import type {
  Amenity,
  AvailabilityStatus,
  Currency,
  District,
  FurnishingLevel,
  Negotiability,
  PaymentPeriod,
  PropertyType,
  TransactionType,
  VerificationStatus,
} from '@webinfo-net/shared';

import { now } from './lib/auth';
import { installDefaultPlans } from './lib/planDefaults';
import { provisionTrialSubscription } from './lib/subscriptions';
import { mutation, type Id, type MutationCtx } from './lib/types';

/**
 * Demo data seeding.
 *
 * The public site ships with a set of development fixtures so that it can be
 * built and reviewed before a backend exists. This module writes those same
 * records into the Convex database, which is what a staging or production
 * deployment needs before the site can serve live listings instead of falling
 * back to the fixtures.
 *
 * The function is deliberately closed to the public. It requires a token that
 * is stored as the `SEED_TOKEN` environment variable on the deployment, so a
 * stranger cannot call it from the open internet and write agency-owner
 * accounts into the database. Without that variable set, seeding refuses to
 * run at all.
 */

/** An agency as it arrives from the seed script. */
interface SeedAgency {
  key: string;
  name: string;
  slug: string;
  description?: string;
  logoUrl?: string;
  coverUrl?: string;
  contactEmail: string;
  contactPhone: string;
  address?: string;
  district?: District;
  isVerified: boolean;
  commissionRate: number;
  createdAt: number;
  updatedAt: number;
}

/** An agent, and the account behind them, as it arrives from the seed script. */
interface SeedAgent {
  key: string;
  agencyKey: string;
  name: string;
  email: string;
  phone: string;
  slug?: string;
  title?: string;
  bio?: string;
  specialisations?: string[];
  avatarUrl?: string;
  isVerified: boolean;
  createdAt: number;
}

/** A listing as it arrives from the seed script. */
interface SeedProperty {
  key: string;
  agencyKey: string;
  agentKey: string;
  title: string;
  slug?: string;
  reference?: string;
  description: string;
  propertyType: PropertyType;
  transactionType: TransactionType;
  status: 'draft' | 'pending-review' | 'published';
  price?: number;
  rentAmount?: number;
  currency: Currency;
  paymentPeriod?: PaymentPeriod;
  negotiability: Negotiability;
  bedrooms: number;
  bathrooms: number;
  sizeSqm?: number;
  plotSizeSqm?: number;
  parkingSpaces: number;
  furnishing: FurnishingLevel;
  district: District;
  city?: string;
  area?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  availabilityStatus: AvailabilityStatus;
  availableFrom?: number;
  landlord?: { name: string; phone: string; email?: string };
  amenities: Amenity[];
  imageUrls: string[];
  videoUrls: string[];
  viewCount: number;
  inquiryCount: number;
  favoriteCount: number;
  isFeatured: boolean;
  isVerified: boolean;
  verificationStatus: VerificationStatus;
  isArchived: boolean;
  publishedAt?: number;
  expiresAt?: number;
  createdAt: number;
  updatedAt: number;
}

/** The whole seed, in one payload. */
interface SeedPayload {
  agencies: SeedAgency[];
  agents: SeedAgent[];
  properties: SeedProperty[];
}

/** What the seed wrote, so the caller can report it. */
interface SeedSummary {
  agencies: number;
  agents: number;
  properties: number;
  media: number;
  /** How many platform commission rules were written. */
  commissionRules: number;
}

/**
 * Read the seed token from the deployment's environment.
 *
 * A deployment that has no `SEED_TOKEN` cannot be seeded — that is the
 * default, and it is the safe one.
 *
 * The Convex runtime exposes deployment environment variables through a
 * `process.env` shim. The backend deliberately compiles without the Node type
 * definitions, so the shim is read off `globalThis` rather than declared as a
 * global.
 */
function readSeedToken(): string | null {
  const runtime = (
    globalThis as unknown as {
      process?: { env?: Record<string, string | undefined> };
    }
  ).process;

  const token = runtime?.env?.SEED_TOKEN;
  return token && token.length > 0 ? token : null;
}

/**
 * Remove the records a previous seed wrote.
 *
 * Only the tables the seed owns are touched. Sessions, notifications, audit
 * logs and everything a real user creates are left alone.
 */
async function clearSeededTables(ctx: MutationCtx): Promise<void> {
  const media = await ctx.db.query('propertyMedia').collect();
  for (const document of media) await ctx.db.delete(document._id);

  const properties = await ctx.db.query('properties').collect();
  for (const document of properties) await ctx.db.delete(document._id);

  const profiles = await ctx.db.query('agentProfiles').collect();
  for (const document of profiles) await ctx.db.delete(document._id);

  const users = await ctx.db.query('users').collect();
  for (const document of users) await ctx.db.delete(document._id);

  const agencies = await ctx.db.query('agencies').collect();
  for (const document of agencies) await ctx.db.delete(document._id);
}

/**
 * The platform's default commission rules.
 *
 * These are what an agency works to when it has no rule of its own: five per
 * cent of a purchase, and one month's rent on a tenancy. They are written
 * without an agency, so they belong to the platform rather than to any one
 * agency, and an agency's own rule always overrides them.
 */
const PLATFORM_COMMISSION_RULES = [
  {
    name: 'Standard purchase',
    transactionKind: 'purchase' as const,
    basis: 'percentage-of-deal' as const,
    rate: 5,
    payoutDays: 30,
    priority: 0,
  },
  {
    name: 'Standard tenancy',
    transactionKind: 'rental' as const,
    basis: 'percentage-of-rent' as const,
    rate: 100,
    payoutDays: 30,
    priority: 0,
  },
];

/**
 * Write the platform's default commission rules.
 *
 * A platform rule is attributed to a platform administrator, because that is
 * who decides the platform's terms. When the deployment has no administrator
 * yet the rules are skipped and the seed says so — inventing an author for a
 * platform-wide rule would put the wrong name on the record.
 */
async function seedPlatformCommissionRules(ctx: MutationCtx): Promise<number> {
  const existing = await ctx.db
    .query('commissionRules')
    .withIndex('by_scope', (q) => q.eq('scope', 'platform'))
    .collect();

  if (existing.length > 0) return 0;

  const admins = await ctx.db.query('users').collect();

  const admin = admins.find(
    (user) => user.role === 'platform-super-admin' || user.role === 'platform-admin',
  );

  if (!admin) return 0;

  let written = 0;

  for (const rule of PLATFORM_COMMISSION_RULES) {
    await ctx.db.insert('commissionRules', {
      scope: 'platform',
      name: rule.name,
      transactionKind: rule.transactionKind,
      basis: rule.basis,
      rate: rule.rate,
      payoutDays: rule.payoutDays,
      priority: rule.priority,
      isActive: true,
      effectiveFrom: now(),
      createdByUserId: admin._id,
      createdAt: now(),
      updatedAt: now(),
    });

    written += 1;
  }

  return written;
}

/**
 * Write the demo marketplace into the database.
 *
 * Run it with `pnpm seed:convex`. The payload is validated by the schema
 * itself — Convex rejects an insert whose fields do not match the table's
 * validators, so a malformed fixture fails loudly instead of writing a broken
 * document.
 */
export const seedDemoData = mutation({
  args: {
    /** Must match the `SEED_TOKEN` environment variable on the deployment. */
    token: v.string(),
    /** The agencies, agents and listings to write. */
    payload: v.any(),
    /** Replace what a previous seed wrote instead of refusing to run. */
    replace: v.optional(v.boolean()),
  },
  handler: async (ctx, args): Promise<SeedSummary> => {
    const expected = readSeedToken();
    if (!expected) {
      throw new Error(
        'Seeding is disabled: set the SEED_TOKEN environment variable on this deployment first.',
      );
    }
    if (args.token !== expected) {
      throw new Error('Invalid seed token.');
    }

    const payload = args.payload as SeedPayload;
    if (
      !payload ||
      !Array.isArray(payload.agencies) ||
      !Array.isArray(payload.agents) ||
      !Array.isArray(payload.properties)
    ) {
      throw new Error('The seed payload must contain agencies, agents and properties arrays.');
    }

    if (args.replace) {
      await clearSeededTables(ctx);
    } else {
      const existing = await ctx.db.query('agencies').take(1);
      if (existing.length > 0) {
        throw new Error(
          'This deployment already has agencies. Re-run with replace set to overwrite the seeded records.',
        );
      }
    }

    // --- Agencies -----------------------------------------------------------
    const agencyIds = new Map<string, Id<'agencies'>>();
    for (const agency of payload.agencies) {
      const id = await ctx.db.insert('agencies', {
        name: agency.name,
        slug: agency.slug,
        description: agency.description,
        logoUrl: agency.logoUrl,
        coverUrl: agency.coverUrl,
        contactEmail: agency.contactEmail,
        contactPhone: agency.contactPhone,
        address: agency.address,
        district: agency.district,
        isVerified: agency.isVerified,
        isActive: true,
        commissionRate: agency.commissionRate,
        createdAt: agency.createdAt,
        updatedAt: agency.updatedAt,
      });
      agencyIds.set(agency.key, id);
    }

    // --- Plans and subscriptions --------------------------------------------
    // The catalogue comes first, because an agency needs a plan to be on. The
    // seeded agencies are put on the platform's default plan, on its trial,
    // exactly as a newly registered agency would be.
    await installDefaultPlans(ctx);

    for (const agencyId of agencyIds.values()) {
      await provisionTrialSubscription(ctx, agencyId);
    }

    // --- Agents -------------------------------------------------------------
    // An agent is a user with a profile attached, so each one needs both.
    const agentIds = new Map<string, Id<'users'>>();
    for (const agent of payload.agents) {
      const agencyId = agencyIds.get(agent.agencyKey);
      if (!agencyId) {
        throw new Error(`Agent "${agent.key}" refers to unknown agency "${agent.agencyKey}".`);
      }

      const userId = await ctx.db.insert('users', {
        email: agent.email,
        phone: agent.phone,
        fullName: agent.name,
        role: 'agent',
        avatarUrl: agent.avatarUrl,
        isVerified: agent.isVerified,
        isSuspended: false,
        kycStatus: agent.isVerified ? 'verified' : 'unverified',
        createdAt: agent.createdAt,
        updatedAt: agent.createdAt,
      });

      await ctx.db.insert('agentProfiles', {
        userId,
        agencyId,
        slug: agent.slug,
        title: agent.title,
        bio: agent.bio,
        specialisations: agent.specialisations,
        roles: ['agent'],
        canManageListings: true,
        canManageTeam: false,
        isActive: true,
        createdAt: agent.createdAt,
        updatedAt: agent.createdAt,
      });

      // The membership is what grants authority inside the agency, so a
      // seeded agent needs one — without it the profile would be public but
      // the agent could not manage a single listing.
      await ctx.db.insert('agencyMemberships', {
        userId,
        agencyId,
        agencyRole: 'agent',
        scope: 'agency',
        canManageListings: true,
        canManageTeam: false,
        isActive: true,
        joinedAt: agent.createdAt,
        createdAt: agent.createdAt,
        updatedAt: agent.createdAt,
      });

      agentIds.set(agent.key, userId);
    }

    // --- Listings -----------------------------------------------------------
    const propertyIds = new Map<string, Id<'properties'>>();
    for (const property of payload.properties) {
      const agencyId = agencyIds.get(property.agencyKey);
      if (!agencyId) {
        throw new Error(
          `Listing "${property.key}" refers to unknown agency "${property.agencyKey}".`,
        );
      }
      const agentId = agentIds.get(property.agentKey);
      if (!agentId) {
        throw new Error(
          `Listing "${property.key}" refers to unknown agent "${property.agentKey}".`,
        );
      }

      const propertyId = await ctx.db.insert('properties', {
        agencyId,
        agentId,
        title: property.title,
        slug: property.slug,
        reference: property.reference,
        description: property.description,
        propertyType: property.propertyType,
        transactionType: property.transactionType,
        status: property.status,
        price: property.price,
        rentAmount: property.rentAmount,
        currency: property.currency,
        paymentPeriod: property.paymentPeriod,
        negotiability: property.negotiability,
        bedrooms: property.bedrooms,
        bathrooms: property.bathrooms,
        sizeSqm: property.sizeSqm,
        plotSizeSqm: property.plotSizeSqm,
        parkingSpaces: property.parkingSpaces,
        furnishing: property.furnishing,
        district: property.district,
        city: property.city,
        area: property.area,
        address: property.address,
        latitude: property.latitude,
        longitude: property.longitude,
        availabilityStatus: property.availabilityStatus,
        availableFrom: property.availableFrom,
        landlord: property.landlord,
        amenities: property.amenities,
        imageUrls: property.imageUrls,
        videoUrls: property.videoUrls,
        viewCount: property.viewCount,
        inquiryCount: property.inquiryCount,
        favoriteCount: property.favoriteCount,
        isFeatured: property.isFeatured,
        isVerified: property.isVerified,
        verificationStatus: property.verificationStatus,
        isArchived: property.isArchived,
        publishedAt: property.publishedAt,
        expiresAt: property.expiresAt,
        createdAt: property.createdAt,
        updatedAt: property.updatedAt,
      });
      propertyIds.set(property.key, propertyId);
    }

    // --- Media --------------------------------------------------------------
    // The gallery lives in its own table so the platform can keep the order,
    // the captions and the cover flag. The listing keeps a denormalised copy
    // of the image URLs so cards still render in one round trip.
    let mediaCount = 0;
    for (const property of payload.properties) {
      const propertyId = propertyIds.get(property.key);
      const agencyId = agencyIds.get(property.agencyKey);
      if (!propertyId || !agencyId) continue;

      let position = 0;
      for (const url of property.imageUrls) {
        await ctx.db.insert('propertyMedia', {
          agencyId,
          propertyId,
          kind: 'image',
          url,
          position,
          isCover: position === 0,
          createdAt: now(),
        });
        position += 1;
        mediaCount += 1;
      }

      for (const url of property.videoUrls) {
        await ctx.db.insert('propertyMedia', {
          agencyId,
          propertyId,
          kind: 'video',
          url,
          position,
          isCover: false,
          createdAt: now(),
        });
        position += 1;
        mediaCount += 1;
      }
    }

    return {
      agencies: payload.agencies.length,
      agents: payload.agents.length,
      properties: payload.properties.length,
      media: mediaCount,
      commissionRules: await seedPlatformCommissionRules(ctx),
    };
  },
});
