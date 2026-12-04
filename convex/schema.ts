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
  v.literal('hotel'),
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

const currency = v.union(
  v.literal('UGX'),
  v.literal('USD'),
  v.literal('EUR'),
  v.literal('GBP'),
  v.literal('KES'),
  v.literal('TZS'),
);

const furnishing = v.union(
  v.literal('unfurnished'),
  v.literal('semi-furnished'),
  v.literal('furnished'),
);

const negotiability = v.union(v.literal('negotiable'), v.literal('fixed'));

const availabilityStatus = v.union(
  v.literal('available-now'),
  v.literal('available-from'),
  v.literal('occupied'),
  v.literal('let-agreed'),
);

const verificationStatus = v.union(
  v.literal('unverified'),
  v.literal('pending'),
  v.literal('verified'),
  v.literal('rejected'),
);

/** The owner of the property being advertised. */
const landlord = v.object({
  name: v.string(),
  phone: v.string(),
  email: v.optional(v.string()),
});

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
    /** URL-friendly identifier used by the public agent profile page. */
    slug: v.optional(v.string()),
    title: v.optional(v.string()),
    /** Short biography shown on the public agent profile. */
    bio: v.optional(v.string()),
    /** Areas of the market this agent specialises in, e.g. ["Kampala", "Land"]. */
    specialisations: v.optional(v.array(v.string())),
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
    .index('by_agency_user', ['agencyId', 'userId'])
    .index('by_slug', ['slug']),

  // -----------------------------------------------------------------------
  // Listings
  // -----------------------------------------------------------------------

  properties: defineTable({
    agencyId: v.id('agencies'),
    agentId: v.id('users'),

    title: v.string(),
    /** URL-friendly identifier used by the public listing page. */
    slug: v.optional(v.string()),
    /**
     * The agency's own reference for the property, e.g. "WIN-KLA-00421".
     *
     * Unique within an agency, which is why it is indexed alongside
     * `agencyId` rather than on its own.
     */
    reference: v.optional(v.string()),
    description: v.string(),
    propertyType,
    transactionType,
    status: listingStatus,

    price: v.optional(v.number()),
    rentAmount: v.optional(v.number()),
    /** The currency the price and rent are quoted in. */
    currency,
    paymentPeriod: v.optional(paymentPeriod),
    /** Whether the asking price can be negotiated. */
    negotiability,

    bedrooms: v.number(),
    bathrooms: v.number(),
    sizeSqm: v.optional(v.number()),
    plotSizeSqm: v.optional(v.number()),
    /** Number of parking spaces included with the property. */
    parkingSpaces: v.number(),
    /** How furnished the property is. */
    furnishing,

    district,
    /** The city or town the property sits in. */
    city: v.optional(v.string()),
    area: v.optional(v.string()),
    address: v.optional(v.string()),
    latitude: v.optional(v.number()),
    longitude: v.optional(v.number()),

    /** When the property can be occupied. */
    availabilityStatus,
    /** The date the property becomes available, when it is not available now. */
    availableFrom: v.optional(v.number()),

    /** The property owner. Absent when the agency manages it for the owner. */
    landlord: v.optional(landlord),

    amenities: v.array(amenity),
    /** Denormalised cover images, kept in sync with `propertyMedia`. */
    imageUrls: v.array(v.string()),
    /** Video tours attached to the listing. */
    videoUrls: v.array(v.string()),

    /** Denormalised counters maintained by the backend for cheap sorting. */
    viewCount: v.number(),
    inquiryCount: v.number(),
    favoriteCount: v.number(),

    isFeatured: v.boolean(),
    isVerified: v.boolean(),
    /** How far the listing has been through verification. */
    verificationStatus,
    /**
     * Whether the listing has been withdrawn by the agency.
     *
     * Archiving is not the same as changing the status: an archived listing
     * keeps its place in the agency's portfolio and its statistics, but it
     * leaves the public search results.
     */
    isArchived: v.boolean(),
    /** When the listing was archived. */
    archivedAt: v.optional(v.number()),
    publishedAt: v.optional(v.number()),
    expiresAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_agency_status', ['agencyId', 'status'])
    .index('by_agency_archived', ['agencyId', 'isArchived'])
    .index('by_agency_reference', ['agencyId', 'reference'])
    .index('by_status', ['status'])
    .index('by_district_status', ['district', 'status'])
    .index('by_district_city_status', ['district', 'city', 'status'])
    .index('by_type_status', ['propertyType', 'status'])
    .index('by_transaction_status', ['transactionType', 'status'])
    .index('by_agent', ['agentId'])
    .index('by_featured', ['isFeatured'])
    .index('by_created_at', ['createdAt'])
    .index('by_price', ['price'])
    .index('by_rent', ['rentAmount'])
    .index('by_slug', ['slug'])
    .index('by_furnishing_status', ['furnishing', 'status'])
    .index('by_availability_status', ['availabilityStatus', 'status'])
    .index('by_verification_status', ['verificationStatus', 'status'])
    .index('by_location', ['latitude', 'longitude']),

  /**
   * The photographs and video tours attached to a listing.
   *
   * Media lives in its own table so the platform can keep the ordering, the
   * captions and the derived thumbnail alongside it. The `properties` table
   * still carries a denormalised `imageUrls` array so cards render without a
   * second round trip.
   */
  propertyMedia: defineTable({
    agencyId: v.id('agencies'),
    propertyId: v.id('properties'),
    kind: v.union(v.literal('image'), v.literal('video')),
    /** The file in Convex storage. Absent for media hosted elsewhere. */
    storageId: v.optional(v.string()),
    url: v.string(),
    /** A low-resolution placeholder shown while the full image loads. */
    thumbnailUrl: v.optional(v.string()),
    width: v.optional(v.number()),
    height: v.optional(v.number()),
    sizeBytes: v.optional(v.number()),
    mimeType: v.optional(v.string()),
    caption: v.optional(v.string()),
    /** Position in the gallery. Lower numbers come first. */
    position: v.number(),
    /** Set when this image is the cover shown on cards. */
    isCover: v.boolean(),
    createdAt: v.number(),
  })
    .index('by_property', ['propertyId'])
    .index('by_property_position', ['propertyId', 'position'])
    .index('by_agency', ['agencyId'])
    .index('by_storage', ['storageId']),

  /**
   * A set of listings a visitor is comparing side by side.
   *
   * The comparison is stored so it survives a page reload and follows the
   * visitor between devices.
   */
  propertyComparisons: defineTable({
    userId: v.id('users'),
    /** The listings being compared, in the order the visitor added them. */
    propertyIds: v.array(v.id('properties')),
    /** A short name the visitor gave the comparison. */
    name: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_user', ['userId'])
    .index('by_user_updated', ['userId', 'updatedAt']),

  /**
   * A listing a visitor opened.
   *
   * Recorded so the site can show the visitor what they looked at recently.
   * One row per visitor and listing — the row is updated rather than
   * duplicated, so the table stays small.
   */
  propertyViews: defineTable({
    userId: v.id('users'),
    propertyId: v.id('properties'),
    /** When the visitor last opened the listing. */
    viewedAt: v.number(),
  })
    .index('by_user', ['userId'])
    .index('by_user_viewed', ['userId', 'viewedAt'])
    .index('by_property', ['propertyId']),

  /** A search the visitor asked the platform to remember. */
  savedSearches: defineTable({
    userId: v.id('users'),
    name: v.string(),
    /** The filters that were in force when the search was saved. */
    filters: v.any(),
    /** How many listings matched when the search was saved. */
    resultCount: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_user', ['userId'])
    .index('by_user_updated', ['userId', 'updatedAt']),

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
    /**
     * The account that made the enquiry.
     *
     * Optional because the public site allows anonymous enquiries — a visitor
     * must be able to ask about a property without creating an account first.
     */
    userId: v.optional(v.id('users')),
    /** Contact details supplied by an anonymous visitor. */
    guestName: v.optional(v.string()),
    guestPhone: v.optional(v.string()),
    guestEmail: v.optional(v.string()),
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

  /**
   * A signed-in session.
   *
   * The token is an opaque random string; the session id never leaves the
   * server. Sessions expire and can be revoked from the sign-out mutation.
   */
  sessions: defineTable({
    token: v.string(),
    userId: v.id('users'),
    /** When the session was created. */
    createdAt: v.number(),
    /** When the session stops being valid. */
    expiresAt: v.number(),
    /** The last time the session was used, for the "active sessions" list. */
    lastSeenAt: v.number(),
  })
    .index('by_token', ['token'])
    .index('by_user', ['userId']),

  // -----------------------------------------------------------------------
  // Platform services
  // -----------------------------------------------------------------------

  /**
   * A viewing pass — the free permission to visit a listed property.
   *
   * A pass lets a visitor arrange and attend a viewing without creating an
   * account and without paying an agency viewing fee. The agency confirms the
   * slot, the pass gets a reference code, and the visitor shows that code on
   * arrival.
   */
  viewingPasses: defineTable({
    /** Human-readable reference, e.g. "VP-7K2M-9QX4". */
    code: v.string(),
    propertyId: v.id('properties'),
    agencyId: v.id('agencies'),
    agentId: v.id('users'),
    /** The account that requested the pass, when the visitor had one. */
    userId: v.optional(v.id('users')),
    guestName: v.string(),
    guestPhone: v.string(),
    guestEmail: v.optional(v.string()),
    /** Preferred date, as `YYYY-MM-DD`. */
    preferredDate: v.string(),
    /** Preferred time of day. */
    preferredSlot: v.union(v.literal('morning'), v.literal('afternoon'), v.literal('evening')),
    notes: v.optional(v.string()),
    status: v.union(
      v.literal('requested'),
      v.literal('confirmed'),
      v.literal('used'),
      v.literal('expired'),
      v.literal('declined'),
    ),
    /** Set when the agency confirms the slot. */
    confirmedAt: v.optional(v.number()),
    /** The pass stops being valid at this moment. */
    validUntil: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_code', ['code'])
    .index('by_property', ['propertyId'])
    .index('by_agency', ['agencyId'])
    .index('by_user', ['userId']),

  /**
   * A message sent through one of the public contact forms.
   *
   * Kept apart from `inquiries` because a contact-form message is not tied to
   * a listing, an agency or an agent.
   */
  contactMessages: defineTable({
    /** Which form the message came from. */
    kind: v.union(
      v.literal('contact'),
      v.literal('support'),
      v.literal('agency-application'),
      v.literal('general'),
    ),
    name: v.string(),
    email: v.string(),
    phone: v.optional(v.string()),
    /** The subject line the visitor typed. */
    subject: v.optional(v.string()),
    message: v.string(),
    /** Free-form context, e.g. the listing the visitor was looking at. */
    context: v.optional(v.string()),
    isRead: v.boolean(),
    createdAt: v.number(),
  }).index('by_kind', ['kind']),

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
