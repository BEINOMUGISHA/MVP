import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

/**
 * WEB INFO-NET data model.
 *
 * Multi-tenancy rule: every table that holds agency-owned data carries an
 * `agencyId` and is indexed by it. Queries must always scope reads to a
 * single agency, except for platform-admin operations.
 *
 * Timestamps are stored as Unix milliseconds (numbers), matching the shared
 * `@webinfo-net/shared` types.
 */

const role = v.union(
  v.literal('customer'),
  v.literal('agent'),
  v.literal('agency-owner'),
  v.literal('agency-admin'),
  v.literal('platform-admin'),
);

const district = v.union(
  v.literal('Kampala'),
  v.literal('Wakiso'),
  v.literal('Mukono'),
  v.literal('Mpigi'),
  v.literal('Luweero'),
  v.literal('Nakaseke'),
  v.literal('Kayunga'),
  v.literal('Masaka'),
  v.literal('Jinja'),
  v.literal('Kamuli'),
  v.literal('Iganga'),
  v.literal('Mbale'),
  v.literal('Sironko'),
  v.literal('Tororo'),
  v.literal('Busia'),
  v.literal('Gulu'),
  v.literal('Lira'),
  v.literal('Kitgum'),
  v.literal('Arua'),
  v.literal('Mbarara'),
  v.literal('Ntungamo'),
  v.literal('Kabale'),
  v.literal('Kisoro'),
  v.literal('Rukungiri'),
  v.literal('Bushenyi'),
  v.literal('Kasese'),
  v.literal('Fort Portal'),
  v.literal('Kyenjojo'),
  v.literal('Hoima'),
  v.literal('Kabalega'),
  v.literal('Masindi'),
  v.literal('Soroti'),
  v.literal('Kumi'),
  v.literal('Kaliro'),
  v.literal('Namutumba'),
  v.literal('Luuka'),
);

const listingStatus = v.union(
  v.literal('draft'),
  v.literal('pending-review'),
  v.literal('published'),
  v.literal('rejected'),
  v.literal('expired'),
  v.literal('rented'),
  v.literal('sold'),
);

const propertyType = v.union(
  v.literal('apartment'),
  v.literal('flat'),
  v.literal('house'),
  v.literal('bungalow'),
  v.literal('townhouse'),
  v.literal('serviced-apartment'),
  v.literal('hostel'),
  v.literal('guest-house'),
  v.literal('commercial-shop'),
  v.literal('office-space'),
  v.literal('warehouse'),
  v.literal('industrial-space'),
  v.literal('land'),
  v.literal('plot'),
  v.literal('farmland'),
);

const transactionType = v.union(
  v.literal('sale'),
  v.literal('rent'),
  v.literal('sale-or-rent'),
  v.literal('lease'),
);

const amenity = v.union(
  v.literal('water'),
  v.literal('electricity'),
  v.literal('fenced'),
  v.literal('parking'),
  v.literal('borehole'),
  v.literal('standby-generator'),
  v.literal('security-guard'),
  v.literal('pets-allowed'),
  v.literal('balcony'),
  v.literal('gym'),
  v.literal('elevator'),
  v.literal('air-conditioning'),
  v.literal('solar'),
  v.literal('water-heater'),
  v.literal('internet'),
  v.literal('garden'),
  v.literal('servants-quarters'),
  v.literal('tiles'),
  v.literal('parking-space'),
  v.literal('cable-tv'),
);

const paymentPeriod = v.union(
  v.literal('monthly'),
  v.literal('quarterly'),
  v.literal('semi-annual'),
  v.literal('annual'),
);

