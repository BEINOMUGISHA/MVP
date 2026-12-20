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
  v.literal('Abim'),
  v.literal('Adjumani'),
  v.literal('Agago'),
  v.literal('Alebtong'),
  v.literal('Amolatar'),
  v.literal('Amudat'),
  v.literal('Amuria'),
  v.literal('Amuru'),
  v.literal('Apac'),
  v.literal('Arua'),
  v.literal('Budaka'),
  v.literal('Bududa'),
  v.literal('Bugiri'),
  v.literal('Bugweri'),
  v.literal('Buhweju'),
  v.literal('Buikwe'),
  v.literal('Bukedea'),
  v.literal('Bukomansimbi'),
  v.literal('Bukwo'),
  v.literal('Bulambuli'),
  v.literal('Buliisa'),
  v.literal('Bundibugyo'),
  v.literal('Bunyangabu'),
  v.literal('Bushenyi'),
  v.literal('Busia'),
  v.literal('Butaleja'),
  v.literal('Butambala'),
  v.literal('Butebo'),
  v.literal('Buvuma'),
  v.literal('Buyende'),
  v.literal('Dokolo'),
  v.literal('Gomba'),
  v.literal('Gulu'),
  v.literal('Hoima'),
  v.literal('Ibanda'),
  v.literal('Iganga'),
  v.literal('Isingiro'),
  v.literal('Jinja'),
  v.literal('Kaabong'),
  v.literal('Kabale'),
  v.literal('Kabarole'),
  v.literal('Kaberamaido'),
  v.literal('Kagadi'),
  v.literal('Kakumiro'),
  v.literal('Kalaki'),
  v.literal('Kalangala'),
  v.literal('Kaliro'),
  v.literal('Kalungu'),
  v.literal('Kampala'),
  v.literal('Kamuli'),
  v.literal('Kamwenge'),
  v.literal('Kanungu'),
  v.literal('Kapchorwa'),
  v.literal('Kapelebyong'),
  v.literal('Karenga'),
  v.literal('Kasese'),
  v.literal('Kassanda'),
  v.literal('Katakwi'),
  v.literal('Kayunga'),
  v.literal('Kazo'),
  v.literal('Kibaale'),
  v.literal('Kiboga'),
  v.literal('Kibuku'),
  v.literal('Kikuube'),
  v.literal('Kiruhura'),
  v.literal('Kiryandongo'),
  v.literal('Kisoro'),
  v.literal('Kitagwenda'),
  v.literal('Kitgum'),
  v.literal('Koboko'),
  v.literal('Kole'),
  v.literal('Kotido'),
  v.literal('Kumi'),
  v.literal('Kwania'),
  v.literal('Kween'),
  v.literal('Kyankwanzi'),
  v.literal('Kyegegwa'),
  v.literal('Kyenjojo'),
  v.literal('Kyotera'),
  v.literal('Lamwo'),
  v.literal('Lira'),
  v.literal('Luuka'),
  // Legacy spelling already stored in production; keep it readable until records are normalized.
  v.literal('Luweero'),
  v.literal('Luwero'),
  v.literal('Lwengo'),
  v.literal('Lyantonde'),
  v.literal('Madi-Okollo'),
  v.literal('Manafwa'),
  v.literal('Maracha'),
  v.literal('Masaka'),
  v.literal('Masindi'),
  v.literal('Mayuge'),
  v.literal('Mbale'),
  v.literal('Mbarara'),
  v.literal('Mitooma'),
  v.literal('Mityana'),
  v.literal('Moroto'),
  v.literal('Moyo'),
  v.literal('Mpigi'),
  v.literal('Mubende'),
  v.literal('Mukono'),
  v.literal('Nabilatuk'),
  v.literal('Nakapiripirit'),
  v.literal('Nakaseke'),
  v.literal('Nakasongola'),
  v.literal('Namayingo'),
  v.literal('Namisindwa'),
  v.literal('Namutumba'),
  v.literal('Napak'),
  v.literal('Nebbi'),
  v.literal('Ngora'),
  v.literal('Ntoroko'),
  v.literal('Ntungamo'),
  v.literal('Nwoya'),
  v.literal('Obongi'),
  v.literal('Omoro'),
  v.literal('Otuke'),
  v.literal('Oyam'),
  v.literal('Pakwach'),
  v.literal('Pader'),
  v.literal('Pallisa'),
  v.literal('Rakai'),
  v.literal('Rubanda'),
  v.literal('Rubirizi'),
  v.literal('Rukiga'),
  v.literal('Rukungiri'),
  v.literal('Rwampara'),
  v.literal('Sembabule'),
  v.literal('Serere'),
  v.literal('Sheema'),
  v.literal('Sironko'),
  v.literal('Soroti'),
  v.literal('Terego'),
  v.literal('Tororo'),
  v.literal('Wakiso'),
  v.literal('Yumbe'),
  v.literal('Zombo'),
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

/**
 * The kind of deal a transaction is.
 *
 * A purchase is a sale of the property itself. A rental is a tenancy, priced
 * by the period rather than by the whole. The two are worked on differently
 * and they earn commission differently, so the distinction is made once, at
 * the point the deal is recorded, and everything downstream reads it from
 * there.
 */
const dealKind = v.union(v.literal('rental'), v.literal('purchase'));

/**
 * Who a share of a commission is for.
 *
 * The platform and the agency are named by their role alone. An agent is a
 * user. A referral partner is a partner record.
 */
const commissionBeneficiaryType = v.union(
  v.literal('platform'),
  v.literal('agency'),
  v.literal('lead-agent'),
  v.literal('co-agent'),
  v.literal('referral-partner'),
);

/** How a commission is measured against a deal. */
const commissionBasis = v.union(
  v.literal('percentage-of-deal'),
  v.literal('percentage-of-rent'),
  v.literal('fixed'),
);

/**
 * The lifecycle of a commission.
 *
 * The order is the point: a commission is calculated, then approved, then
 * payable, and only then settled — and settling needs an authorised
 * settlement record, which is the only thing in the system that says money
 * moved.
 *
 * The four older values are kept so the rows written before this lifecycle
 * existed still validate. They are read through the normaliser in the
 * commission module, which maps them onto the states above.
 */
const commissionStatus = v.union(
  v.literal('calculated'),
  v.literal('pending-approval'),
  v.literal('approved'),
  v.literal('payable'),
  v.literal('settled'),
  v.literal('reversed'),
  v.literal('projected'),
  v.literal('pending'),
  v.literal('paid'),
  v.literal('cancelled'),
);

/** How a share of a commission is expressed. */
const commissionShareType = v.union(v.literal('percentage'), v.literal('fixed'));

/**
 * One share of a commission.
 *
 * A percentage share is a percentage of the gross commission; a fixed share
 * is a sum of money taken off it. The two can be mixed, because they are both
 * shares of one pot.
 */
const commissionBeneficiary = v.object({
  beneficiaryType: commissionBeneficiaryType,
  shareType: commissionShareType,
  /** The percentage of the gross, or the amount in shillings. */
  share: v.number(),
  /** The agent who receives it, for a lead agent or a co-agent. */
  userId: v.optional(v.id('users')),
  /** The partner who receives it, for a referral partner. */
  partnerId: v.optional(v.id('referralPartners')),
  /** A label to show on a statement when the person is not named elsewhere. */
  label: v.optional(v.string()),
});

/**
 * One line of a settlement statement.
 */
const settlementLineItem = v.object({
  commissionId: v.id('commissions'),
  amount: v.number(),
  transactionId: v.optional(v.id('transactions')),
  propertyTitle: v.optional(v.string()),
});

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

const propertyVerificationStatus = v.union(
  v.literal('unverified'),
  v.literal('submitted'),
  v.literal('under_review'),
  v.literal('identity_verified'),
  v.literal('documents_reviewed'),
  v.literal('inspection_completed'),
  v.literal('verified'),
  v.literal('rejected'),
  v.literal('suspended'),
  v.literal('expired'),
);

/** The owner of the property being advertised. */
const landlord = v.object({
  name: v.string(),
  phone: v.string(),
  email: v.optional(v.string()),
});

/**
 * The settings the platform administrator can change.
 *
 * The list is closed on purpose. A configuration system that accepts any key
 * becomes a place to store things nobody reviews, so every key is named here
 * and its meaning is fixed.
 */
const platformConfigKey = v.union(
  v.literal('auto-approve-agencies'),
  v.literal('auto-publish-listings'),
  v.literal('viewing-passes-enabled'),
  v.literal('payments-enabled'),
  v.literal('platform-rental-commission-rate'),
  v.literal('platform-sales-commission-rate'),
  v.literal('max-active-viewing-credits'),
  v.literal('refund-request-window-days'),
  v.literal('dispute-response-window-days'),
  v.literal('subscriptions-enabled'),
);

/** What a dispute is about. */
const disputeKind = v.union(
  v.literal('payment'),
  v.literal('refund'),
  v.literal('listing'),
  v.literal('viewing'),
  v.literal('tenancy'),
  v.literal('commission'),
  v.literal('account'),
  v.literal('other'),
);

/**
 * Where a dispute is in its life.
 *
 * The order matters: a case cannot be resolved before it has been reviewed,
 * and it cannot be reviewed before it has been opened.
 */
const disputeStatus = v.union(
  v.literal('open'),
  v.literal('under-review'),
  v.literal('awaiting-respondent'),
  v.literal('resolved'),
  v.literal('rejected'),
);

/** How a dispute ended. */
const disputeResolution = v.union(
  v.literal('refund-issued'),
  v.literal('refund-declined'),
  v.literal('listing-actioned'),
  v.literal('listing-upheld'),
  v.literal('payment-corrected'),
  v.literal('no-action'),
  v.literal('escalated'),
);

/** The kind of signal fraud monitoring raises. */
const fraudSignalKind = v.union(
  v.literal('failed-login-burst'),
  v.literal('refund-concentration'),
  v.literal('duplicate-payment'),
  v.literal('unreconciled-settlement'),
  v.literal('viewing-credit-abuse'),
  v.literal('account-multiplicity'),
  v.literal('suspicious-document-access'),
);

/** How much attention a signal deserves. */
const fraudSignalSeverity = v.union(
  v.literal('low'),
  v.literal('medium'),
  v.literal('high'),
  v.literal('critical'),
);

