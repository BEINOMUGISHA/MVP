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

/**
 * The platform role a user holds.
 *
 * These are the roles listed in the security architecture: platform staff,
 * agency staff, and the people who use the platform without working for an
 * agency. `customer` and `platform-admin` are the original roles and are kept
 * so that accounts created before this change keep working.
 */
const role = v.union(
  v.literal('platform-super-admin'),
  v.literal('platform-support-admin'),
  v.literal('platform-admin'),
  v.literal('agency-owner'),
  v.literal('agency-admin'),
  v.literal('agency-manager'),
  v.literal('property-manager'),
  v.literal('agent'),
  v.literal('landlord'),
  v.literal('tenant'),
  v.literal('buyer'),
  v.literal('property-seeker'),
  v.literal('customer'),
);

/**
 * The role a user holds inside one particular agency.
 *
 * Recorded on the membership, not on the account: the same person may be an
 * owner in one agency and an ordinary agent in another.
 */
const agencyRole = v.union(
  v.literal('agent'),
  v.literal('property-manager'),
  v.literal('agency-manager'),
  v.literal('agency-admin'),
  v.literal('agency-owner'),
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
    /**
     * The PBKDF2 hash of the account password, salted and peppered.
     *
     * The plain password is never stored, and the hash never leaves the
     * server. Absent for accounts that authenticate through a provider.
     */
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
    /** When the email address was confirmed. */
    emailVerifiedAt: v.optional(v.number()),
    /** When the phone number was confirmed. */
    phoneVerifiedAt: v.optional(v.number()),
    /** When the account last signed in successfully. */
    lastLoginAt: v.optional(v.number()),
    /** How many consecutive sign-in attempts have failed. */
    failedLoginCount: v.optional(v.number()),
    /** Until when the account refuses sign-in after too many failures. */
    lockedUntil: v.optional(v.number()),
    /** When the password was last changed, for "password changed" notices. */
    passwordChangedAt: v.optional(v.number()),
    /** The agency the account works in by default. */
    defaultAgencyId: v.optional(v.id('agencies')),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_email', ['email'])
    .index('by_phone', ['phone'])
    .index('by_role', ['role'])
    .index('by_auth_subject', ['authSubject'])
    .index('by_default_agency', ['defaultAgencyId']),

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
    /**
     * Roles granted inside this agency.
     *
     * A mirror of the agency membership, kept so the public agent profile can
     * show a title badge. Authorisation always reads the membership, never
     * this field.
     */
    roles: v.array(agencyRole),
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

  /**
   * The public-facing profile of an account.
   *
   * Kept apart from the account itself: the account holds the credentials and
   * the authorisation state, while the profile holds what is safe to show to
   * another person. A profile edit can therefore never touch a credential.
   */
  profiles: defineTable({
    userId: v.id('users'),
    fullName: v.string(),
    avatarUrl: v.optional(v.string()),
    bio: v.optional(v.string()),
    /** Date of birth, as `YYYY-MM-DD`. */
    dateOfBirth: v.optional(v.string()),
    addressLine: v.optional(v.string()),
    city: v.optional(v.string()),
    district: v.optional(district),
    country: v.string(),
    emergencyContactName: v.optional(v.string()),
    emergencyContactPhone: v.optional(v.string()),
    preferredCurrency: v.optional(currency),
    emailNotifications: v.boolean(),
    smsNotifications: v.boolean(),
    pushNotifications: v.boolean(),
    marketingOptIn: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index('by_user', ['userId']),

  /**
   * A user's membership of an agency.
   *
   * This is the authorisation record: it says which agency the person belongs
   * to, what they may do inside it, and whether the membership is still live.
   *
   * It is the *only* source of truth for tenant-scoped authority. The agent
   * profile beside it is presentation, and the platform role on the account
   * describes the person as a whole — neither may be used to decide what
   * somebody may do inside an agency.
   */
  agencyMemberships: defineTable({
    userId: v.id('users'),
    agencyId: v.id('agencies'),
    /** The role the person holds inside this agency. */
    agencyRole,
    /**
     * How far the membership reaches.
     *
     * `agency` covers the whole portfolio. `assigned` narrows the person to
     * the properties handed to them through `propertyAssignments` — this is
     * what a property manager works under.
     */
    scope: v.union(v.literal('agency'), v.literal('assigned')),
    /** This member may publish and manage the agency's listings. */
    canManageListings: v.boolean(),
    /** This member may manage other members and the agency's settings. */
    canManageTeam: v.boolean(),
    /** Permissions granted on top of the role. */
    extraPermissions: v.optional(v.array(v.string())),
    /** Permissions withheld even though the role would grant them. */
    deniedPermissions: v.optional(v.array(v.string())),
    isActive: v.boolean(),
    invitedByUserId: v.optional(v.id('users')),
    invitedAt: v.optional(v.number()),
    joinedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_user', ['userId'])
    .index('by_agency', ['agencyId'])
    .index('by_agency_user', ['agencyId', 'userId'])
    .index('by_user_agency', ['userId', 'agencyId'])
    .index('by_agency_role', ['agencyId', 'agencyRole'])
    .index('by_agency_active', ['agencyId', 'isActive']),

  /**
   * An invitation to join an agency.
   *
   * Used when the person being invited has no account yet. The invitation
   * carries the role that will be granted, so accepting it cannot grant
   * anything the agency did not already offer.
   */
  agencyInvitations: defineTable({
    agencyId: v.id('agencies'),
    email: v.string(),
    phone: v.optional(v.string()),
    fullName: v.optional(v.string()),
    /** The role the invitation grants. */
    agencyRole,
    scope: v.union(v.literal('agency'), v.literal('assigned')),
    canManageListings: v.boolean(),
    canManageTeam: v.boolean(),
    /** The hash of the acceptance token. The token itself is never stored. */
    tokenHash: v.string(),
    invitedByUserId: v.id('users'),
    expiresAt: v.number(),
    acceptedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_email', ['email'])
    .index('by_created_at', ['createdAt']),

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
    .index('by_status', ['status'])
    .index('by_agency_archived', ['agencyId', 'isArchived'])
    .index('by_agency_reference', ['agencyId', 'reference'])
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

  // -----------------------------------------------------------------------
  // Agency CRM
  //
  // Everything in this section is private to one agency. The `agencyId` on
  // every row is the tenant boundary, and it is the first column of the index
  // that the backend reads, so a query cannot accidentally reach past it.
  // -----------------------------------------------------------------------

  /**
   * The owner of a property the agency manages on their behalf.
   *
   * A landlord is an agency's counterparty, not a user of the platform: they
   * may have no account at all, which is why `userId` is optional. Their
   * bank details are the most sensitive field on the platform and are only
   * ever returned to a member of the owning agency.
   */
  landlords: defineTable({
    agencyId: v.id('agencies'),
    /** The platform account of the landlord, when they have one. */
    userId: v.optional(v.id('users')),
    fullName: v.string(),
    companyName: v.optional(v.string()),
    email: v.optional(v.string()),
    phone: v.string(),
    alternativePhone: v.optional(v.string()),
    nationalIdNumber: v.optional(v.string()),
    tinNumber: v.optional(v.string()),
    bankName: v.optional(v.string()),
    bankAccountName: v.optional(v.string()),
    /** The account number. Never returned outside the owning agency. */
    bankAccountNumber: v.optional(v.string()),
    physicalAddress: v.optional(v.string()),
    district: v.optional(district),
    notes: v.optional(v.string()),
    isVerified: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_agency_user', ['agencyId', 'userId'])
    .index('by_user', ['userId'])
    .index('by_agency_name', ['agencyId', 'fullName']),

  /**
   * A person the agency is dealing with, kept as a CRM record.
   *
   * The identity document number and the contact details on this record are
   * personal data: they are redacted for anyone who is not a member of the
   * owning agency, and the customer can see their own record only.
   */
  customers: defineTable({
    agencyId: v.id('agencies'),
    /** The platform account of the customer, when they have one. */
    userId: v.optional(v.id('users')),
    fullName: v.string(),
    email: v.optional(v.string()),
    phone: v.string(),
    type: v.union(
      v.literal('buyer'),
      v.literal('tenant'),
      v.literal('investor'),
      v.literal('landlord'),
    ),
    budgetMin: v.optional(v.number()),
    budgetMax: v.optional(v.number()),
    currency: v.optional(currency),
    preferredDistricts: v.optional(v.array(district)),
    preferredPropertyTypes: v.optional(v.array(propertyType)),
    requirements: v.optional(v.string()),
    /** Where the customer came from, e.g. "referral" or "walk-in". */
    source: v.optional(v.string()),
    /** The agent looking after this customer. */
    assignedAgentId: v.optional(v.id('users')),
    /** Where the customer sits in the sales pipeline. */
    stage: v.optional(v.string()),
    nationalIdNumber: v.optional(v.string()),
    kycStatus: verificationStatus,
    isArchived: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_agency_user', ['agencyId', 'userId'])
    .index('by_user', ['userId'])
    .index('by_agency_type', ['agencyId', 'type'])
    .index('by_agency_agent', ['agencyId', 'assignedAgentId']),

  /**
   * Who is responsible for a property.
   *
   * This is what makes an `assigned` membership meaningful: a property
   * manager may only act on the properties named here, whatever their
   * membership otherwise allows.
   */
  propertyAssignments: defineTable({
    agencyId: v.id('agencies'),
    propertyId: v.id('properties'),
    assigneeUserId: v.id('users'),
    role: v.union(
      v.literal('listing-agent'),
      v.literal('property-manager'),
      v.literal('account-manager'),
      v.literal('maintenance-contact'),
    ),
    assignedByUserId: v.id('users'),
    startsAt: v.number(),
    endsAt: v.optional(v.number()),
    /** The default assignee for this role on this property. */
    isPrimary: v.boolean(),
    notes: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_property', ['propertyId'])
    .index('by_property_user', ['propertyId', 'assigneeUserId'])
    .index('by_agency', ['agencyId'])
    .index('by_agency_user', ['agencyId', 'assigneeUserId'])
    .index('by_user', ['assigneeUserId']),

  // -----------------------------------------------------------------------
  // Billing the agency's rented portfolio
  // -----------------------------------------------------------------------

  /**
   * A bill raised against a lease for one period.
   *
   * The balance is kept on the invoice so that an arrears report is a single
   * index scan rather than a sum over the payment table.
   */
  rentInvoices: defineTable({
    agencyId: v.id('agencies'),
    leaseId: v.id('leases'),
    tenantId: v.id('tenants'),
    /** The agency's own invoice reference, unique within the agency. */
    invoiceNumber: v.string(),
    periodStart: v.number(),
    periodEnd: v.number(),
    amount: v.number(),
    amountPaid: v.number(),
    balance: v.number(),
    currency,
    status: v.union(
      v.literal('draft'),
      v.literal('issued'),
      v.literal('part-paid'),
      v.literal('paid'),
      v.literal('overdue'),
      v.literal('void'),
    ),
    dueDate: v.number(),
    issuedAt: v.optional(v.number()),
    paidAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_lease', ['leaseId'])
    .index('by_tenant', ['tenantId'])
    .index('by_agency_status', ['agencyId', 'status'])
    .index('by_agency_number', ['agencyId', 'invoiceNumber'])
    .index('by_lease_period', ['leaseId', 'periodStart']),

  /**
   * Money the agency spent.
   *
   * A property manager scoped to assigned properties may only record
   * expenses against those properties.
   */
  expenses: defineTable({
    agencyId: v.id('agencies'),
    propertyId: v.optional(v.id('properties')),
    category: v.union(
      v.literal('maintenance'),
      v.literal('utilities'),
      v.literal('transport'),
      v.literal('marketing'),
      v.literal('salaries'),
      v.literal('rent'),
      v.literal('tax'),
      v.literal('licence'),
      v.literal('commission-paid'),
      v.literal('other'),
    ),
    description: v.string(),
    amount: v.number(),
    currency,
    incurredOn: v.number(),
    vendor: v.optional(v.string()),
    receiptUrl: v.optional(v.string()),
    recordedByUserId: v.id('users'),
    status: v.union(v.literal('pending'), v.literal('approved'), v.literal('rejected')),
    approvedByUserId: v.optional(v.id('users')),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_agency_category', ['agencyId', 'category'])
    .index('by_property', ['propertyId'])
    .index('by_agency_incurred', ['agencyId', 'incurredOn']),

  // -----------------------------------------------------------------------
  // Deals
  // -----------------------------------------------------------------------

  /**
   * A contract the agency is party to.
   *
   * Agreements reference the parties by id so that the document can be
   * produced without a second lookup, and so that the parties' own agencies
   * never have to be consulted.
   */
  agreements: defineTable({
    agencyId: v.id('agencies'),
    propertyId: v.optional(v.id('properties')),
    type: v.union(
      v.literal('purchase'),
      v.literal('sale'),
      v.literal('rent'),
      v.literal('lease'),
      v.literal('management'),
      v.literal('mandate'),
      v.literal('viewing'),
      v.literal('other'),
    ),
    title: v.string(),
    status: v.union(
      v.literal('draft'),
      v.literal('sent'),
      v.literal('signed'),
      v.literal('executed'),
      v.literal('void'),
      v.literal('expired'),
    ),
    landlordId: v.optional(v.id('landlords')),
    tenantId: v.optional(v.id('tenants')),
    customerId: v.optional(v.id('customers')),
    propertyAmount: v.optional(v.number()),
    commissionAmount: v.optional(v.number()),
    currency,
    /** The signed document. Private to the owning agency. */
    documentUrl: v.optional(v.string()),
    signedAt: v.optional(v.number()),
    expiresAt: v.optional(v.number()),
    createdByUserId: v.id('users'),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_property', ['propertyId'])
    .index('by_agency_status', ['agencyId', 'status'])
    .index('by_customer', ['customerId'])
    .index('by_landlord', ['landlordId'])
    .index('by_tenant', ['tenantId']),

  /**
   * An offer made on a listing.
   *
   * A counter-offer points at the offer it counters, which keeps the chain of
   * negotiation intact without nesting documents.
   */
  offers: defineTable({
    agencyId: v.id('agencies'),
    propertyId: v.id('properties'),
    customerId: v.optional(v.id('customers')),
    /** The account that made the offer, when the buyer had one. */
    userId: v.optional(v.id('users')),
    offeredBy: v.union(v.literal('buyer'), v.literal('agent'), v.literal('landlord')),
    amount: v.number(),
    currency,
    paymentPeriod: v.optional(paymentPeriod),
    depositAmount: v.optional(v.number()),
    conditions: v.optional(v.string()),
    status: v.union(
      v.literal('draft'),
      v.literal('submitted'),
      v.literal('countered'),
      v.literal('accepted'),
      v.literal('rejected'),
      v.literal('withdrawn'),
      v.literal('expired'),
    ),
    expiresAt: v.optional(v.number()),
    /** The offer this one counters. */
    parentOfferId: v.optional(v.id('offers')),
    respondedByUserId: v.optional(v.id('users')),
    respondedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_property', ['propertyId'])
    .index('by_agency_status', ['agencyId', 'status'])
    .index('by_customer', ['customerId'])
    .index('by_user', ['userId'])
    .index('by_parent', ['parentOfferId']),

  /**
   * A commission earned, owed or paid.
   *
   * A commission is the agency's money, so it is readable by the agency and
   * by the platform staff who administer it — and by nobody else.
   */
  commissions: defineTable({
    agencyId: v.id('agencies'),
    propertyId: v.optional(v.id('properties')),
    agreementId: v.optional(v.id('agreements')),
    /** The agent whose commission this is. */
    agentId: v.optional(v.id('users')),
    landlordId: v.optional(v.id('landlords')),
    type: v.union(
      v.literal('agency'),
      v.literal('agent'),
      v.literal('referral'),
      v.literal('landlord'),
      v.literal('deduction'),
    ),
    basis: v.union(v.literal('sale'), v.literal('rent'), v.literal('lease'), v.literal('service')),
    amount: v.number(),
    /** The percentage the amount was worked out from. */
    rate: v.number(),
    currency,
    status: v.union(
      v.literal('projected'),
      v.literal('pending'),
      v.literal('approved'),
      v.literal('paid'),
      v.literal('cancelled'),
    ),
    dueDate: v.optional(v.number()),
    paidAt: v.optional(v.number()),
    notes: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_property', ['propertyId'])
    .index('by_agent', ['agentId'])
    .index('by_agreement', ['agreementId'])
    .index('by_agency_status', ['agencyId', 'status']),

  /**
   * The agency's subscription to the platform.
   *
   * Only an agency owner may change it, and every change is audited.
   */
  subscriptions: defineTable({
    agencyId: v.id('agencies'),
    plan: v.union(v.literal('starter'), v.literal('growth'), v.literal('enterprise')),
    status: v.union(
      v.literal('trialing'),
      v.literal('active'),
      v.literal('past-due'),
      v.literal('cancelled'),
      v.literal('expired'),
    ),
    billingCycle: v.union(v.literal('monthly'), v.literal('annual')),
    amount: v.number(),
    currency,
    listingLimit: v.optional(v.number()),
    teamLimit: v.optional(v.number()),
    currentPeriodStart: v.number(),
    currentPeriodEnd: v.number(),
    providerCustomerId: v.optional(v.string()),
    providerSubscriptionId: v.optional(v.string()),
    cancelledAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_agency_status', ['agencyId', 'status']),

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
    /** Where the session was opened from. */
    ipAddress: v.optional(v.string()),
    /** The client that opened the session, as a short label. */
    userAgent: v.optional(v.string()),
    /** A human-readable name for the device, e.g. "Chrome on Windows". */
    deviceLabel: v.optional(v.string()),
    /** When the session was revoked. A revoked session is not deleted. */
    revokedAt: v.optional(v.number()),
    /** Why the session was revoked, e.g. "password-changed". */
    revokedReason: v.optional(v.string()),
    /** Set once the session has passed a second-factor check. */
    mfaVerified: v.optional(v.boolean()),
  })
    .index('by_token', ['token'])
    .index('by_user', ['userId'])
    .index('by_user_created', ['userId', 'createdAt']),

  /**
   * A one-time code sent to an email address or a phone number.
   *
   * Only the hash of the code is stored, so a read of this table cannot
   * reveal a code that is still valid. Codes expire, are single-use, and
   * count their attempts.
   */
  authOtpCodes: defineTable({
    userId: v.id('users'),
    /** What the code is being used for. */
    purpose: v.union(
      v.literal('email-verification'),
      v.literal('phone-verification'),
      v.literal('password-reset'),
      v.literal('login-2fa'),
    ),
    /** How the code was delivered. */
    channel: v.union(v.literal('email'), v.literal('sms')),
    /** The address the code was sent to. */
    destination: v.string(),
    /** The hash of the code. The code itself is never stored. */
    codeHash: v.string(),
    /** How many times the code has been entered incorrectly. */
    attempts: v.number(),
    /** When the code stops being accepted. */
    expiresAt: v.number(),
    /** When the code was used. */
    consumedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index('by_user', ['userId'])
    .index('by_user_purpose', ['userId', 'purpose'])
    .index('by_destination', ['destination'])
    .index('by_expires_at', ['expiresAt']),

  /**
   * A token that lets its holder set a new password.
   *
   * Only the hash is stored. A token is single-use and expires.
   */
  passwordResetTokens: defineTable({
    userId: v.id('users'),
    /** The hash of the token. The token itself is never stored. */
    tokenHash: v.string(),
    expiresAt: v.number(),
    usedAt: v.optional(v.number()),
    /** Where the request came from. */
    ipAddress: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index('by_user', ['userId'])
    .index('by_expires_at', ['expiresAt']),

  /**
   * A security event on an account — a sign-in, a reset request, a lockout.
   *
   * Written for every attempt, successful or not, so that a pattern of
   * probing shows up even when nothing was gained.
   */
  authEvents: defineTable({
    /** Absent when the event concerns an identifier that matches no account. */
    userId: v.optional(v.id('users')),
    event: v.union(
      v.literal('sign-up'),
      v.literal('sign-in'),
      v.literal('sign-out'),
      v.literal('sign-in-failed'),
      v.literal('account-locked'),
      v.literal('otp-requested'),
      v.literal('otp-verified'),
      v.literal('otp-failed'),
      v.literal('password-reset-requested'),
      v.literal('password-reset-completed'),
      v.literal('password-changed'),
      v.literal('session-revoked'),
      v.literal('account-suspended'),
    ),
    /** The identifier the attempt was made with. */
    identifier: v.optional(v.string()),
    channel: v.optional(v.union(v.literal('email'), v.literal('sms'), v.literal('password'))),
    success: v.boolean(),
    ipAddress: v.optional(v.string()),
    userAgent: v.optional(v.string()),
    /** The agency the event happened inside, when there is one. */
    agencyId: v.optional(v.id('agencies')),
    createdAt: v.number(),
  })
    .index('by_user', ['userId'])
    .index('by_event', ['event'])
    .index('by_identifier', ['identifier'])
    .index('by_created_at', ['createdAt'])
    .index('by_ip', ['ipAddress']),

  /**
   * A record of one sign-in attempt, used to throttle brute force.
   *
   * The counter is keyed by the identifier the caller supplied and by the
   * address the request came from, so neither a single account nor a single
   * host can be hammered without limit.
   */
  loginAttempts: defineTable({
    /** The email address or phone number that was tried. */
    identifier: v.string(),
    ipAddress: v.optional(v.string()),
    success: v.boolean(),
    createdAt: v.number(),
  })
    .index('by_identifier', ['identifier'])
    .index('by_ip', ['ipAddress'])
    .index('by_created_at', ['createdAt']),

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
   * A bundle of viewings an agency sells to a visitor.
   *
   * A package is what an agency puts on sale: "three viewings for 50,000
   * shillings, valid for sixty days". Buying one grants an entitlement.
   *
   * Every configurable part of the offer lives here — the price, the number of
   * credits, how long they last, which agencies and which listings they
   * reach, and the three policies — so nothing about a package is hard-coded
   * in the application.
   */
  viewingPackages: defineTable({
    /** The agency that owns and sells the package. */
    agencyId: v.id('agencies'),
    /**
     * The commercial kind of package.
     *
     * This is a label for the interface. The number of credits and the price
     * are separate, administrator-configured fields; nothing is derived from
     * the kind.
     */
    packageType: v.union(
      v.literal('three-property'),
      v.literal('five-property'),
      v.literal('ten-property'),
      v.literal('custom'),
      v.literal('promotional'),
      v.literal('agency'),
      v.literal('platform-wide'),
    ),
    /**
     * Where the package may be used.
     *
     * - `agency` — only the selling agency's own listings.
     * - `participating` — the selling agency plus `participatingAgencyIds`.
     * - `platform-wide` — any published listing on the platform.
     */
    scope: v.union(v.literal('agency'), v.literal('participating'), v.literal('platform-wide')),
    name: v.string(),
    description: v.optional(v.string()),
    price: v.number(),
    currency,
    /** How many viewing credits the package grants. */
    credits: v.number(),
    /** How long the package stays valid, in days. */
    validityDays: v.number(),
    /**
     * The agencies whose listings the package may be used against.
     *
     * Only consulted for the `participating` scope.
     */
    participatingAgencyIds: v.optional(v.array(v.id('agencies'))),
    /**
     * The listings the package may be used against.
     *
     * Absent or empty means every eligible listing within the package's scope.
     */
    eligiblePropertyIds: v.optional(v.array(v.id('properties'))),
    /** The cancellation policy, in the operator's own words. */
    cancellationPolicy: v.optional(v.string()),
    /** The rescheduling policy. */
    reschedulingPolicy: v.optional(v.string()),
    /** The refund policy. */
    refundPolicy: v.optional(v.string()),
    /** A short marketing note shown on the package card. */
    promoLabel: v.optional(v.string()),
    isActive: v.boolean(),
    /** Whether the package appears in the public catalogue. */
    isPublished: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_agency_active', ['agencyId', 'isActive'])
    .index('by_scope', ['scope'])
    .index('by_type', ['packageType']),

  /**
   * A payment for a viewing pass.
   *
   * The gateway's `paymentReference` is the idempotency key: one reference may
   * issue credits exactly once, no matter how many times the confirmation is
   * delivered. Only a payment whose status is `verified` has ever issued
   * credits.
   */
  passPayments: defineTable({
    /** The agency that issued the pass being paid for. */
    agencyId: v.id('agencies'),
    packageId: v.id('viewingPackages'),
    /** The account that paid. */
    userId: v.id('users'),
    /** The gateway's unique reference for this payment. */
    paymentReference: v.string(),
    amount: v.number(),
    currency,
    method: v.union(
      v.literal('mobile-money'),
      v.literal('card'),
      v.literal('bank-transfer'),
      v.literal('cash'),
    ),
    status: v.union(
      v.literal('pending'),
      v.literal('verified'),
      v.literal('failed'),
      v.literal('refunded'),
    ),
    /** Set once the payment has been verified and the credits issued. */
    verifiedAt: v.optional(v.number()),
    /** The entitlement the payment created. */
    entitlementId: v.optional(v.id('passEntitlements')),
    /** Why the payment failed, when it did. */
    failureReason: v.optional(v.string()),
    refundedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_reference', ['paymentReference'])
    .index('by_user', ['userId'])
    .index('by_agency', ['agencyId'])
    .index('by_status', ['status'])
    .index('by_entitlement', ['entitlementId']),

  /* ---------------------------------------------------------------------- */
  /* The payment gateway                                                      */
  /* ---------------------------------------------------------------------- */

  /**
   * One payment, whatever it was for.
   *
   * Every use of the gateway — a viewing pass, rent, an agency subscription, a
   * property management fee, an authorised transaction — is a row in this
   * table. The `purpose` says what the money was for; the `status` says where
   * it has got to.
   *
   * The `reference` is the idempotency key. One reference is one payment, no
   * matter how many times the request to make it is repeated.
   *
   * A row only reaches `succeeded` when the *server* has confirmed it with the
   * provider. Nothing a browser says can move it there.
   *
   * Which providers are live is **not** a table. It is read from the
   * deployment's environment every time it is asked for, so the answer can
   * never be stale — and a payment records for itself whether it moved real
   * money, in `mode`.
   */
  paymentTransactions: defineTable({
    /** The gateway's unique reference for this payment. */
    reference: v.string(),
    /** The idempotency key the request carried. */
    idempotencyKey: v.string(),
    /** What the money is for. */
    purpose: v.union(
      v.literal('viewing-pass'),
      v.literal('rent'),
      v.literal('agency-subscription'),
      v.literal('property-management-fee'),
      v.literal('authorized-transaction'),
    ),
    /** The provider that took the money. */
    provider: v.string(),
    /** How the payer paid. */
    method: v.union(v.literal('mobile-money'), v.literal('bank-transfer'), v.literal('card')),
    /** Whether this payment ran against real money or the sandbox. */
    mode: v.union(v.literal('live'), v.literal('sandbox')),
    /** Where the payment has got to. */
    status: v.union(
      v.literal('pending'),
      v.literal('processing'),
      v.literal('succeeded'),
      v.literal('failed'),
      v.literal('cancelled'),
      v.literal('refunded'),
      v.literal('partially-refunded'),
      v.literal('reversed'),
    ),
    /** The amount charged, in the smallest unit of the currency. */
    amount: v.number(),
    currency,
    /** The account that paid. */
    userId: v.optional(v.id('users')),
    /** The agency the money is for. */
    agencyId: v.optional(v.id('agencies')),
    /** The payer's name, for the receipt. */
    payerName: v.optional(v.string()),
    /** The payer's phone number, for mobile money. */
    payerPhone: v.optional(v.string()),
    /** The kind of thing that was paid for, e.g. "viewingPackage". */
    relatedType: v.optional(v.string()),
    /** The thing that was paid for. */
    relatedId: v.optional(v.string()),
    /** The provider's own identifier for the payment. */
    providerReference: v.optional(v.string()),
    /** What the payer was told to do to complete the payment. */
    instruction: v.optional(v.any()),
    /** Why the payment failed, when it did. */
    failureReason: v.optional(v.string()),
    /** The entitlement a settled viewing pass created. */
    entitlementId: v.optional(v.id('passEntitlements')),
    /** How much has been returned, in the smallest unit of the currency. */
    refundedAmount: v.number(),
    /** Whether an administrator has signed this payment off. */
    reconciled: v.boolean(),
    reconciledAt: v.optional(v.number()),
    reconciledByUserId: v.optional(v.id('users')),
    /** When the payment was started. */
    initiatedAt: v.number(),
    /** When the money arrived. */
    settledAt: v.optional(v.number()),
    /** When the payment stops being payable. */
    expiresAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_reference', ['reference'])
    .index('by_idempotency_key', ['idempotencyKey'])
    .index('by_user', ['userId'])
    .index('by_agency', ['agencyId'])
    .index('by_status', ['status'])
    .index('by_provider', ['provider'])
    .index('by_purpose', ['purpose'])
    .index('by_related', ['relatedType', 'relatedId'])
    .index('by_reconciled', ['reconciled'])
    .index('by_created', ['createdAt']),

  /**
   * One thing a provider told us.
   *
   * The log is append-only and never edited. It is the record of what the
   * provider claimed, what the gateway did about it and — crucially — what it
   * refused to do.
   *
   * The `eventKey` is the duplicate detector: a provider that delivers the
   * same event twice carries the same key, and the second delivery is recorded
   * as a duplicate rather than applied a second time.
   */
  paymentEvents: defineTable({
    /** The payment the event is about, when it could be matched. */
    transactionId: v.optional(v.id('paymentTransactions')),
    /** The payment reference the event carries. */
    reference: v.string(),
    /** The provider that sent it. */
    provider: v.string(),
    /** What kind of event it was. */
    type: v.union(
      v.literal('initiation'),
      v.literal('callback'),
      v.literal('status-check'),
      v.literal('refund'),
      v.literal('settlement'),
      v.literal('reconciliation'),
    ),
    /** The provider's own identifier for the event. */
    providerEventId: v.optional(v.string()),
    /** The key used to recognise a repeated delivery. */
    eventKey: v.optional(v.string()),
    /** How the gateway handled it. */
    outcome: v.union(
      v.literal('accepted'),
      v.literal('rejected'),
      v.literal('duplicate'),
      v.literal('ignored'),
    ),
    /** Why, when the event was not accepted. */
    reason: v.optional(v.string()),
    /** The status the event carried. */
    status: v.optional(v.string()),
    /** The event as it arrived, kept for the audit trail. */
    payload: v.optional(v.any()),
    receivedAt: v.number(),
  })
    .index('by_transaction', ['transactionId'])
    .index('by_reference', ['reference'])
    .index('by_event_key', ['eventKey'])
    .index('by_type', ['type'])
    .index('by_received_at', ['receivedAt']),

  /**
   * A line in the provider's books.
   *
   * A settlement says the provider took the money. Reconciliation compares
   * these lines against the payments the platform recorded, and every
   * difference between the two is a discrepancy somebody has to look at.
   *
   * The `settlementKey` refuses the same line being imported twice.
   */
  paymentSettlements: defineTable({
    /** The payment the line belongs to, when one could be matched. */
    transactionId: v.optional(v.id('paymentTransactions')),
    /** The payment reference the line carries. */
    reference: v.string(),
    /** The provider that took the money. */
    provider: v.string(),
    /** The key used to refuse a duplicate line. */
    settlementKey: v.string(),
    /** The provider's own identifier for the payment. */
    providerReference: v.optional(v.string()),
    /** The amount the provider says it took. */
    amount: v.number(),
    currency,
    /** When the provider says the money arrived. */
    settledAt: v.number(),
    /** Where the line came from. */
    source: v.union(
      v.literal('callback'),
      v.literal('status-check'),
      v.literal('statement'),
      v.literal('manual'),
    ),
    /** Who recorded it, when a person did. */
    recordedByUserId: v.optional(v.id('users')),
    createdAt: v.number(),
  })
    .index('by_transaction', ['transactionId'])
    .index('by_reference', ['reference'])
    .index('by_settlement_key', ['settlementKey'])
    .index('by_provider', ['provider']),

  /**
   * A refund, or a reversal the provider made on its own.
   */
  paymentRefunds: defineTable({
    /** The payment being refunded. */
    transactionId: v.id('paymentTransactions'),
    /** The payment reference. */
    reference: v.string(),
    /** The provider that returned the money. */
    provider: v.string(),
    /** The gateway's reference for this refund. */
    refundReference: v.string(),
    /** The provider's own identifier for the refund. */
    providerReference: v.optional(v.string()),
    /** The amount returned, in the smallest unit of the currency. */
    amount: v.number(),
    currency,
    /** Whether the money is on its way, back, or was refused. */
    status: v.union(v.literal('pending'), v.literal('succeeded'), v.literal('failed')),
    /** Whether this was a refund we asked for or a reversal the provider made. */
    kind: v.union(v.literal('refund'), v.literal('reversal')),
    /** Why the money is being returned. */
    reason: v.optional(v.string()),
    /** Who asked for the refund. */
    requestedByUserId: v.optional(v.id('users')),
    initiatedAt: v.number(),
    /** When the money got back to the payer. */
    settledAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index('by_transaction', ['transactionId'])
    .index('by_reference', ['reference'])
    .index('by_refund_reference', ['refundReference']),

  /**
   * A receipt for a payment that settled.
   *
   * The receipt number is derived from the payment reference, so the same
   * payment always produces the same receipt number.
   */
  paymentReceipts: defineTable({
    /** The payment the receipt is for. */
    transactionId: v.id('paymentTransactions'),
    /** The receipt's own number. */
    receiptNumber: v.string(),
    /** The payment reference. */
    reference: v.string(),
    /** What the payment was for. */
    purpose: v.string(),
    /** The provider that took the money. */
    provider: v.string(),
    /** The amount, in the smallest unit of the currency. */
    amount: v.number(),
    currency,
    /** The payer's name. */
    payerName: v.optional(v.string()),
    /** The payer's phone number. */
    payerPhone: v.optional(v.string()),
    /** When the money arrived. */
    paidAt: v.number(),
    /** When the receipt was produced. */
    issuedAt: v.number(),
    createdAt: v.number(),
  })
    .index('by_transaction', ['transactionId'])
    .index('by_number', ['receiptNumber'])
    .index('by_reference', ['reference']),

  /**
   * The right to use a number of viewing credits, granted by a verified payment.
   *
   * The entitlement is the only thing that authorises a viewing, so it is
   * what a booking is checked against.
   *
   * The three counters are the authoritative balance, and always satisfy
   * `creditsTotal = available + reserved + creditsConsumed`. Every change to
   * them is accompanied by an immutable ledger entry recording the same
   * movement, so the balance can always be re-derived from the ledger alone.
   */
  passEntitlements: defineTable({
    agencyId: v.id('agencies'),
    /** The package the entitlement was bought from. */
    packageId: v.optional(v.id('viewingPackages')),
    /** The account the entitlement was issued to. */
    userId: v.optional(v.id('users')),
    /** The viewing pass the entitlement was attached to. */
    passId: v.optional(v.id('viewingPasses')),
    /** Credits bought and not yet spent. */
    creditsTotal: v.number(),
    /** Credits held by a booking that has not been completed yet. */
    creditsReserved: v.number(),
    /** Credits spent on completed viewings. */
    creditsConsumed: v.number(),
    status: v.union(
      v.literal('active'),
      v.literal('exhausted'),
      v.literal('expired'),
      v.literal('revoked'),
    ),
    issuedAt: v.number(),
    expiresAt: v.number(),
    issuedByUserId: v.optional(v.id('users')),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_user', ['userId'])
    .index('by_package', ['packageId'])
    .index('by_pass', ['passId'])
    .index('by_agency_status', ['agencyId', 'status'])
    .index('by_user_status', ['userId', 'status'])
    .index('by_user_expiry', ['userId', 'expiresAt']),

  /**
   * One movement on the viewing credit ledger.
   *
   * The ledger is append-only: a correction is a new entry that reverses an
   * old one, never an edit. The balance of an entitlement can therefore
   * always be re-derived from its entries, and a disputed charge can be
   * traced to the exact moment it was made.
   *
   * Each entry records the movement of all three balances rather than a single
   * net figure, because a credit moving from "available" to "reserved" is not
   * a spend — the customer still owns it, it is simply spoken for.
   */
  viewingCreditLedger: defineTable({
    agencyId: v.id('agencies'),
    entitlementId: v.id('passEntitlements'),
    userId: v.optional(v.id('users')),
    bookingId: v.optional(v.id('viewingBookings')),
    /**
     * The payment that caused the movement, when there was one.
     *
     * Either a legacy pass payment or a gateway transaction — both are
     * payments the platform recorded, and both are equally good reasons for a
     * credit to have moved.
     */
    paymentId: v.optional(v.union(v.id('passPayments'), v.id('paymentTransactions'))),
    /** Credits added to the available balance. */
    availableDelta: v.number(),
    /** Credits moved into the reserved balance. */
    reservedDelta: v.number(),
    /** Credits moved into the consumed balance. */
    consumedDelta: v.number(),
    /** The available balance after this entry was applied. */
    availableAfter: v.number(),
    /** The reserved balance after this entry was applied. */
    reservedAfter: v.number(),
    /** The consumed balance after this entry was applied. */
    consumedAfter: v.number(),
    reason: v.union(
      v.literal('issue'),
      v.literal('reserve'),
      v.literal('release'),
      v.literal('consume'),
      v.literal('refund'),
      v.literal('expire'),
      v.literal('adjustment'),
    ),
    reference: v.optional(v.string()),
    performedByUserId: v.id('users'),
    createdAt: v.number(),
  })
    .index('by_entitlement', ['entitlementId'])
    .index('by_agency', ['agencyId'])
    .index('by_user', ['userId'])
    .index('by_booking', ['bookingId'])
    .index('by_entitlement_created', ['entitlementId', 'createdAt']),

  /**
   * A booked slot for a viewing.
   *
   * A booking holds a credit from an entitlement, so the two are written
   * together: the booking is never confirmed without the ledger entry that
   * reserved the credit for it.
   *
   * The credit moves through three states. `reserved` while the viewing is
   * pending, `consumed` once it has happened, and `released` if the booking
   * was cancelled and the credit came back.
   */
  viewingBookings: defineTable({
    agencyId: v.id('agencies'),
    propertyId: v.id('properties'),
    passId: v.optional(v.id('viewingPasses')),
    entitlementId: v.optional(v.id('passEntitlements')),
    /** The state of the credit this booking holds. */
    creditState: v.union(
      v.literal('reserved'),
      v.literal('consumed'),
      v.literal('released'),
      v.literal('none'),
    ),
    /** The agent who will host the viewing. */
    agentId: v.optional(v.id('users')),
    userId: v.optional(v.id('users')),
    guestName: v.string(),
    guestPhone: v.string(),
    guestEmail: v.optional(v.string()),
    scheduledFor: v.number(),
    /** The exact start of the slot the booking holds. */
    slotStart: v.optional(v.number()),
    /** The exact end of the slot the booking holds. */
    slotEnd: v.optional(v.number()),
    slot: v.union(v.literal('morning'), v.literal('afternoon'), v.literal('evening')),
    status: v.union(
      v.literal('requested'),
      v.literal('confirmed'),
      v.literal('in-progress'),
      v.literal('completed'),
      v.literal('cancelled'),
      v.literal('no-show'),
      v.literal('rescheduled'),
    ),
    notes: v.optional(v.string()),
    /** When the agent agreed to the slot. */
    agentConfirmedAt: v.optional(v.number()),
    /** When the customer acknowledged the appointment. */
    confirmedAt: v.optional(v.number()),
    cancelledAt: v.optional(v.number()),
    cancellationReason: v.optional(v.string()),
    /**
     * A client-supplied key that makes the request idempotent.
     *
     * Two requests carrying the same key are the same booking, not two.
     */
    requestId: v.optional(v.string()),
    /** When the credit was reserved for this booking. */
    reservedAt: v.optional(v.number()),
    /** When the viewing happened and the credit was consumed. */
    completedAt: v.optional(v.number()),
    /** When the viewing started. */
    startedAt: v.optional(v.number()),
    /** When the slot was last moved. */
    rescheduledAt: v.optional(v.number()),
    /** The slot the booking occupied before it was moved. */
    previousScheduledFor: v.optional(v.number()),
    /** When the customer marked the viewing attended, or missed. */
    attendanceRecordedAt: v.optional(v.number()),
    /** Whether the customer turned up. */
    attended: v.optional(v.boolean()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_property', ['propertyId'])
    .index('by_agency_scheduled', ['agencyId', 'scheduledFor'])
    .index('by_agency_status', ['agencyId', 'status'])
    .index('by_user', ['userId'])
    .index('by_agent', ['agentId'])
    .index('by_entitlement', ['entitlementId'])
    .index('by_request', ['requestId'])
    .index('by_agent_scheduled', ['agentId', 'scheduledFor']),

  /**
   * The hours an agent has offered for viewings.
   *
   * The slots a customer may choose are generated from this template and then
   * have the taken ones removed, so the template only needs to say *when* an
   * agent works, not which particular slot is taken.
   */
  viewingAvailability: defineTable({
    agencyId: v.id('agencies'),
    /** The agent whose hours these are. */
    agentId: v.id('users'),
    /** 0 is Sunday and 6 is Saturday. */
    weekday: v.number(),
    /** Minutes after local midnight the agent starts working. */
    startMinute: v.number(),
    /** Minutes after local midnight the agent stops working. */
    endMinute: v.number(),
    /** How long one slot runs, in minutes. */
    slotMinutes: v.number(),
    /** The listings this availability covers. */
    propertyIds: v.optional(v.array(v.id('properties'))),
    isActive: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agent', ['agentId'])
    .index('by_agency', ['agencyId'])
    .index('by_agent_weekday', ['agentId', 'weekday']),

  /**
   * Where an agent meets a customer for a viewing.
   *
   * The meeting point is what a customer is given when they are not cleared
   * for the exact address of the listing.
   */
  viewingMeetingPoints: defineTable({
    agencyId: v.id('agencies'),
    propertyId: v.id('properties'),
    /** The agent who owns the meeting point. */
    agentId: v.optional(v.id('users')),
    /** A short name, e.g. "Kampala Road gate". */
    label: v.string(),
    /** What to do on arrival. */
    instructions: v.optional(v.string()),
    latitude: v.number(),
    longitude: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_property', ['propertyId'])
    .index('by_agency', ['agencyId'])
    .index('by_agent', ['agentId']),

  /**
   * What a customer said after a viewing.
   *
   * The feedback is tied to the booking, so a rating always has a viewing
   * behind it.
   */
  viewingFeedback: defineTable({
    agencyId: v.id('agencies'),
    bookingId: v.id('viewingBookings'),
    propertyId: v.id('properties'),
    /** The agent who hosted the viewing. */
    agentId: v.optional(v.id('users')),
    /** The customer who gave the feedback. */
    userId: v.optional(v.id('users')),
    /** One to five stars. */
    rating: v.number(),
    sentiment: v.union(v.literal('positive'), v.literal('neutral'), v.literal('negative')),
    comment: v.optional(v.string()),
    /** What the customer wants to happen next. */
    nextStep: v.optional(
      v.union(
        v.literal('interested'),
        v.literal('more-info'),
        v.literal('offer'),
        v.literal('declined'),
      ),
    ),
    createdAt: v.number(),
  })
    .index('by_booking', ['bookingId'])
    .index('by_property', ['propertyId'])
    .index('by_agency', ['agencyId'])
    .index('by_user', ['userId']),

  /**
   * A task an agent owns after a viewing.
   *
   * A follow-up is what turns a viewing into a decision: call the customer
   * back, send the pack, price the offer.
   */
  viewingFollowUps: defineTable({
    agencyId: v.id('agencies'),
    bookingId: v.id('viewingBookings'),
    /** The agent who owns the task. */
    agentId: v.id('users'),
    note: v.string(),
    /** What came of the task. */
    outcome: v.optional(v.string()),
    status: v.union(v.literal('pending'), v.literal('done')),
    /** When the task is due. */
    dueAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_booking', ['bookingId'])
    .index('by_agent', ['agentId'])
    .index('by_agency', ['agencyId'])
    .index('by_agent_status', ['agentId', 'status']),

  /**
   * A reminder queued for a viewing.
   *
   * The reminder is written when the booking is confirmed and fired later by
   * the scheduled job, so a customer is told the evening before and again on
   * the morning of the viewing.
   */
  viewingReminders: defineTable({
    agencyId: v.id('agencies'),
    bookingId: v.id('viewingBookings'),
    /** The customer to remind. */
    userId: v.id('users'),
    /** Which reminder this is. */
    kind: v.union(v.literal('day-before'), v.literal('one-hour')),
    /** When the reminder is due to fire. */
    scheduledFor: v.number(),
    /** When it actually fired. */
    sentAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index('by_booking', ['bookingId'])
    .index('by_due', ['sentAt', 'scheduledFor'])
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
      v.literal('viewing'),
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

  /**
   * An immutable record of a privileged action.
   *
   * Every write is append-only. A refused attempt is recorded too, with the
   * outcome set to `denied`, because an attempt to read another agency's
   * data is exactly the thing an operator needs to see.
   */
  auditLogs: defineTable({
    /** Absent for platform-level events that belong to no agency. */
    agencyId: v.optional(v.id('agencies')),
    actorUserId: v.id('users'),
    action: v.string(),
    entityType: v.string(),
    entityId: v.string(),
    metadata: v.optional(v.any()),
    ipAddress: v.optional(v.string()),
    /** How serious the event is. */
    severity: v.optional(
      v.union(v.literal('info'), v.literal('notice'), v.literal('warning'), v.literal('critical')),
    ),
    /** What the action was trying to affect, when it was not the actor. */
    targetUserId: v.optional(v.id('users')),
    /** How the action ended. */
    outcome: v.optional(v.union(v.literal('success'), v.literal('failure'), v.literal('denied'))),
    userAgent: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_actor', ['actorUserId'])
    .index('by_entity', ['entityType', 'entityId'])
    .index('by_created_at', ['createdAt'])
    .index('by_agency_created', ['agencyId', 'createdAt'])
    .index('by_actor_created', ['actorUserId', 'createdAt'])
    .index('by_outcome', ['outcome'])
    .index('by_target_user', ['targetUserId']),
});