export default defineSchema({
  // -----------------------------------------------------------------------
  // Identity
  // -----------------------------------------------------------------------

  users: defineTable({
    email: v.string(),
    phone: v.string(),
    fullName: v.string(),
    passwordHash: v.optional(v.string()),
    /**
     * The subject claim of the auth provider that owns this account.
     * Indexed so a signed-in caller can be resolved to a user document.
     */
    authSubject: v.optional(v.string()),
    role,
    avatarUrl: v.optional(v.string()),
    isVerified: v.boolean(),
    isSuspended: v.boolean(),
    kycStatus: v.union(
      v.literal('unverified'),
      v.literal('pending'),
      v.literal('verified'),
      v.literal('rejected'),
    ),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_email', ['email'])
    .index('by_phone', ['phone'])
    .index('by_role', ['role'])
    .index('by_auth_subject', ['authSubject']),

  // -----------------------------------------------------------------------
  // Agencies and their agents
  // -----------------------------------------------------------------------

  agencies: defineTable({
    name: v.string(),
    slug: v.string(),
    description: v.optional(v.string()),
    logoUrl: v.optional(v.string()),
    coverUrl: v.optional(v.string()),
    contactEmail: v.string(),
    contactPhone: v.string(),
    address: v.optional(v.string()),
    district: v.optional(district),
    isVerified: v.boolean(),
    isActive: v.boolean(),
    /** Agency commission on a completed transaction, as a percentage. */
    commissionRate: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_slug', ['slug'])
    .index('by_district', ['district'])
    .index('by_active', ['isActive']),

  agentProfiles: defineTable({
    userId: v.id('users'),
    agencyId: v.id('agencies'),
    title: v.optional(v.string()),
    roles: v.array(
      v.union(v.literal('agent'), v.literal('agency-admin'), v.literal('agency-owner')),
    ),
    canManageListings: v.boolean(),
    canManageTeam: v.boolean(),
    isActive: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_user', ['userId'])
    .index('by_agency', ['agencyId'])
    .index('by_agency_user', ['agencyId', 'userId']),

  // -----------------------------------------------------------------------
  // Listings
  // -----------------------------------------------------------------------

  properties: defineTable({
    agencyId: v.id('agencies'),
    agentId: v.id('users'),

    title: v.string(),
    description: v.string(),
    propertyType,
    transactionType,
    status: listingStatus,

    price: v.optional(v.number()),
    rentAmount: v.optional(v.number()),
    paymentPeriod: v.optional(paymentPeriod),

    bedrooms: v.number(),
    bathrooms: v.number(),
    sizeSqm: v.optional(v.number()),
    plotSizeSqm: v.optional(v.number()),

    district,
    area: v.optional(v.string()),
    address: v.optional(v.string()),
    latitude: v.optional(v.number()),
    longitude: v.optional(v.number()),

    amenities: v.array(amenity),
    imageUrls: v.array(v.string()),
    videoUrl: v.optional(v.string()),

    /** Denormalised counters maintained by the backend for cheap sorting. */
    viewCount: v.number(),
    inquiryCount: v.number(),
    favoriteCount: v.number(),

    isFeatured: v.boolean(),
    isVerified: v.boolean(),
    publishedAt: v.optional(v.number()),
    expiresAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_agency_status', ['agencyId', 'status'])
    .index('by_status', ['status'])
    .index('by_district_status', ['district', 'status'])
    .index('by_type_status', ['propertyType', 'status'])
    .index('by_transaction_status', ['transactionType', 'status'])
    .index('by_agent', ['agentId'])
    .index('by_featured', ['isFeatured'])
    .index('by_created_at', ['createdAt'])
    .index('by_price', ['price'])
    .index('by_rent', ['rentAmount']),

  propertyDocuments: defineTable({
    agencyId: v.id('agencies'),
    propertyId: v.id('properties'),
    kind: v.union(
      v.literal('title-deed'),
      v.literal('purchase-agreement'),
      v.literal('lease-agreement'),
      v.literal('receipt'),
      v.literal('valuation'),
      v.literal('other'),
    ),
    name: v.string(),
    fileUrl: v.string(),
    mimeType: v.string(),
    sizeBytes: v.number(),
    uploadedByUserId: v.id('users'),
    createdAt: v.number(),
  })
    .index('by_property', ['propertyId'])
    .index('by_agency', ['agencyId']),

  // -----------------------------------------------------------------------
  // Customer activity
  // -----------------------------------------------------------------------

  inquiries: defineTable({
    propertyId: v.id('properties'),
    agencyId: v.id('agencies'),
    agentId: v.id('users'),
    userId: v.id('users'),
    message: v.string(),
    contactPreference: v.union(v.literal('phone'), v.literal('email'), v.literal('whatsapp')),
    isRead: v.boolean(),
    isResolved: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_property', ['propertyId'])
    .index('by_agency', ['agencyId'])
    .index('by_agent', ['agentId'])
    .index('by_user', ['userId']),

  favorites: defineTable({
    userId: v.id('users'),
    propertyId: v.id('properties'),
    createdAt: v.number(),
  })
    .index('by_user', ['userId'])
    .index('by_property', ['propertyId'])
    .index('by_user_property', ['userId', 'propertyId']),

  // -----------------------------------------------------------------------
  // Property management
  // -----------------------------------------------------------------------

  tenants: defineTable({
    agencyId: v.id('agencies'),
    propertyId: v.id('properties'),
    userId: v.optional(v.id('users')),
    fullName: v.string(),
    phone: v.string(),
    email: v.optional(v.string()),
    nationalIdNumber: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_property', ['propertyId'])
    .index('by_user', ['userId']),

  leases: defineTable({
    agencyId: v.id('agencies'),
    propertyId: v.id('properties'),
    tenantId: v.id('tenants'),
    rentAmount: v.number(),
    paymentPeriod,
    securityDeposit: v.number(),
    startDate: v.number(),
    endDate: v.number(),
    escalationPercent: v.number(),
    status: v.union(
      v.literal('draft'),
      v.literal('active'),
      v.literal('expired'),
      v.literal('terminated'),
    ),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_property', ['propertyId'])
    .index('by_tenant', ['tenantId'])
    .index('by_status', ['status'])
    .index('by_agency_status', ['agencyId', 'status']),

  payments: defineTable({
    agencyId: v.id('agencies'),
    leaseId: v.id('leases'),
    tenantId: v.id('tenants'),
    amount: v.number(),
    /** The period this payment settles, as `YYYY-MM`. */
    periodStart: v.number(),
    periodEnd: v.number(),
    method: v.union(
      v.literal('cash'),
      v.literal('bank-transfer'),
      v.literal('mobile-money'),
      v.literal('cheque'),
    ),
    reference: v.optional(v.string()),
    status: v.union(
      v.literal('pending'),
      v.literal('completed'),
      v.literal('failed'),
      v.literal('reversed'),
    ),
    recordedByUserId: v.id('users'),
    createdAt: v.number(),
  })
    .index('by_lease', ['leaseId'])
    .index('by_agency', ['agencyId'])
    .index('by_tenant', ['tenantId'])
    .index('by_lease_period', ['leaseId', 'periodStart']),

  maintenanceRequests: defineTable({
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
    priority: v.union(
      v.literal('low'),
      v.literal('medium'),
      v.literal('high'),
      v.literal('urgent'),
    ),
    status: v.union(
      v.literal('open'),
      v.literal('in-progress'),
      v.literal('resolved'),
      v.literal('cancelled'),
    ),
    estimatedCost: v.optional(v.number()),
    resolvedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_property', ['propertyId'])
    .index('by_tenant', ['tenantId'])
    .index('by_status', ['status']),

  // -----------------------------------------------------------------------
  // Platform services
  // -----------------------------------------------------------------------

  notifications: defineTable({
    userId: v.id('users'),
    agencyId: v.optional(v.id('agencies')),
    type: v.union(
      v.literal('inquiry'),
      v.literal('listing'),
      v.literal('payment'),
      v.literal('lease'),
      v.literal('maintenance'),
      v.literal('system'),
    ),
    title: v.string(),
    body: v.string(),
    href: v.optional(v.string()),
    isRead: v.boolean(),
    createdAt: v.number(),
  })
    .index('by_user', ['userId'])
    .index('by_user_read', ['userId', 'isRead']),

  auditLogs: defineTable({
    agencyId: v.optional(v.id('agencies')),
    actorUserId: v.id('users'),
    action: v.string(),
    entityType: v.string(),
    entityId: v.string(),
    metadata: v.optional(v.any()),
    ipAddress: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_actor', ['actorUserId'])
    .index('by_entity', ['entityType', 'entityId'])
    .index('by_created_at', ['createdAt']),
});