/** Where a signal is in its triage. */
const fraudSignalStatus = v.union(
  v.literal('open'),
  v.literal('investigating'),
  v.literal('confirmed'),
  v.literal('dismissed'),
  v.literal('resolved'),
);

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
    avatarStorageId: v.optional(v.id('_storage')),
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
    /** When the person accepted the Terms of Service and Privacy Policy at sign-up. */
    termsAcceptedAt: v.optional(v.number()),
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
    /* ------------------------------------------------------------------ */
    /* Branding                                                           */
    /* ------------------------------------------------------------------ */
    /**
     * The agency's primary brand colour, as six hex digits.
     *
     * Optional and free-form on purpose: a colour is presentation, and the
     * platform must still render an agency that has not set one. The value is
     * checked when it is written, not when it is read.
     */
    primaryColour: v.optional(v.string()),
    /** The agency's secondary brand colour, as six hex digits. */
    secondaryColour: v.optional(v.string()),
    /** A short line shown under the agency's name, e.g. "Property since 2009". */
    tagline: v.optional(v.string()),
    /** The agency's own website. */
    websiteUrl: v.optional(v.string()),
    /** The year the agency was founded. */
    yearEstablished: v.optional(v.number()),
    /**
     * The agency's registration number, as given by the registrar.
     *
     * Public — it is how a customer tells one agency from another that has
     * copied its name.
     */
    registrationNumber: v.optional(v.string()),
    /** When the agency was verified. */
    verifiedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_slug', ['slug'])
    .index('by_district', ['district'])
    .index('by_active', ['isActive'])
    .index('by_verified', ['isVerified']),

  /**
   * An agency's own operating settings.
   *
   * One row per agency, created the first time the agency changes a setting.
   *
   * These live apart from the agency document on purpose. The agency document
   * is what the public sees — the name, the logo, the colours — so it is read
   * on every page view. The commission rules are private to the agency and
   * are only read by the people who run it, so keeping them in their own table
   * means a public page never has to load them.
   */
  agencySettings: defineTable({
    agencyId: v.id('agencies'),
    /* ------------------------------------------------------------------ */
    /* Commission rules                                                    */
    /* ------------------------------------------------------------------ */
    /** The headline rate the agency charges, as a percentage. */
    agencyRate: v.number(),
    /**
     * The share of the agency rate that goes to the agent.
     *
     * Kept as a separate number rather than a split of the agency rate, so an
     * agency can raise its own rate without renegotiating every agent's cut.
     */
    agentRate: v.number(),
    /** Whether the agent rate applies to sales. */
    appliesToSale: v.boolean(),
    /** Whether the agent rate applies to rent. */
    appliesToRent: v.boolean(),
    /** Whether the agent rate applies to leases. */
    appliesToLease: v.boolean(),
    /** How long a commission stays payable before it lapses, in days. */
    payoutDays: v.number(),
    /** Whether the agency pays a referral cut on its deals. */
    referralEnabled: v.boolean(),
    /** The referral cut, as a percentage of the agency rate. */
    referralRate: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index('by_agency', ['agencyId']),

  /**
   * A request to be verified as an agency.
   *
   * Each request is a document, so the history of what was submitted and how
   * it was decided is kept. The agency's current truth is `agencies.isVerified`
   * — this table says how it got there.
   */
  agencyVerifications: defineTable({
    agencyId: v.id('agencies'),
    status: v.union(v.literal('pending'), v.literal('approved'), v.literal('rejected')),
    /** The registration number the agency gave. */
    registrationNumber: v.string(),
    /** The registration certificate the agency uploaded. */
    registrationDocumentUrl: v.string(),
    /** The tax certificate the agency uploaded. */
    taxDocumentUrl: v.string(),
    /** The identity document of the director who signed for the agency. */
    idDocumentUrl: v.string(),
    /** Anything the agency wanted to tell the reviewer. */
    notes: v.optional(v.string()),
    /** What the reviewer decided and why. */
    reviewNotes: v.optional(v.string()),
    /** The agency member who submitted the request. */
    submittedByUserId: v.id('users'),
    /** The platform staff member who reviewed it. */
    reviewedByUserId: v.optional(v.id('users')),
    /** When the review was decided. */
    reviewedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_status', ['status'])
    .index('by_agency_status', ['agencyId', 'status']),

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
    /** Selected interface language; stores an internal locale ID, never translated copy. */
    preferredLanguage: v.optional(
      v.union(
        v.literal('en'),
        v.literal('sw'),
        v.literal('lg'),
        v.literal('nyn'),
        v.literal('xog'),
        v.literal('ach'),
        v.literal('laj'),
        v.literal('teo'),
        v.literal('lgg'),
      ),
    ),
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
    /**
     * What the agency charges for one viewing of this listing, in shillings.
     *
     * Absent or zero means the viewing is free: the customer asks for a pass
     * and the agency confirms it, exactly as before. A fee makes it a paid
     * viewing: the customer pays while they are arranging it, and the address
     * unlocks the moment the money settles.
     */
    viewingFee: v.optional(v.number()),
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
    /** Tiny real previews aligned with imageUrls; absent on legacy listings. */
    imageThumbnailUrls: v.optional(v.array(v.string())),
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
     * When the platform last decided on this listing.
     *
     * Absent for a listing the platform has not looked at. The moderator's
     * queue and the agency both need to know whether this listing has been
     * looked at and when.
     */
    moderatedAt: v.optional(v.number()),
    /**
     * Why the platform decided as it did.
     *
     * Shown to the agency when a listing is turned down. It is the only
     * channel the agency has for finding out what to change, so a decision
     * without a note is an incomplete decision.
     */
    moderationNotes: v.optional(v.string()),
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
    /** The Convex object that contains the real low-resolution preview. */
    thumbnailStorageId: v.optional(v.id('_storage')),
    thumbnailSizeBytes: v.optional(v.number()),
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

  /** Public-safe history of status and verification decisions for a listing. */
  listingHistory: defineTable({
    propertyId: v.id('properties'),
    agencyId: v.id('agencies'),
    actorUserId: v.optional(v.id('users')),
    eventType: v.union(
      v.literal('created'),
      v.literal('status-changed'),
      v.literal('archived'),
      v.literal('restored'),
      v.literal('verification-added'),
      v.literal('verification-withdrawn'),
      v.literal('moderation-reviewed'),
    ),
    fromStatus: v.optional(v.string()),
    toStatus: v.optional(v.string()),
    note: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index('by_property_created', ['propertyId', 'createdAt'])
    .index('by_agency_created', ['agencyId', 'createdAt']),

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

  /** Aggregated search activity, without storing personal search text. */
  searchEvents: defineTable({
    userId: v.optional(v.id('users')),
    filters: v.any(),
    resultCount: v.number(),
    createdAt: v.number(),
  })
    .index('by_created', ['createdAt'])
    .index('by_user_created', ['userId', 'createdAt']),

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

  /**
   * The platform's structured property-verification record.
   *
   * This is separate from publication and from the agency badge. Each state
   * describes a different check and must be awarded only by a platform
   * super administrator after evidence review.
   */
  propertyVerifications: defineTable({
    propertyId: v.id('properties'),
    agencyId: v.id('agencies'),
    submittedByUserId: v.id('users'),
    status: propertyVerificationStatus,
    checks: v.array(
      v.object({
        type: v.union(
          v.literal('listing_information'),
          v.literal('identity'),
          v.literal('ownership_document'),
          v.literal('photographs'),
          v.literal('location'),
          v.literal('inspection'),
          v.literal('duplicate_check'),
        ),
        status: v.union(
          v.literal('not_checked'),
          v.literal('pending'),
          v.literal('passed'),
          v.literal('failed'),
        ),
        evidenceStorageIds: v.array(v.string()),
        reviewerUserId: v.optional(v.id('users')),
        reviewedAt: v.optional(v.number()),
        notes: v.optional(v.string()),
      }),
    ),
    evidenceReferences: v.array(v.string()),
    inspectionRequired: v.boolean(),
    inspectionStatus: v.union(
      v.literal('not_required'),
      v.literal('pending'),
      v.literal('scheduled'),
      v.literal('completed'),
      v.literal('failed'),
    ),
    reviewedByUserId: v.optional(v.id('users')),
    reviewedAt: v.optional(v.number()),
    reviewNotes: v.optional(v.string()),
    rejectionReason: v.optional(v.string()),
    expiresAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_property', ['propertyId'])
    .index('by_agency_status', ['agencyId', 'status'])
    .index('by_status_created', ['status', 'createdAt']),

  /** A customer or anonymous visitor's report of a suspicious or poor listing. */
  listingReports: defineTable({
    propertyId: v.id('properties'),
    agencyId: v.id('agencies'),
    reporterUserId: v.optional(v.id('users')),
    category: v.union(
      v.literal('fraud'),
      v.literal('duplicate'),
      v.literal('wrong-location'),
      v.literal('wrong-price'),
      v.literal('sold-or-rented'),
      v.literal('offensive'),
      v.literal('other'),
    ),
    description: v.string(),
    evidenceStorageIds: v.array(v.string()),
    status: v.union(
      v.literal('open'),
      v.literal('investigating'),
      v.literal('resolved'),
      v.literal('dismissed'),
    ),
    assignedReviewerUserId: v.optional(v.id('users')),
    resolution: v.optional(v.string()),
    resolvedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_property', ['propertyId'])
    .index('by_agency_status', ['agencyId', 'status'])
    .index('by_status_created', ['status', 'createdAt']),

  /** Feedback from a customer who completed a viewing. */
  propertyReviews: defineTable({
    propertyId: v.id('properties'),
    agencyId: v.id('agencies'),
    reviewerUserId: v.id('users'),
    viewingBookingId: v.optional(v.id('viewingBookings')),
    rating: v.number(),
    comment: v.optional(v.string()),
    moderationStatus: v.union(v.literal('pending'), v.literal('approved'), v.literal('rejected')),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_property', ['propertyId'])
    .index('by_agency_status', ['agencyId', 'moderationStatus'])
    .index('by_reviewer', ['reviewerUserId'])
    .index('by_property_status', ['propertyId', 'moderationStatus']),

  /** Confirmed listing availability and when the confirmation expires. */
  listingAvailabilityChecks: defineTable({
    propertyId: v.id('properties'),
    agencyId: v.id('agencies'),
    confirmedByUserId: v.id('users'),
    availabilityStatus: v.union(
      v.literal('available-now'),
      v.literal('available-from-a-date'),
      v.literal('let-agreed'),
      v.literal('sold'),
      v.literal('occupied'),
      v.literal('unknown'),
    ),
    confirmedAt: v.number(),
    nextConfirmationDueAt: v.number(),
    notes: v.optional(v.string()),
  })
    .index('by_property', ['propertyId'])
    .index('by_agency', ['agencyId'])
    .index('by_next_due', ['nextConfirmationDueAt']),

  /** A similarity signal requiring human moderation, never a fraud verdict. */
  duplicateListingFlags: defineTable({
    propertyId: v.id('properties'),
    candidatePropertyId: v.id('properties'),
    agencyId: v.id('agencies'),
    similarityScore: v.number(),
    signals: v.array(v.string()),
    status: v.union(
      v.literal('open'),
      v.literal('reviewing'),
      v.literal('confirmed'),
      v.literal('dismissed'),
    ),
    reviewedByUserId: v.optional(v.id('users')),
    resolution: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_property', ['propertyId'])
    .index('by_candidate', ['candidatePropertyId'])
    .index('by_agency_status', ['agencyId', 'status'])
    .index('by_status_created', ['status', 'createdAt']),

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
    /**
     * When the agent told the landlord about this enquiry.
     *
     * The agent is told first, always — the moment a customer makes contact.
     * The landlord is told only when the agent decides to tell them, because
     * the agent is the one who knows whether the enquiry is worth pursuing and
     * whether the property is ready to be shown. This field records that the
     * decision was made, so the button is not offered twice.
     */
    landlordNotifiedAt: v.optional(v.number()),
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
    /** What the tenant does for a living. */
    occupation: v.optional(v.string()),
    emergencyContactName: v.optional(v.string()),
    emergencyContactPhone: v.optional(v.string()),
    /** How far the tenant's identity check has got. */
    kycStatus: verificationStatus,
    /** Where the tenant stands in the tenancy. */
    status: v.union(
      v.literal('onboarding'),
      v.literal('active'),
      v.literal('notice-given'),
      v.literal('moved-out'),
    ),
    notes: v.optional(v.string()),
    /** When the tenant signed their agreement. */
    onboardedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_property', ['propertyId'])
    .index('by_user', ['userId'])
    .index('by_agency_status', ['agencyId', 'status']),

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
    /** The lease this one continues, when it is a renewal. */
    renewedFromLeaseId: v.optional(v.id('leases')),
    /** The lease this one became, when it has been renewed. */
    renewedToLeaseId: v.optional(v.id('leases')),
    /** When the lease was ended early, and why. */
    terminatedAt: v.optional(v.number()),
    terminationReason: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_property', ['propertyId'])
    .index('by_tenant', ['tenantId'])
    .index('by_status', ['status'])
    .index('by_agency_status', ['agencyId', 'status'])
    .index('by_end_date', ['endDate'])
    .index('by_agency_end_date', ['agencyId', 'endDate']),

  /**
   * A payment recorded against a lease.
   *
   * This is the record of money that actually changed hands — the transaction.
   * It is deliberately not the same thing as a rent invoice: an invoice says
   * what is owed, a payment says what was paid against it, and the two are
   * reconciled rather than merged.
   */
  payments: defineTable({
    agencyId: v.id('agencies'),
    leaseId: v.id('leases'),
    tenantId: v.id('tenants'),
    amount: v.number(),
    /** The period this payment settles, as `YYYY-MM`. */
    periodStart: v.number(),
    periodEnd: v.number(),
    /**
     * How the money was paid.
     *
     * Every method the app takes itself. There is no way to record a rent
     * payment that was handed over in cash or by cheque, because the platform
     * cannot prove that money it never saw arrive.
     */
    method: v.union(v.literal('mobile-money'), v.literal('bank-transfer'), v.literal('card')),
    reference: v.optional(v.string()),
    status: v.union(
      v.literal('pending'),
      v.literal('completed'),
      v.literal('failed'),
      v.literal('reversed'),
    ),
    /** The invoice this payment settles, when it settles one. */
    invoiceId: v.optional(v.id('rentInvoices')),
    /** What the money was for. */
    kind: v.union(
      v.literal('rent'),
      v.literal('deposit'),
      v.literal('late-fee'),
      v.literal('utility'),
      v.literal('other'),
    ),
    /** The late fee this payment carried, when it carried one. */
    lateFee: v.optional(v.number()),
    /** How late the payment was, in days, when it was late. */
    daysLate: v.optional(v.number()),
    /** The `YYYY-MM` period the payment settles. */
    periodKey: v.optional(v.string()),
    recordedByUserId: v.id('users'),
    createdAt: v.number(),
  })
    .index('by_lease', ['leaseId'])
    .index('by_agency', ['agencyId'])
    .index('by_tenant', ['tenantId'])
    .index('by_lease_period', ['leaseId', 'periodStart'])
    .index('by_agency_status', ['agencyId', 'status'])
    .index('by_agency_created', ['agencyId', 'createdAt']),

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
    /**
     * The cost the work actually cost.
     *
     * Held apart from the estimate so that the difference between the two can
     * be reported — an agency that keeps underestimating repairs is a signal
     * about how the estimates are being set.
     */
    actualCost: v.optional(v.number()),
    resolvedAt: v.optional(v.number()),
    /** The member of staff the work was handed to. */
    assignedToUserId: v.optional(v.id('users')),
    assignedAt: v.optional(v.number()),
    /** The account that raised the request — the tenant's own account. */
    reportedByUserId: v.optional(v.id('users')),
    /** Photographs of the fault and of the finished work. */
    photoUrls: v.array(v.string()),
    /** When the work is planned for. */
    scheduledFor: v.optional(v.number()),
    /** What was done to put it right. */
    resolutionNotes: v.optional(v.string()),
    /** Who signed the work off. */
    completedByUserId: v.optional(v.id('users')),
    completedAt: v.optional(v.number()),
    /** The landlord to tell about the work, when it is on their property. */
    landlordId: v.optional(v.id('landlords')),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_property', ['propertyId'])
    .index('by_tenant', ['tenantId'])
    .index('by_status', ['status'])
    .index('by_agency_status', ['agencyId', 'status'])
    .index('by_assignee', ['assignedToUserId'])
    .index('by_agency_priority', ['agencyId', 'priority']),

  // -----------------------------------------------------------------------
  // Rental management
  //
  // Everything here describes *how* rent is charged and collected on a lease,
  // and what the landlord is told about it at the end of the period.
  // -----------------------------------------------------------------------

  /**
   * Who owns a property, and on what terms.
   *
   * A landlord may own several properties and a property may be co-owned, so
   * this is a link rather than a column on either side. The agency's own
   * `landlords` record says who the landlord *is*; this says what they own.
   */
  propertyOwnerships: defineTable({
    agencyId: v.id('agencies'),
    propertyId: v.id('properties'),
    landlordId: v.id('landlords'),
    ownershipType: v.union(
      v.literal('freehold'),
      v.literal('leasehold'),
      v.literal('rental'),
      v.literal('other'),
    ),
    /** The owner's share of the property, as a percentage. */
    sharePercent: v.number(),
    /** The owner the statement and the rent are dealt with through. */
    isPrimary: v.boolean(),
    /** When the ownership began. */
    acquiredOn: v.optional(v.number()),
    /** When it ended, for an owner who has since sold. */
    endedOn: v.optional(v.number()),
    notes: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_property', ['propertyId'])
    .index('by_landlord', ['landlordId'])
    .index('by_agency', ['agencyId'])
    .index('by_agency_landlord', ['agencyId', 'landlordId'])
    .index('by_property_landlord', ['propertyId', 'landlordId']),

  /**
   * How rent is charged on a lease.
   *
   * The schedule is separate from the lease so that the terms of collection —
   * the day rent falls due, the grace period, the late fee — are one record
   * that can be read, changed and reported on, rather than a handful of
   * columns spread across the lease.
   */
  rentSchedules: defineTable({
    agencyId: v.id('agencies'),
    leaseId: v.id('leases'),
    /** The amount charged each period. */
    amount: v.number(),
    currency,
    /** How often it is charged. */
    frequency: paymentPeriod,
    /** The day of the month it falls due, 1–31. */
    dueDayOfMonth: v.number(),
    /** How many days after the due date the rent is still accepted. */
    gracePeriodDays: v.number(),
    lateFeeType: v.union(v.literal('none'), v.literal('percent'), v.literal('flat')),
    /** The late fee, as a percentage of rent or as a flat amount. */
    lateFeeValue: v.number(),
    /** When the schedule starts. */
    startsOn: v.number(),
    /** When it stops, for a schedule that has been superseded. */
    endsOn: v.optional(v.number()),
    isActive: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_lease', ['leaseId'])
    .index('by_agency', ['agencyId'])
    .index('by_agency_active', ['agencyId', 'isActive']),

  /**
   * A proposed renewal of a lease.
   *
   * A renewal is agreed before it becomes a new lease, so the offer and the
   * lease it turns into are separate records: the tenant can decline, and the
   * old lease then expires on its own terms.
   */
  leaseRenewals: defineTable({
    agencyId: v.id('agencies'),
    leaseId: v.id('leases'),
    tenantId: v.id('tenants'),
    /** The end date the renewal would run to. */
    proposedEndDate: v.number(),
    /** The rent the renewal would charge. */
    proposedRent: v.number(),
    /** The escalation the renewal would apply. */
    proposedEscalationPercent: v.number(),
    status: v.union(
      v.literal('proposed'),
      v.literal('accepted'),
      v.literal('declined'),
      v.literal('withdrawn'),
      v.literal('expired'),
    ),
    proposedByUserId: v.id('users'),
    /** When the tenant answered. */
    respondedAt: v.optional(v.number()),
    /** The lease the renewal produced, when it was accepted. */
    newLeaseId: v.optional(v.id('leases')),
    notes: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_lease', ['leaseId'])
    .index('by_tenant', ['tenantId'])
    .index('by_agency_status', ['agencyId', 'status']),

  /**
   * The security deposit held against a lease.
   *
   * Held as its own record so that what was taken, what has been deducted for
   * damage and what has gone back to the tenant are three separate numbers
   * rather than one figure that has to be re-derived.
   */
  deposits: defineTable({
    agencyId: v.id('agencies'),
    leaseId: v.id('leases'),
    tenantId: v.id('tenants'),
    /** What the lease says the deposit is. */
    amount: v.number(),
    /** What is actually being held. */
    amountHeld: v.number(),
    /** What has been taken off for damage or unpaid rent. */
    amountDeducted: v.number(),
    /** What has gone back to the tenant. */
    amountRefunded: v.number(),
    currency,
    status: v.union(
      v.literal('owed'),
      v.literal('held'),
      v.literal('part-refunded'),
      v.literal('refunded'),
      v.literal('forfeited'),
    ),
    /** What each deduction was for, and how much was taken for it. */
    deductions: v.array(v.any()),
    /** When the money was received. */
    receivedAt: v.optional(v.number()),
    /** When it was given back. */
    refundedAt: v.optional(v.number()),
    notes: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_lease', ['leaseId'])
    .index('by_agency', ['agencyId'])
    .index('by_tenant', ['tenantId'])
    .index('by_agency_status', ['agencyId', 'status']),

  /**
   * A reminder the platform owes a tenant about rent.
   *
   * The row is written when the reminder is scheduled, so the platform always
   * has a record of what it meant to tell somebody — a reminder that was
   * never scheduled cannot be sent by accident, and one that was scheduled is
   * never silently dropped.
   */
  rentReminders: defineTable({
    agencyId: v.id('agencies'),
    leaseId: v.id('leases'),
    tenantId: v.id('tenants'),
    /** The invoice the reminder is about. */
    invoiceId: v.optional(v.id('rentInvoices')),
    kind: v.union(
      v.literal('due-soon'),
      v.literal('due-today'),
      v.literal('overdue'),
      v.literal('escalation'),
    ),
    channel: v.union(v.literal('email'), v.literal('sms'), v.literal('in-app')),
    /** When the reminder is due to go out. */
    scheduledFor: v.number(),
    /** When it actually went out. */
    sentAt: v.optional(v.number()),
    status: v.union(
      v.literal('scheduled'),
      v.literal('sent'),
      v.literal('cancelled'),
      v.literal('failed'),
    ),
    message: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_lease', ['leaseId'])
    .index('by_tenant', ['tenantId'])
    .index('by_agency_status', ['agencyId', 'status']),

  /**
   * A statement of what a landlord earned on their property.
   *
   * The totals are stored rather than recomputed, because a statement is a
   * document the landlord is given: the figures it carries must stay as they
   * were when it was issued, even if the underlying records are corrected
   * afterwards.
   */
  landlordStatements: defineTable({
    agencyId: v.id('agencies'),
    landlordId: v.id('landlords'),
    /** The property the statement covers, when it covers one. */
    propertyId: v.optional(v.id('properties')),
    periodStart: v.number(),
    periodEnd: v.number(),
    /** The rent collected in the period. */
    grossIncome: v.number(),
    /** The costs charged to the landlord in the period. */
    totalExpenses: v.number(),
    /** What is left over. */
    netIncome: v.number(),
    /** The agency's own fee on the rent. */
    managementFee: v.number(),
    currency,
    status: v.union(v.literal('draft'), v.literal('finalised')),
    /** The lines of the statement, kept as they were when it was issued. */
    lines: v.array(v.any()),
    generatedAt: v.number(),
    generatedByUserId: v.id('users'),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_landlord', ['landlordId'])
    .index('by_agency_landlord', ['agencyId', 'landlordId'])
    .index('by_landlord_period', ['landlordId', 'periodStart']),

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
    /** The `YYYY-MM` period the invoice bills. */
    periodKey: v.optional(v.string()),
    /** The late fee added to the invoice, when one was added. */
    lateFee: v.optional(v.number()),
    /** How late the invoice is, in days, when a fee has been added. */
    daysLate: v.optional(v.number()),
    /**
     * What the invoice bills for, broken down.
     *
     * Kept beside the total so the invoice can say what it is made of without
     * having to be re-derived from the lease every time it is read.
     */
    lineItems: v.array(v.any()),
    /** Who raised it. */
    issuedByUserId: v.optional(v.id('users')),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_lease', ['leaseId'])
    .index('by_tenant', ['tenantId'])
    .index('by_agency_status', ['agencyId', 'status'])
    .index('by_agency_number', ['agencyId', 'invoiceNumber'])
    .index('by_lease_period', ['leaseId', 'periodStart'])
    .index('by_agency_due_date', ['agencyId', 'dueDate']),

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
    /** The negotiation the agreement came out of. */
    threadId: v.optional(v.id('offerThreads')),
    /** The offer that was accepted. */
    offerId: v.optional(v.id('offers')),
    /** The transaction the agreement belongs to. */
    transactionId: v.optional(v.id('transactions')),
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
    /**
     * Where the agreement is in the signature workflow.
     *
     * Separate from `status`, which says whether the agreement is a draft or
     * has been executed. The signature workflow says how many of the parties
     * have actually signed.
     */
    signatureStatus: v.optional(
      v.union(
        v.literal('not-required'),
        v.literal('awaiting-signatures'),
        v.literal('partially-signed'),
        v.literal('signed'),
        v.literal('declined'),
      ),
    ),
    /**
     * The terms the agreement was generated from.
     *
     * Stored as the document that was actually produced, so a later change to
     * the parties or the price never rewrites what was agreed.
     */
    terms: v.optional(v.array(v.object({ label: v.string(), value: v.string() }))),
    /** Which version of the document this is. */
    version: v.optional(v.number()),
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
    .index('by_tenant', ['tenantId'])
    .index('by_thread', ['threadId'])
    .index('by_offer', ['offerId'])
    .index('by_transaction', ['transactionId']),

  /**
   * A negotiation on one listing.
   *
   * A thread is the conversation: the offers made, the counter-offers, and
   * the offer that was finally accepted. It holds the chain together without
   * nesting documents, so the history of a negotiation can be read in one
   * query and a new offer never has to be written into its parent.
   */
  offerThreads: defineTable({
    agencyId: v.id('agencies'),
    propertyId: v.id('properties'),
    customerId: v.optional(v.id('customers')),
    /** The kind of deal being negotiated. */
    kind: dealKind,
    status: v.union(
      v.literal('negotiating'),
      v.literal('accepted'),
      v.literal('rejected'),
      v.literal('withdrawn'),
      v.literal('expired'),
      v.literal('completed'),
    ),
    /** The most recent offer in the thread. */
    currentOfferId: v.optional(v.id('offers')),
    /** The offer that was accepted, when one was. */
    acceptedOfferId: v.optional(v.id('offers')),
    /** The agent running the negotiation. */
    leadAgentId: v.optional(v.id('users')),
    createdByUserId: v.id('users'),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_property', ['propertyId'])
    .index('by_agency_status', ['agencyId', 'status'])
    .index('by_customer', ['customerId']),

  /**
   * One event in the history of a negotiation.
   *
   * The rows are append-only: an event says what happened and when, and
   * nothing ever rewrites one. That is what makes the negotiation history
   * evidence rather than commentary.
   */
  offerEvents: defineTable({
    agencyId: v.id('agencies'),
    /** The negotiation the event belongs to. */
    threadId: v.id('offerThreads'),
    /** The offer the event is about. */
    offerId: v.optional(v.id('offers')),
    type: v.union(
      v.literal('created'),
      v.literal('submitted'),
      v.literal('countered'),
      v.literal('revised'),
      v.literal('accepted'),
      v.literal('rejected'),
      v.literal('withdrawn'),
      v.literal('expired'),
      v.literal('comment'),
    ),
    /** The amount the event was about, when it was about an amount. */
    amount: v.optional(v.number()),
    currency: v.optional(currency),
    /** Who caused the event. */
    actorUserId: v.id('users'),
    note: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_thread', ['threadId'])
    .index('by_offer', ['offerId'])
    .index('by_created', ['createdAt']),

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
    /** The negotiation the offer belongs to. */
    threadId: v.optional(v.id('offerThreads')),
    /** The kind of deal being offered on. */
    kind: v.optional(dealKind),
    offeredBy: v.union(v.literal('buyer'), v.literal('agent'), v.literal('landlord')),
    amount: v.number(),
    currency,
    paymentPeriod: v.optional(paymentPeriod),
    /**
     * How many months the tenancy runs for, for a rental offer.
     *
     * This is what turns a monthly rent into the value of the deal.
     */
    termMonths: v.optional(v.number()),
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
    /** Where the offer sits in the negotiation, counting from one. */
    sequence: v.optional(v.number()),
    /** Why the offer was refused, when it was. */
    rejectionReason: v.optional(v.string()),
    notes: v.optional(v.string()),
    expiresAt: v.optional(v.number()),
    /** The offer this one counters. */
    parentOfferId: v.optional(v.id('offers')),
    respondedByUserId: v.optional(v.id('users')),
    respondedAt: v.optional(v.number()),
    acceptedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_property', ['propertyId'])
    .index('by_agency_status', ['agencyId', 'status'])
    .index('by_customer', ['customerId'])
    .index('by_user', ['userId'])
    .index('by_parent', ['parentOfferId'])
    .index('by_thread', ['threadId']),

  /**
   * A commission earned, owed or paid.
   *
   * One row is one beneficiary's share of one calculation. The agency is a
   * beneficiary like any other, and so is the platform — so the same table
   * carries what the agency owes its agents and what the agency owes the
   * people who referred the deal.
   *
   * A commission is the agency's money, so it is readable by the agency and
   * by the platform staff who administer it — and by nobody else.
   */
  commissions: defineTable({
    agencyId: v.id('agencies'),
    propertyId: v.optional(v.id('properties')),
    agreementId: v.optional(v.id('agreements')),
    /** The transaction the commission was earned on. */
    transactionId: v.optional(v.id('transactions')),
    /** The calculation that produced this row. */
    calculationId: v.optional(v.id('commissionCalculations')),
    /** The rule the calculation used. */
    ruleId: v.optional(v.id('commissionRules')),
    /** The settlement that paid it. */
    settlementId: v.optional(v.id('commissionSettlements')),
    /**
     * The agent whose commission this is.
     *
     * This is also the beneficiary for a lead agent or a co-agent: the share
     * is identified by the person who receives it.
     */
    agentId: v.optional(v.id('users')),
    /** The referral partner who receives the share. */
    partnerId: v.optional(v.id('referralPartners')),
    landlordId: v.optional(v.id('landlords')),
    type: v.union(
      v.literal('agency'),
      v.literal('agent'),
      v.literal('referral'),
      v.literal('landlord'),
      v.literal('deduction'),
      v.literal('platform'),
      v.literal('lead-agent'),
      v.literal('co-agent'),
    ),
    /** The beneficiary type the calculation used. */
    beneficiaryType: v.optional(commissionBeneficiaryType),
    /** A label to show on a statement when the person is not named elsewhere. */
    beneficiaryLabel: v.optional(v.string()),
    basis: v.union(
      v.literal('sale'),
      v.literal('rent'),
      v.literal('lease'),
      v.literal('service'),
      v.literal('purchase'),
      v.literal('rental'),
      v.literal('percentage-of-deal'),
      v.literal('percentage-of-rent'),
      v.literal('fixed'),
    ),
    amount: v.number(),
    /** The percentage the amount was worked out from. */
    rate: v.number(),
    /** The share as it was configured — a percentage or a fixed amount. */
    share: v.optional(v.number()),
    /** How the share was expressed. */
    shareType: v.optional(commissionShareType),
    currency,
    status: commissionStatus,
    /** When the commission was submitted for approval. */
    submittedAt: v.optional(v.number()),
    approvedAt: v.optional(v.number()),
    approvedByUserId: v.optional(v.id('users')),
    /** When the commission became payable. */
    payableAt: v.optional(v.number()),
    /** When the commission was settled. */
    settledAt: v.optional(v.number()),
    reversedAt: v.optional(v.number()),
    reversedByUserId: v.optional(v.id('users')),
    reversalReason: v.optional(v.string()),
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
    .index('by_agency_status', ['agencyId', 'status'])
    .index('by_transaction', ['transactionId'])
    .index('by_calculation', ['calculationId'])
    .index('by_rule', ['ruleId'])
    .index('by_settlement', ['settlementId'])
    .index('by_partner', ['partnerId']),

  /**
   * A partner the agency refers deals to, and who refers deals to it.
   */
  referralPartners: defineTable({
    agencyId: v.id('agencies'),
    name: v.string(),
    contactName: v.optional(v.string()),
    email: v.optional(v.string()),
    phone: v.optional(v.string()),
    status: v.union(v.literal('active'), v.literal('paused'), v.literal('ended')),
    /** The share they are usually given, as a percentage of the commission. */
    defaultShare: v.optional(v.number()),
    notes: v.optional(v.string()),
    createdByUserId: v.id('users'),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_agency_status', ['agencyId', 'status']),

  /**
   * A rule: how much a kind of deal is worth, and who gets it.
   *
   * A rule with no agency is a platform rule — the default every agency works
   * to. A rule with an agency is that agency's own, and it overrides the
   * platform's.
   */
  commissionRules: defineTable({
    agencyId: v.optional(v.id('agencies')),
    scope: v.union(v.literal('platform'), v.literal('agency')),
    name: v.string(),
    /** The kind of deal the rule applies to. */
    transactionKind: dealKind,
    /** How the total is measured against the deal. */
    basis: commissionBasis,
    /** The rate, as a percentage, for a percentage basis. */
    rate: v.number(),
    /** The total, for a fixed basis. */
    fixedAmount: v.optional(v.number()),
    /** The least the rule can produce. */
    minAmount: v.optional(v.number()),
    /** The most the rule can produce. */
    maxAmount: v.optional(v.number()),
    /** How long after approval a commission stays payable. */
    payoutDays: v.number(),
    /** Which rule wins when more than one matches. Higher wins. */
    priority: v.number(),
    isActive: v.boolean(),
    effectiveFrom: v.number(),
    effectiveTo: v.optional(v.number()),
    /** Who gets what, when the rule carries its own arrangement. */
    beneficiaries: v.optional(v.array(commissionBeneficiary)),
    createdByUserId: v.id('users'),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_scope', ['scope'])
    .index('by_kind', ['transactionKind']),

  /**
   * One calculation of a commission, and the record of how it was reached.
   *
   * The rule and the inputs are both kept as they were at the moment of the
   * calculation, so the figure can be reproduced years later even after the
   * rule has been changed. This is what makes the ledger auditable: every
   * commission points at one of these, and this says exactly what it was
   * worked out from.
   */
  commissionCalculations: defineTable({
    agencyId: v.id('agencies'),
    propertyId: v.optional(v.id('properties')),
    transactionId: v.optional(v.id('transactions')),
    agreementId: v.optional(v.id('agreements')),
    ruleId: v.optional(v.id('commissionRules')),
    /** The rule as it stood, as JSON. */
    ruleSnapshot: v.string(),
    /** The inputs as they were, as JSON. */
    inputSnapshot: v.string(),
    /** The total before it was split. */
    grossAmount: v.number(),
    /** What was left after every beneficiary had been paid. */
    retainedAmount: v.number(),
    currency,
    /** Each beneficiary's share, as it was worked out. */
    lines: v.array(
      v.object({
        beneficiaryType: commissionBeneficiaryType,
        shareType: commissionShareType,
        share: v.number(),
        amount: v.number(),
        userId: v.optional(v.id('users')),
        partnerId: v.optional(v.id('referralPartners')),
        label: v.optional(v.string()),
      }),
    ),
    status: v.union(v.literal('recorded'), v.literal('reversed')),
    reversedAt: v.optional(v.number()),
    reversalReason: v.optional(v.string()),
    calculatedByUserId: v.id('users'),
    createdAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_transaction', ['transactionId'])
    .index('by_rule', ['ruleId']),

  /**
   * A request for a commission to be approved.
   */
  commissionApprovals: defineTable({
    agencyId: v.id('agencies'),
    commissionId: v.id('commissions'),
    calculationId: v.optional(v.id('commissionCalculations')),
    requestedByUserId: v.id('users'),
    requestedAt: v.number(),
    decision: v.union(v.literal('pending'), v.literal('approved'), v.literal('rejected')),
    decidedByUserId: v.optional(v.id('users')),
    decidedAt: v.optional(v.number()),
    decisionNotes: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index('by_commission', ['commissionId'])
    .index('by_agency', ['agencyId'])
    .index('by_agency_decision', ['agencyId', 'decision']),

  /**
   * A settlement statement: the money that is about to move.
   *
   * A settlement is the only thing that can make a commission `settled`. It
   * lists the commissions it covers, and it has to be authorised by somebody
   * before any of them can be marked paid.
   */
  commissionSettlements: defineTable({
    agencyId: v.id('agencies'),
    beneficiaryType: commissionBeneficiaryType,
    agentId: v.optional(v.id('users')),
    partnerId: v.optional(v.id('referralPartners')),
    label: v.optional(v.string()),
    periodStart: v.number(),
    periodEnd: v.number(),
    status: v.union(
      v.literal('draft'),
      v.literal('authorized'),
      v.literal('paid'),
      v.literal('void'),
    ),
    /** The commissions this statement covers. */
    lineItems: v.array(settlementLineItem),
    totalAmount: v.number(),
    currency,
    authorizedByUserId: v.optional(v.id('users')),
    authorizedAt: v.optional(v.number()),
    paidAt: v.optional(v.number()),
    paidByUserId: v.optional(v.id('users')),
    reference: v.optional(v.string()),
    notes: v.optional(v.string()),
    createdByUserId: v.id('users'),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_agency_status', ['agencyId', 'status'])
    .index('by_beneficiary', ['beneficiaryType'])
    .index('by_agent', ['agentId'])
    .index('by_partner', ['partnerId']),

  /**
   * A payment made against a settlement.
   */
  commissionPayments: defineTable({
    agencyId: v.id('agencies'),
    settlementId: v.id('commissionSettlements'),
    commissionId: v.optional(v.id('commissions')),
    beneficiaryType: commissionBeneficiaryType,
    agentId: v.optional(v.id('users')),
    partnerId: v.optional(v.id('referralPartners')),
    label: v.optional(v.string()),
    amount: v.number(),
    currency,
    status: v.union(
      v.literal('scheduled'),
      v.literal('sent'),
      v.literal('received'),
      v.literal('failed'),
      v.literal('reversed'),
    ),
    method: v.optional(v.string()),
    reference: v.optional(v.string()),
    requestedByUserId: v.optional(v.id('users')),
    paidAt: v.optional(v.number()),
    receivedAt: v.optional(v.number()),
    failureReason: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_settlement', ['settlementId'])
    .index('by_agency', ['agencyId'])
    .index('by_agency_status', ['agencyId', 'status'])
    .index('by_commission', ['commissionId']),

  /**
   * A deal, from the first offer to the last payment.
   *
   * The transaction is the spine of the whole module: the negotiation, the
   * agreement, the documents, the signatures, the payments and the
   * commissions all hang off it.
   */
  transactions: defineTable({
    agencyId: v.id('agencies'),
    propertyId: v.optional(v.id('properties')),
    threadId: v.optional(v.id('offerThreads')),
    offerId: v.optional(v.id('offers')),
    agreementId: v.optional(v.id('agreements')),
    kind: dealKind,
    title: v.string(),
    /** The agency's own reference for the deal. */
    reference: v.optional(v.string()),
    stage: v.union(
      v.literal('negotiating'),
      v.literal('agreed'),
      v.literal('documenting'),
      v.literal('signing'),
      v.literal('awaiting-payment'),
      v.literal('completed'),
      v.literal('cancelled'),
    ),
    /** What the deal is worth. */
    dealValue: v.number(),
    currency,
    /** The rent for one period, for a rental. */
    periodRent: v.optional(v.number()),
    /** How many periods the term covers, for a rental. */
    periodCount: v.optional(v.number()),
    /** How many months the tenancy runs for, for a rental. */
    termMonths: v.optional(v.number()),
    paymentPeriod: v.optional(paymentPeriod),
    /** The agent running the deal. */
    leadAgentId: v.optional(v.id('users')),
    /** The agents sharing the deal. */
    coAgentIds: v.optional(v.array(v.id('users'))),
    customerId: v.optional(v.id('customers')),
    landlordId: v.optional(v.id('landlords')),
    completedAt: v.optional(v.number()),
    cancelledAt: v.optional(v.number()),
    cancellationReason: v.optional(v.string()),
    createdByUserId: v.id('users'),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_property', ['propertyId'])
    .index('by_agency_stage', ['agencyId', 'stage'])
    .index('by_thread', ['threadId'])
    .index('by_lead_agent', ['leadAgentId']),

  /**
   * A document belonging to an agreement.
   *
   * Every version of a document is kept, so the version that was signed is
   * still there after a newer draft is generated.
   */
  agreementDocuments: defineTable({
    agencyId: v.id('agencies'),
    agreementId: v.id('agreements'),
    transactionId: v.optional(v.id('transactions')),
    /** Which version this is, counting from one. */
    version: v.number(),
    name: v.string(),
    kind: v.union(
      v.literal('agreement'),
      v.literal('addendum'),
      v.literal('receipt'),
      v.literal('identity'),
      v.literal('valuation'),
      v.literal('receipt-of-payment'),
      v.literal('other'),
    ),
    status: v.union(
      v.literal('draft'),
      v.literal('awaiting-signature'),
      v.literal('signed'),
      v.literal('superseded'),
      v.literal('void'),
    ),
    fileName: v.optional(v.string()),
    mimeType: v.optional(v.string()),
    sizeBytes: v.optional(v.number()),
    documentUrl: v.optional(v.string()),
    storageId: v.optional(v.string()),
    /** The document as it was generated, kept as text. */
    content: v.optional(v.string()),
    uploadedByUserId: v.id('users'),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agreement', ['agreementId'])
    .index('by_agency', ['agencyId'])
    .index('by_agreement_version', ['agreementId', 'version'])
    .index('by_status', ['status']),

  /**
   * One party's signature on an agreement.
   */
  agreementSignatures: defineTable({
    agencyId: v.id('agencies'),
    agreementId: v.id('agreements'),
    documentId: v.optional(v.id('agreementDocuments')),
    /** Who is being asked to sign. */
    party: v.union(
      v.literal('buyer'),
      v.literal('seller'),
      v.literal('landlord'),
      v.literal('tenant'),
      v.literal('agent'),
      v.literal('agency'),
      v.literal('referral-partner'),
      v.literal('platform'),
    ),
    /** The order the signatures are collected in. */
    order: v.number(),
    signerUserId: v.optional(v.id('users')),
    signerName: v.string(),
    signerEmail: v.optional(v.string()),
    signerRole: v.optional(v.string()),
    status: v.union(
      v.literal('pending'),
      v.literal('signed'),
      v.literal('declined'),
      v.literal('expired'),
      v.literal('void'),
    ),
    method: v.union(v.literal('electronic'), v.literal('wet-ink'), v.literal('one-time-code')),
    signedAt: v.optional(v.number()),
    declinedAt: v.optional(v.number()),
    declineReason: v.optional(v.string()),
    ipAddress: v.optional(v.string()),
    userAgent: v.optional(v.string()),
    requestedByUserId: v.id('users'),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agreement', ['agreementId'])
    .index('by_agency', ['agencyId'])
    .index('by_status', ['status'])
    .index('by_signer', ['signerUserId']),

  /**
   * A payment made on a deal.
   *
   * The deposit, the instalments and the final payment are all tracked here,
   * so the last one can be waited for rather than assumed.
   */
  transactionPayments: defineTable({
    agencyId: v.id('agencies'),
    transactionId: v.id('transactions'),
    agreementId: v.optional(v.id('agreements')),
    kind: v.union(
      v.literal('deposit'),
      v.literal('first-payment'),
      v.literal('instalment'),
      v.literal('final-payment'),
      v.literal('balance'),
      v.literal('commission'),
      v.literal('other'),
    ),
    amount: v.number(),
    currency,
    status: v.union(
      v.literal('scheduled'),
      v.literal('due'),
      v.literal('partially-paid'),
      v.literal('paid'),
      v.literal('overdue'),
      v.literal('failed'),
      v.literal('refunded'),
    ),
    dueDate: v.optional(v.number()),
    /** How much has been received against this payment. */
    amountPaid: v.number(),
    paidAt: v.optional(v.number()),
    method: v.optional(v.string()),
    reference: v.optional(v.string()),
    recordedByUserId: v.optional(v.id('users')),
    notes: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_transaction', ['transactionId'])
    .index('by_agency', ['agencyId'])
    .index('by_agency_status', ['agencyId', 'status'])
    .index('by_agreement', ['agreementId']),

  /**
   * A branch of an agency.
   *
   * An agency starts with one branch — its head office — and an Enterprise
   * agency may run more. The branch is where an agency's people sit and which
   * listings belong to, so it is a record rather than a setting.
   */
  agencyBranches: defineTable({
    agencyId: v.id('agencies'),
    name: v.string(),
    /** The branch's own reference, e.g. "KLA-01". */
    code: v.optional(v.string()),
    address: v.optional(v.string()),
    district: v.optional(district),
    phone: v.optional(v.string()),
    email: v.optional(v.string()),
    /** Whether this is the agency's head office. */
    isHeadOffice: v.boolean(),
    isActive: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_agency_active', ['agencyId', 'isActive']),

  /**
   * A plan the platform sells.
   *
   * Plans are *configuration*, not code. The price, the allowances and the
   * capabilities are all values in this table, so a platform administrator can
   * change what is sold without a deployment — and can add a plan the platform
   * has never heard of.
   *
   * The three plans the platform ships with (Starter, Professional, Enterprise)
   * are rows in this table, not branches in the code.
   */
  plans: defineTable({
    /** The stable identifier used in URLs and API calls, e.g. "professional". */
    code: v.string(),
    /** The name shown in the interface, e.g. "Professional". */
    name: v.string(),
    /** One line describing who the plan is for. */
    description: v.string(),
    /** The bullet points shown on the pricing page. */
    features: v.array(v.string()),
    /**
     * The plan's position in the ladder.
     *
     * Upgrading means moving to a higher rank; downgrading means moving to a
     * lower one. The rank decides what "upgrade" means, so the price may be
     * set however the administrator likes.
     */
    rank: v.number(),
    /** Whether the plan may be bought right now. */
    isActive: v.boolean(),
    /** Whether the plan appears on the public pricing page. */
    isPublic: v.boolean(),
    /** The price of one month on this plan. */
    monthlyPrice: v.number(),
    /** The price of one year on this plan. */
    annualPrice: v.number(),
    currency,
    /** How long a trial on this plan lasts, in days. Zero means no trial. */
    trialDays: v.number(),
    /** How long a lapsed subscription stays read-only before it expires. */
    gracePeriodDays: v.number(),
    /** The countable allowances this plan sets. Null means unlimited. */
    limits: v.object({
      maxProperties: v.union(v.number(), v.null()),
      maxActiveListings: v.union(v.number(), v.null()),
      maxTeamMembers: v.union(v.number(), v.null()),
      maxBranches: v.union(v.number(), v.null()),
      maxLandlords: v.union(v.number(), v.null()),
      maxViewingsPerMonth: v.union(v.number(), v.null()),
      maxReportExportsPerMonth: v.union(v.number(), v.null()),
    }),
    /** The capabilities this plan unlocks. */
    capabilities: v.array(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_code', ['code'])
    .index('by_rank', ['rank'])
    .index('by_active', ['isActive']),

  /**
   * The agency's subscription to the platform.
   *
   * Only an agency owner may change it, and every change is audited.
   *
   * The plan's price and allowances are *copied* onto the subscription when it
   * is taken, so that a later change to the plan's catalogue cannot rewrite
   * what an agency was sold. The copies are what the subscription is judged
   * against; the plan is what the catalogue shows.
   */
  subscriptions: defineTable({
    agencyId: v.id('agencies'),
    /** The plan the agency is on. */
    planId: v.id('plans'),
    /** The plan's code, kept for readability and for reporting. */
    planCode: v.string(),
    /** The plan's name, kept so a renamed plan does not rewrite history. */
    planName: v.string(),
    status: v.union(
      v.literal('trialing'),
      v.literal('active'),
      v.literal('past-due'),
      v.literal('grace'),
      v.literal('cancelled'),
      v.literal('expired'),
    ),
    billingCycle: v.union(v.literal('monthly'), v.literal('annual')),
    /** The price paid for the current period. */
    amount: v.number(),
    currency,
    /** The allowances in force, copied from the plan when it was taken. */
    limits: v.object({
      maxProperties: v.union(v.number(), v.null()),
      maxActiveListings: v.union(v.number(), v.null()),
      maxTeamMembers: v.union(v.number(), v.null()),
      maxBranches: v.union(v.number(), v.null()),
      maxLandlords: v.union(v.number(), v.null()),
      maxViewingsPerMonth: v.union(v.number(), v.null()),
      maxReportExportsPerMonth: v.union(v.number(), v.null()),
    }),
    /** The capabilities in force, copied from the plan when it was taken. */
    capabilities: v.array(v.string()),
    currentPeriodStart: v.number(),
    currentPeriodEnd: v.number(),
    /** When the trial ends. Absent when the plan has no trial. */
    trialEndsAt: v.optional(v.number()),
    /** When the grace period ends. Absent while the subscription is healthy. */
    gracePeriodEndsAt: v.optional(v.number()),
    providerCustomerId: v.optional(v.string()),
    providerSubscriptionId: v.optional(v.string()),
    /** When the agency asked to cancel. */
    cancelledAt: v.optional(v.number()),
    /**
     * Whether the cancellation waits for the end of the period.
     *
     * A cancellation that waits lets the agency use what it has paid for
     * until the period ends; one that takes effect at once ends the period
     * there and then.
     */
    cancelAtPeriodEnd: v.boolean(),
    /** A plan change that takes effect when the current period ends. */
    scheduledChange: v.optional(
      v.object({
        planId: v.id('plans'),
        planCode: v.string(),
        kind: v.union(v.literal('upgrade'), v.literal('downgrade')),
        effectiveAt: v.number(),
        amount: v.number(),
        currency,
        billingCycle: v.union(v.literal('monthly'), v.literal('annual')),
      }),
    ),
    /** How many times the subscription has been renewed. */
    renewalCount: v.number(),
    /** When the last confirmed payment landed. */
    lastPaymentAt: v.optional(v.number()),
    /** Trial reminder offsets already delivered, stored to prevent duplicates. */
    trialReminderDaysSent: v.optional(v.array(v.number())),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_agency_status', ['agencyId', 'status'])
    .index('by_plan', ['planId'])
    .index('by_status', ['status'])
    .index('by_period_end', ['currentPeriodEnd']),

  /**
   * A bill for one period of a subscription.
   *
   * The invoice says what is owed. It is kept apart from the payment that
   * settles it, the same way the rent invoices are kept apart from the rent
   * payments: an invoice that has been paid is not the same record as the
   * money that moved.
   */
  subscriptionInvoices: defineTable({
    agencyId: v.id('agencies'),
    subscriptionId: v.id('subscriptions'),
    /** The platform's own reference, e.g. "SUB-2026-000042". */
    invoiceNumber: v.string(),
    planId: v.id('plans'),
    planCode: v.string(),
    planName: v.string(),
    billingCycle: v.union(v.literal('monthly'), v.literal('annual')),
    periodStart: v.number(),
    periodEnd: v.number(),
    amount: v.number(),
    currency,
    status: v.union(
      v.literal('draft'),
      v.literal('issued'),
      v.literal('paid'),
      v.literal('void'),
      v.literal('uncollectible'),
    ),
    /** The individual charges that make up the amount. */
    lineItems: v.array(
      v.object({
        description: v.string(),
        amount: v.number(),
        quantity: v.optional(v.number()),
      }),
    ),
    issuedAt: v.optional(v.number()),
    dueAt: v.optional(v.number()),
    paidAt: v.optional(v.number()),
    /** The payment that settled the invoice. */
    paymentId: v.optional(v.id('subscriptionPayments')),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_subscription', ['subscriptionId'])
    .index('by_agency_status', ['agencyId', 'status'])
    .index('by_number', ['invoiceNumber'])
    .index('by_period_end', ['periodEnd']),

  /**
   * A payment made against a subscription invoice.
   *
   * The payment is the transaction that records money changing hands. It is
   * verified against the provider's own confirmation before it settles an
   * invoice, and the evidence is kept so an operator can prove a subscription
   * was paid for without trusting the row that says it was.
   */
  subscriptionPayments: defineTable({
    agencyId: v.id('agencies'),
    subscriptionId: v.id('subscriptions'),
    invoiceId: v.optional(v.id('subscriptionInvoices')),
    amount: v.number(),
    currency,
    /** The provider that took the money, e.g. "mtn-momo". */
    provider: v.string(),
    /** The provider's own reference for the payment. */
    providerReference: v.string(),
    /**
     * How the agency paid.
     *
     * Every method the app takes itself. There is no "recorded by the platform"
     * method, because that is how money that never moved gets recorded as
     * though it had.
     */
    method: v.union(v.literal('mobile-money'), v.literal('bank-transfer'), v.literal('card')),
    status: v.union(
      v.literal('pending'),
      v.literal('verified'),
      v.literal('failed'),
      v.literal('refunded'),
    ),
    /** The evidence that the payment was real. */
    verification: v.optional(
      v.object({
        provider: v.string(),
        providerReference: v.string(),
        digest: v.string(),
        signatureValid: v.boolean(),
        verifiedAt: v.number(),
      }),
    ),
    /** The digest of the provider callback, for replay detection. */
    callbackDigest: v.optional(v.string()),
    paidAt: v.optional(v.number()),
    verifiedAt: v.optional(v.number()),
    failureReason: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_subscription', ['subscriptionId'])
    .index('by_invoice', ['invoiceId'])
    .index('by_provider_reference', ['provider', 'providerReference'])
    .index('by_digest', ['callbackDigest'])
    .index('by_status', ['status']),

  /**
   * What happened to a subscription.
   *
   * The subscription's own record says where it is now; this table says how it
   * got there. It is append-only, and every entry names the plan and status
   * on both sides of the change so that any step can be explained.
   */
  subscriptionEvents: defineTable({
    agencyId: v.id('agencies'),
    subscriptionId: v.id('subscriptions'),
    type: v.union(
      v.literal('registered'),
      v.literal('trial-started'),
      v.literal('trial-ended'),
      v.literal('renewed'),
      v.literal('upgraded'),
      v.literal('downgraded'),
      v.literal('change-scheduled'),
      v.literal('change-applied'),
      v.literal('cancelled'),
      v.literal('resumed'),
      v.literal('payment-recorded'),
      v.literal('payment-verified'),
      v.literal('payment-failed'),
      v.literal('entered-grace'),
      v.literal('expired'),
      v.literal('invoice-issued'),
    ),
    fromPlanCode: v.optional(v.string()),
    toPlanCode: v.optional(v.string()),
    fromStatus: v.optional(
      v.union(
        v.literal('trialing'),
        v.literal('active'),
        v.literal('past-due'),
        v.literal('grace'),
        v.literal('cancelled'),
        v.literal('expired'),
      ),
    ),
    toStatus: v.optional(
      v.union(
        v.literal('trialing'),
        v.literal('active'),
        v.literal('past-due'),
        v.literal('grace'),
        v.literal('cancelled'),
        v.literal('expired'),
      ),
    ),
    amount: v.optional(v.number()),
    currency: v.optional(currency),
    /** The account that caused the event, when a person did. */
    actorUserId: v.optional(v.id('users')),
    /** Any detail worth keeping, free of secrets. */
    metadata: v.optional(v.any()),
    createdAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_subscription', ['subscriptionId'])
    .index('by_agency_created', ['agencyId', 'createdAt'])
    .index('by_type', ['type']),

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

  /** Short-lived, password-verified challenge required before privileged MFA. */
  privilegedMfaChallenges: defineTable({
    userId: v.id('users'),
    tokenHash: v.string(),
    expiresAt: v.number(),
    attempts: v.number(),
    createdAt: v.number(),
    consumedAt: v.optional(v.number()),
  })
    .index('by_token_hash', ['tokenHash'])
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

  /** Hashed identifiers used to limit requests for one-time codes. */
  authRequestAttempts: defineTable({
    identifierHash: v.string(),
    createdAt: v.number(),
  }).index('by_identifier_hash_created', ['identifierHash', 'createdAt']),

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
      v.literal('mfa-challenge-issued'),
      v.literal('mfa-verified'),
      v.literal('mfa-failed'),
      v.literal('sign-out'),
      v.literal('sign-in-failed'),
      v.literal('account-locked'),
      v.literal('otp-requested'),
      v.literal('otp-verified'),
      v.literal('otp-failed'),
      v.literal('otp-delivery-failed'),
      v.literal('password-reset-requested'),
      v.literal('password-reset-delivery-failed'),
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
   * Two counters are counted from this table: one keyed by the identifier,
   * which locks a single account, and one keyed by the address the request
   * came from, which locks a single host. The `by_ip` index is what makes
   * the second one cheap.
   */
  loginAttempts: defineTable({
    /**
     * The email address or phone number that was tried.
     *
     * Stored in its canonical form, so one account has exactly one bucket.
     */
    identifier: v.string(),
    /** The address the request came from, when the caller said. */
    ipAddress: v.optional(v.string()),
    success: v.boolean(),
    createdAt: v.number(),
  })
    .index('by_identifier', ['identifier'])
    .index('by_ip', ['ipAddress'])
    .index('by_created_at', ['createdAt']),

  /**
   * The counters that throttle the public forms.
   *
   * The contact form, the enquiry form and the view counter are the three
   * places where a stranger can write to the database without an account.
   * They are open on purpose, and an open door still needs a lock —
   * without one, a script can fill the support inbox, bury an agent in
   * enquiries, or inflate a listing's view count until the number means
   * nothing.
   *
   * Two counters are counted from this table: one keyed by the identity the
   * form names, which holds one person to a sensible number of messages,
   * and one keyed by the address the request came from, which holds one
   * host to a sensible number of messages however many names it uses.
   */
  publicWriteAttempts: defineTable({
    /** Which form the write came from. */
    kind: v.union(
      v.literal('contact'),
      v.literal('inquiry'),
      v.literal('view'),
      v.literal('viewing-pass'),
    ),
    /**
     * The identity the write was made under, in its canonical form.
     *
     * Absent when the form asks for nothing that identifies the writer —
     * a view, for instance, which is counted against the address alone.
     */
    identifier: v.optional(v.string()),
    /** The address the write came from, when the caller said. */
    ipAddress: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index('by_kind_identifier', ['kind', 'identifier'])
    .index('by_kind_address', ['kind', 'ipAddress'])
    .index('by_kind_identifier_created', ['kind', 'identifier', 'createdAt'])
    .index('by_kind_address_created', ['kind', 'ipAddress', 'createdAt']),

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
    /**
     * How the payer paid.
     *
     * Every method the app takes itself — a pass bought by handing money over
     * is a pass the platform has only somebody's word for.
     */
    method: v.union(v.literal('mobile-money'), v.literal('card'), v.literal('bank-transfer')),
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
      v.literal('viewing-fee'),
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
    /**
     * Where the line came from.
     *
     * `manual` means an operator transcribed a provider report into the
     * reconciliation — it says how the *record* was written, not how the payer
     * paid. Every payment the payer made is still one the app took.
     */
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
    /**
     * The reference a customer receives after the viewing payment settles.
     * Until settlement, the payment reference is used only to check payment
     * status and does not grant access to the viewing or directions.
     */
    accessCode: v.optional(v.string()),
    /** When the paid viewing access code and directions stop being valid. */
    accessExpiresAt: v.optional(v.number()),
    /**
     * The payment that paid for this viewing.
     *
     * A free viewing has no payment: the customer asks and the agency
     * confirms. A paid viewing has one, and it settles before the booking is
     * confirmed.
     */
    paymentId: v.optional(v.id('paymentTransactions')),
    /** What the customer was charged for this viewing, in shillings. */
    viewingFee: v.optional(v.number()),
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
    .index('by_access_code', ['accessCode'])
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

  /** One Expo push destination registered by a signed-in device. */
  pushTokens: defineTable({
    userId: v.id('users'),
    token: v.string(),
    platform: v.union(v.literal('ios'), v.literal('android'), v.literal('web')),
    deviceName: v.optional(v.string()),
    isActive: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_user', ['userId'])
    .index('by_token', ['token']),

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

  /* ---------------------------------------------------------------------- */
  /* AI assistants and automation                                            */
  /* ---------------------------------------------------------------------- */

  /**
   * A conversation with one of the assistants.
   *
   * The customer assistant and the agency assistant share the table because
   * they share the same shape: a thread of messages, the records the thread
   * was about, and the person who started it.
   */
  aiConversations: defineTable({
    /** Which assistant the conversation is with. */
    surface: v.union(v.literal('customer'), v.literal('agency')),
    /** The agency the conversation belongs to, for agency conversations. */
    agencyId: v.optional(v.id('agencies')),
    /** The signed-in person, when there is one. */
    userId: v.optional(v.id('users')),
    /** A short label for the thread, written from the first question. */
    title: v.string(),
    /** The records the conversation was about, when it was about records. */
    recordIds: v.optional(v.array(v.string())),
    /** What the assistant is configured to do, e.g. "search" or "analytics". */
    task: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_user', ['userId'])
    .index('by_surface', ['surface']),

  /**
   * One turn in a conversation.
   *
   * The assistant's turns keep the facts they were built on, so an answer can
   * be checked later against the records it claimed to describe.
   */
  aiMessages: defineTable({
    conversationId: v.id('aiConversations'),
    /** Who wrote this turn. */
    role: v.union(v.literal('user'), v.literal('assistant')),
    /** What was said. */
    content: v.string(),
    /**
     * What the assistant understood, for a customer turn.
     *
     * Held as free-form JSON so the shape of an interpretation can change
     * without a schema migration.
     */
    interpretation: v.optional(v.any()),
    /** The records the answer was built from. */
    recordIds: v.optional(v.array(v.string())),
    /** Whether a model wrote this turn, or the platform composed it. */
    wasGenerated: v.optional(v.boolean()),
    /**
     * Whether the answer was checked against the records.
     *
     * A generated turn that failed the check is kept, with the failure
     * recorded, because a silent correction hides a problem that an operator
     * needs to see.
     */
    wasGrounded: v.optional(v.boolean()),
    /** What the grounding check found, when it found something. */
    groundingIssues: v.optional(v.array(v.string())),
    createdAt: v.number(),
  })
    .index('by_conversation', ['conversationId'])
    .index('by_created_at', ['createdAt']),

  /**
   * What a model call cost.
   *
   * One row per call. The table is append-only, because a cost report that
   * can be edited is not a cost report.
   */
  aiUsage: defineTable({
    /** The agency the call was billed to, for agency features. */
    agencyId: v.optional(v.id('agencies')),
    /** The person who made the call. */
    userId: v.optional(v.id('users')),
    /** Which job the call did. */
    feature: v.string(),
    /** Which provider answered. */
    provider: v.string(),
    /** Which model answered. */
    model: v.string(),
    /** The prompt tokens the call used. */
    inputTokens: v.number(),
    /** The completion tokens the call produced. */
    outputTokens: v.number(),
    /** What the call cost, in US dollars. */
    costUsd: v.number(),
    /** Whether a model was called at all. */
    wasLive: v.optional(v.boolean()),
    /** Whether the answer was checked against the records. */
    wasGrounded: v.optional(v.boolean()),
    createdAt: v.number(),
  })
    .index('by_agency_created', ['agencyId', 'createdAt'])
    .index('by_feature_created', ['feature', 'createdAt'])
    .index('by_created_at', ['createdAt']),

  /**
   * The limits on what may be spent on models.
   *
   * One row for the deployment, and one per agency that has set its own
   * budget. The deployment row is the one without an agency.
   */
  aiCostControls: defineTable({
    /** The agency this budget belongs to. Absent for the deployment budget. */
    agencyId: v.optional(v.id('agencies')),
    /** The most that may be spent in a day, in US dollars. */
    dailyLimitUsd: v.number(),
    /** The most that may be spent in a month, in US dollars. */
    monthlyLimitUsd: v.number(),
    /** The most one call may cost, in US dollars. */
    perCallLimitUsd: v.number(),
    /** The most tokens one call may produce. */
    maxOutputTokens: v.number(),
    /** Whether model use is switched off. */
    isPaused: v.optional(v.boolean()),
    /** Which provider the deployment talks to. */
    providerId: v.optional(v.string()),
    /** Which model it talks to. */
    model: v.optional(v.string()),
    /** The price of a million input tokens, in US dollars. */
    inputPricePerMillionUsd: v.optional(v.number()),
    /** The price of a million output tokens, in US dollars. */
    outputPricePerMillionUsd: v.optional(v.number()),
    updatedAt: v.number(),
  }).index('by_agency', ['agencyId']),

  /**
   * An action the assistant proposed that a person has to sign off.
   *
   * Anything that moves money or says something binding has to pass through
   * here first. The assistant may draft it; it may not commit it.
   */
  aiApprovals: defineTable({
    agencyId: v.id('agencies'),
    /** What kind of decision this is. */
    kind: v.union(
      v.literal('financial'),
      v.literal('legal'),
      v.literal('customer-message'),
      v.literal('listing-change'),
    ),
    /** What the assistant wants done, in words. */
    title: v.string(),
    /** The detail behind the request. */
    detail: v.string(),
    /** The machine-readable proposal. */
    payload: v.optional(v.any()),
    /** The records the proposal touches. */
    recordIds: v.optional(v.array(v.string())),
    /** Where the proposal came from. */
    source: v.union(v.literal('assistant'), v.literal('automation'), v.literal('agency')),
    /** The assistant run that produced it. */
    runId: v.optional(v.id('automationRuns')),
    /** The person who raised it. */
    requestedByUserId: v.optional(v.id('users')),
    /** How far it has got. */
    status: v.union(
      v.literal('pending'),
      v.literal('approved'),
      v.literal('rejected'),
      v.literal('expired'),
    ),
    /** The person who decided. */
    decidedByUserId: v.optional(v.id('users')),
    /** When the decision was taken. */
    decidedAt: v.optional(v.number()),
    /** Why the decision went the way it did. */
    decisionNote: v.optional(v.string()),
    /** When the request was raised. */
    createdAt: v.number(),
  })
    .index('by_agency_status', ['agencyId', 'status'])
    .index('by_agency_created', ['agencyId', 'createdAt'])
    .index('by_status', ['status']),

  /**
   * A configurable workflow.
   *
   * The kind says what wakes the workflow up; the configuration says what it
   * does when it wakes.
   */
  automationWorkflows: defineTable({
    agencyId: v.id('agencies'),
    /** What wakes this workflow up. */
    kind: v.union(
      v.literal('new-enquiry'),
      v.literal('viewing-reminder'),
      v.literal('payment-confirmation'),
      v.literal('rent-reminder'),
      v.literal('lease-expiry'),
      v.literal('follow-up'),
      v.literal('subscription-renewal'),
    ),
    /** Whether the workflow is running. */
    isEnabled: v.boolean(),
    /** What the workflow does, as free-form JSON. */
    config: v.optional(v.any()),
    /** How long to wait before acting, in minutes. */
    delayMinutes: v.optional(v.number()),
    /** The last time the workflow ran. */
    lastRunAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_agency_kind', ['agencyId', 'kind']),

  /**
   * One run of a workflow.
   *
   * Every run is recorded, including the ones that did nothing, because a
   * workflow that quietly stopped running is the kind of thing nobody notices
   * until a customer complains.
   */
  automationRuns: defineTable({
    workflowId: v.id('automationWorkflows'),
    agencyId: v.id('agencies'),
    /** The records the run looked at. */
    recordIds: v.optional(v.array(v.string())),
    /** How far it got. */
    status: v.union(
      v.literal('running'),
      v.literal('completed'),
      v.literal('skipped'),
      v.literal('failed'),
    ),
    /** What the run did. */
    actionsTaken: v.optional(v.array(v.string())),
    /** The approvals the run raised. */
    approvalIds: v.optional(v.array(v.id('aiApprovals'))),
    /** The notifications the run wrote. */
    notificationIds: v.optional(v.array(v.id('notifications'))),
    /** Why it stopped, when it stopped early. */
    error: v.optional(v.string()),
    startedAt: v.number(),
    finishedAt: v.optional(v.number()),
  })
    .index('by_workflow', ['workflowId'])
    .index('by_agency_started', ['agencyId', 'startedAt'])
    .index('by_status', ['status']),

  // -----------------------------------------------------------------------
  // Platform administration
  //
  // These three tables belong to WEB INFO-NET itself rather than to any one
  // agency. They are the platform's own record of what it has decided, what
  // it has noticed and how it has been configured.
  // -----------------------------------------------------------------------

  /**
   * A case the platform is adjudicating between two parties.
   *
   * A dispute is the platform's own record, not a copy of somebody else's.
   * That is why it carries its own copy of the complainant's account rather
   * than a pointer into an agency's tables: the case must still make sense
   * when the agency has moved on, and it must be readable by the people
   * deciding it.
   */
  disputes: defineTable({
    /** The agency whose record the dispute touches. */
    agencyId: v.id('agencies'),
    kind: disputeKind,
    status: disputeStatus,
    /** The headline the complainant gave the case. */
    subject: v.string(),
    /** The complainant's account of what happened. */
    description: v.string(),
    /** What the complainant is asking for. */
    requestedOutcome: v.string(),
    /** The platform's own account of what happened. */
    resolutionNote: v.optional(v.string()),
    /** How the case ended, once it has. */
    resolution: v.optional(disputeResolution),
    /** The kind of record the dispute is about, e.g. "paymentTransaction". */
    relatedType: v.optional(v.string()),
    /** The record the dispute is about. */
    relatedId: v.optional(v.string()),
    /** The user who raised the dispute. */
    raisedByUserId: v.optional(v.id('users')),
    /** The platform staff member who owns the case. */
    assignedToUserId: v.optional(v.id('users')),
    /** The amount at stake, in the smallest unit of the currency. */
    amountAtStake: v.optional(v.number()),
    currency: v.optional(v.string()),
    /** The respondent's chance of being heard before a deadline. */
    respondentResponseDueAt: v.optional(v.number()),
    /** When the platform staff member last touched the case. */
    lastActivityAt: v.number(),
    resolvedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_agency', ['agencyId'])
    .index('by_agency_status', ['agencyId', 'status'])
    .index('by_status', ['status'])
    .index('by_kind_status', ['kind', 'status'])
    .index('by_assignee', ['assignedToUserId'])
    .index('by_raised_by', ['raisedByUserId'])
    .index('by_created', ['createdAt']),

  /**
   * A pattern that fraud monitoring noticed.
   *
   * The record is kept after the pattern stops, because the question "did we
   * already look at this?" is one that has to be answerable. The signal
   * carries its own evidence so that the person triaging it does not have to
   * go and find the numbers again.
   */
  fraudSignals: defineTable({
    kind: fraudSignalKind,
    severity: fraudSignalSeverity,
    status: fraudSignalStatus,
    /** The one-line description shown in the queue. */
    summary: v.string(),
    /** The detail: what the rule saw and where it saw it. */
    evidence: v.string(),
    /** The agency the signal concerns. */
    agencyId: v.optional(v.id('agencies')),
    /** The user the signal concerns. */
    subjectUserId: v.optional(v.id('users')),
    /** The record the signal concerns. */
    relatedType: v.optional(v.string()),
    relatedId: v.optional(v.string()),
    /** How many times the pattern has been seen. */
    occurrences: v.number(),
    /** The platform staff member handling the signal. */
    assignedToUserId: v.optional(v.id('users')),
    /** What was done about it. */
    resolutionNote: v.optional(v.string()),
    firstSeenAt: v.number(),
    lastSeenAt: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_status', ['status'])
    .index('by_severity_status', ['severity', 'status'])
    .index('by_kind', ['kind'])
    .index('by_agency', ['agencyId'])
    .index('by_subject', ['subjectUserId'])
    .index('by_assignee', ['assignedToUserId'])
    .index('by_last_seen', ['lastSeenAt']),

  /**
   * One of the platform's settings.
   *
   * The key is one of a fixed list, so the platform cannot grow a settings
   * table full of things nobody chose to put there. Every change is written
   * to the audit trail, so the record of who changed what survives the change
   * itself.
   */
  platformConfig: defineTable({
    key: platformConfigKey,
    /** The value, kept as JSON so a boolean and a number share one column. */
    value: v.union(v.boolean(), v.number(), v.string()),
    /** What the setting does, shown beside it in the administration screen. */
    description: v.string(),
    /** The kind of value the setting holds, for validation. */
    valueType: v.union(v.literal('boolean'), v.literal('number'), v.literal('string')),
    /** Where the setting came from, for the audit trail. */
    updatedByUserId: v.optional(v.id('users')),
    updatedAt: v.number(),
  }).index('by_key', ['key']),
});
