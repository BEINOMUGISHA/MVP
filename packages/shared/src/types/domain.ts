/**
 * Core domain model.
 *
 * These interfaces mirror the Convex schema one-to-one so a value returned by
 * a Convex query can be handed straight to a React component without a
 * translation layer.
 */
import type {
  Amenity,
  AvailabilityStatus,
  Currency,
  FurnishingLevel,
  ListingStatus,
  Negotiability,
  PaymentPeriod,
  PropertyType,
  TransactionType,
  VerificationStatus,
} from '../constants/property.js';
import type { District } from '../constants/uganda.js';
import type { InAppPaymentMethod } from '../payments.js';

/**
 * Platform roles — held by staff of the platform itself, not by an agency.
 *
 * They are kept apart from the agency roles because they are the only roles
 * that may read across the tenant boundary. `platform-support-admin` is the
 * narrower of the two: it can look into an agency's data to answer a support
 * ticket, but it cannot change platform configuration or delete an agency.
 */
export const PLATFORM_ROLES = ['platform-super-admin', 'platform-support-admin'] as const;

export type PlatformRole = (typeof PLATFORM_ROLES)[number];

/**
 * Roles a user can hold inside an agency.
 *
 * These are the roles that appear on an agency membership. A user may hold
 * more than one membership — one per agency — and each membership carries its
 * own role, so the same person can be an owner in one agency and an ordinary
 * agent in another.
 */
export const AGENCY_ROLES = [
  'agent',
  'property-manager',
  'agency-manager',
  'agency-admin',
  'agency-owner',
] as const;

export type AgencyRole = (typeof AGENCY_ROLES)[number];

/**
 * Roles held by people who use the platform but never work for an agency.
 *
 * They are outside the tenant boundary: they only ever see their own records.
 */
export const CUSTOMER_ROLES = ['customer', 'buyer', 'property-seeker'] as const;

export type CustomerRole = (typeof CUSTOMER_ROLES)[number];

/**
 * Every role a platform account can hold.
 *
 * `customer` and `platform-admin` are the original roles and are kept so that
 * existing accounts keep working. `platform-admin` is treated as an alias of
 * the read-only platform staff policy; only `platform-super-admin` can make
 * privileged platform decisions.
 */
export const USER_ROLES = [
  'platform-super-admin',
  'platform-support-admin',
  'platform-admin',
  'agency-owner',
  'agency-admin',
  'agency-manager',
  'property-manager',
  'agent',
  'landlord',
  'tenant',
  'buyer',
  'property-seeker',
  'customer',
] as const;

export type UserRole = (typeof USER_ROLES)[number];

/** True when the role is held by platform staff. */
export function isPlatformRole(role: UserRole): role is PlatformRole | 'platform-admin' {
  return (
    role === 'platform-super-admin' ||
    role === 'platform-support-admin' ||
    role === 'platform-admin'
  );
}

/** True when the role is held by an agency's staff. */
export function isAgencyRole(role: UserRole): role is AgencyRole {
  return (AGENCY_ROLES as readonly string[]).includes(role);
}

/** True when the role belongs to a person who never works for an agency. */
export function isCustomerRole(role: UserRole): role is CustomerRole {
  return (CUSTOMER_ROLES as readonly string[]).includes(role);
}

/** A person with an account on the platform. */
export interface User {
  _id: string;
  _creationTime: number;
  email: string;
  phone: string;
  fullName: string;
  role: UserRole;
  avatarUrl?: string;
  isVerified: boolean;
  isSuspended: boolean;
  /** Set when the user has completed identity verification. */
  kycStatus: 'unverified' | 'pending' | 'verified' | 'rejected';
  createdAt: number;
  updatedAt: number;
}

/** A property agency — the tenant boundary for all agency data. */
export interface Agency {
  _id: string;
  _creationTime: number;
  name: string;
  slug: string;
  description?: string;
  logoUrl?: string;
  coverUrl?: string;
  contactEmail: string;
  contactPhone: string;
  /** Physical address of the agency office. */
  address?: string;
  district?: District;
  /** Whether the agency is a verified business on the platform. */
  isVerified: boolean;
  isActive: boolean;
  /** Agent commission rate as a percentage, e.g. 5 for 5%. */
  commissionRate: number;
  createdAt: number;
  updatedAt: number;
}

/** Membership of a user within an agency, with agency-specific permissions. */
export interface AgentProfile {
  _id: string;
  _creationTime: number;
  userId: string;
  agencyId: string;
  /** URL-friendly identifier used by the public agent profile page. */
  slug?: string;
  title?: string;
  /** Short biography shown on the public agent profile. */
  bio?: string;
  /** Areas of the market this agent specialises in. */
  specialisations?: string[];
  /**
   * Roles granted inside this agency.
   *
   * A mirror of the agency membership, kept so the public agent profile can
   * show a title badge. It is presentation only — authorisation always reads
   * the membership, never this field.
   */
  roles: AgencyRole[];
  /** This agent may publish and manage listings for the agency. */
  canManageListings: boolean;
  /** This agent may manage other agents and agency settings. */
  canManageTeam: boolean;
  isActive: boolean;
  createdAt: number;
  updatedAt: number;
}

/** The person or company that owns the property being advertised. */
export interface Landlord {
  name: string;
  phone: string;
  email?: string;
}

/** A property advertisement or managed asset. */
export interface Property {
  _id: string;
  _creationTime: number;
  agencyId: string;
  agentId: string;

  title: string;
  /** URL-friendly identifier used by the public listing page. */
  slug?: string;
  /**
   * The agency's own reference for the property, e.g. "WIN-KLA-00421".
   *
   * Agencies quote this to their clients and it appears on the title deed
   * paperwork, so it has to be unique within the agency.
   */
  reference?: string;
  description: string;
  propertyType: PropertyType;
  transactionType: TransactionType;
  status: ListingStatus;

  price?: number;
  /** Rent amount in the listing's own currency. */
  rentAmount?: number;
  /** The currency the price and rent are quoted in. */
  currency: Currency;
  /** How often rent is collected. */
  paymentPeriod?: PaymentPeriod;
  /** Whether the asking price can be negotiated. */
  negotiability: Negotiability;

  bedrooms: number;
  bathrooms: number;
  /** Property area in square metres. */
  sizeSqm?: number;
  plotSizeSqm?: number;
  /** Number of parking spaces included with the property. */
  parkingSpaces: number;
  /** How furnished the property is. */
  furnishing: FurnishingLevel;

  district: District;
  /** The city or town the property sits in. */
  city?: string;
  /** Neighbourhood / area name, e.g. "Ntinda", "Kololo". */
  area?: string;
  address?: string;
  latitude?: number;
  longitude?: number;

  /** When the property can be occupied. */
  availabilityStatus: AvailabilityStatus;
  /** The date the property becomes available, when it is not available now. */
  availableFrom?: number;

  /** The property owner. Absent when the agency manages it on the owner's behalf. */
  landlord?: Landlord;

  amenities: Amenity[];
  /** Maximum number of images stored per property. */
  imageUrls: string[];
  /** Video tours attached to the listing. */
  videoUrls: string[];

  /** Denormalised counters, maintained server-side for cheap sorting. */
  viewCount: number;
  inquiryCount: number;
  favoriteCount: number;

  isFeatured: boolean;
  isVerified: boolean;
  /** How far the listing has been through verification. */
  verificationStatus: VerificationStatus;
  /**
   * Whether the listing has been withdrawn by the agency.
   *
   * An archived listing keeps its place in the agency's portfolio but leaves
   * the public search results.
   */
  isArchived: boolean;
  /** When the listing was archived. */
  archivedAt?: number;
  publishedAt?: number;
  expiresAt?: number;
  createdAt: number;
  updatedAt: number;
}

/** What a piece of media attached to a listing is. */
export type PropertyMediaKind = 'image' | 'video';

/**
 * A single image or video attached to a listing.
 *
 * Media is held in its own table rather than as bare URL arrays so the
 * platform can keep the ordering, the captions and the derived thumbnails
 * alongside it. The `properties` table still carries a denormalised
 * `imageUrls` array so cards can render without a second round trip.
 */
export interface PropertyMedia {
  _id: string;
  _creationTime: number;
  agencyId: string;
  propertyId: string;
  kind: PropertyMediaKind;
  /** The original file in Convex storage, or a remote URL for legacy media. */
  storageId?: string;
  url: string;
  /** Actual low-resolution preview file; absent on legacy/web uploads. */
  thumbnailUrl?: string;
  thumbnailStorageId?: string;
  thumbnailSizeBytes?: number;
  /** The width of the original, in pixels. */
  width?: number;
  /** The height of the original, in pixels. */
  height?: number;
  /** The size of the original file, in bytes. */
  sizeBytes?: number;
  mimeType?: string;
  caption?: string;
  /** Position in the gallery. Lower numbers come first. */
  position: number;
  /** Set when this image is the cover shown on cards. */
  isCover: boolean;
  createdAt: number;
}

/**
 * A set of listings a visitor is comparing side by side.
 *
 * The comparison is stored so it survives a page reload and can be shared
 * between devices through the signed-in account.
 */
export interface PropertyComparison {
  _id: string;
  _creationTime: number;
  userId: string;
  /** The listings being compared, in the order the visitor added them. */
  propertyIds: string[];
  /** A short name the visitor gave the comparison. */
  name?: string;
  createdAt: number;
  updatedAt: number;
}

/** A listing a visitor opened, recorded so the site can show it again. */
export interface PropertyViewRecord {
  _id: string;
  _creationTime: number;
  userId: string;
  propertyId: string;
  /** When the visitor opened the listing. */
  viewedAt: number;
}

/** A search the visitor asked the platform to remember. */
export interface SavedSearch {
  _id: string;
  _creationTime: number;
  userId: string;
  name: string;
  /** The filters that were in force when the search was saved. */
  filters: Record<string, unknown>;
  /** How many listings matched when the search was saved. */
  resultCount?: number;
  createdAt: number;
  updatedAt: number;
}

/** A conversation thread started by a prospect against a property. */
export interface Inquiry {
  _id: string;
  _creationTime: number;
  propertyId: string;
  agencyId: string;
  agentId: string;
  /** The account that made the enquiry — absent for anonymous enquiries. */
  userId?: string;
  /** Contact details supplied by an anonymous visitor. */
  guestName?: string;
  guestPhone?: string;
  guestEmail?: string;
  message: string;
  /** Preferred way to be contacted. */
  contactPreference: 'phone' | 'email' | 'whatsapp';
  isRead: boolean;
  isResolved: boolean;
  createdAt: number;
  updatedAt: number;
}

/** A message sent through one of the public contact forms. */
export interface ContactMessage {
  _id: string;
  _creationTime: number;
  kind: 'contact' | 'support' | 'agency-application' | 'general';
  name: string;
  email: string;
  phone?: string;
  subject?: string;
  message: string;
  /** Free-form context, e.g. the listing the visitor was looking at. */
  context?: string;
  isRead: boolean;
  createdAt: number;
}

/** A tenant occupying a managed property. */
export interface Tenant {
  _id: string;
  _creationTime: number;
  agencyId: string;
  propertyId: string;
  userId?: string;
  fullName: string;
  phone: string;
  email?: string;
  nationalIdNumber?: string;
  createdAt: number;
  updatedAt: number;
}

/** A rental agreement between an agency and a tenant. */
export interface Lease {
  _id: string;
  _creationTime: number;
  agencyId: string;
  propertyId: string;
  tenantId: string;
  /** Rent charged per payment period, in shillings. */
  rentAmount: number;
  paymentPeriod: PaymentPeriod;
  /** Security deposit in shillings. */
  securityDeposit: number;
  startDate: number;
  endDate: number;
  /** Escalation percentage applied at each renewal. */
  escalationPercent: number;
  status: 'draft' | 'active' | 'expired' | 'terminated';
  createdAt: number;
  updatedAt: number;
}

/** A rent payment recorded against a lease. */
export interface Payment {
  _id: string;
  _creationTime: number;
  agencyId: string;
  leaseId: string;
  tenantId: string;
  amount: number;
  /** The period the payment settles, e.g. "2026-01". */
  periodStart: number;
  periodEnd: number;
  /**
   * How the money was paid.
   *
   * Every method here is one the app takes itself — there is no way to pay
   * that involves handing money over.
   */
  method: InAppPaymentMethod;
  reference?: string;
  status: 'pending' | 'completed' | 'failed' | 'reversed';
  recordedByUserId: string;
  createdAt: number;
}

/** A maintenance request raised against a managed property. */
export interface MaintenanceRequest {
  _id: string;
  _creationTime: number;
  agencyId: string;
  propertyId: string;
  tenantId: string;
  title: string;
  description: string;
  category: 'plumbing' | 'electrical' | 'structural' | 'appliance' | 'pest-control' | 'other';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'open' | 'in-progress' | 'resolved' | 'cancelled';
  estimatedCost?: number;
  resolvedAt?: number;
  createdAt: number;
  updatedAt: number;
}

/** A saved property. */
export interface Favorite {
  _id: string;
  _creationTime: number;
  userId: string;
  propertyId: string;
  createdAt: number;
}

/** A document attached to a property or lease. */
export interface PropertyDocument {
  _id: string;
  _creationTime: number;
  agencyId: string;
  propertyId: string;
  kind: 'title-deed' | 'purchase-agreement' | 'lease-agreement' | 'receipt' | 'valuation' | 'other';
  name: string;
  fileUrl: string;
  mimeType: string;
  sizeBytes: number;
  uploadedByUserId: string;
  createdAt: number;
}

/** An in-app notification. */
export interface AppNotification {
  _id: string;
  _creationTime: number;
  userId: string;
  agencyId?: string;
  type: 'inquiry' | 'listing' | 'payment' | 'lease' | 'maintenance' | 'system';
  title: string;
  body: string;
  /** Optional deep link, e.g. "/listings/abc". */
  href?: string;
  isRead: boolean;
  createdAt: number;
}

/** Immutable audit trail for privileged actions. */
export interface AuditLog {
  _id: string;
  _creationTime: number;
  agencyId?: string;
  actorUserId: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  createdAt: number;
}

/* -------------------------------------------------------------------------- */
/* Identity                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * The public-facing profile of a platform account.
 *
 * Kept apart from the account itself: the account holds the credentials and
 * the authorisation state, while the profile holds everything that is safe to
 * show to another person. The two are separate documents so that a profile
 * edit can never touch a credential.
 */
export interface Profile {
  _id: string;
  _creationTime: number;
  userId: string;
  fullName: string;
  avatarUrl?: string;
  bio?: string;
  /** Date of birth, as `YYYY-MM-DD`. */
  dateOfBirth?: string;
  addressLine?: string;
  city?: string;
  district?: District;
  country: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  preferredCurrency?: Currency;
  emailNotifications: boolean;
  smsNotifications: boolean;
  pushNotifications: boolean;
  marketingOptIn: boolean;
  createdAt: number;
  updatedAt: number;
}

/**
 * A user's membership of an agency.
 *
 * This is the authorisation record: it says which agency the person belongs
 * to, what they may do inside it, and whether the membership is still live.
 * The agent profile next to it is presentation only — the two must never be
 * used as independent sources of truth for permissions.
 */
export interface AgencyMembership {
  _id: string;
  _creationTime: number;
  userId: string;
  agencyId: string;
  /** The role the person holds inside this agency. */
  agencyRole: AgencyRole;
  /**
   * How far the membership reaches.
   *
   * `agency` covers the whole portfolio. `assigned` narrows the person to the
   * properties they have been given through `propertyAssignments` — this is
   * what a property manager works under.
   */
  scope: 'agency' | 'assigned';
  /** This member may publish and manage the agency's listings. */
  canManageListings: boolean;
  /** This member may manage other members and the agency's settings. */
  canManageTeam: boolean;
  /** Permissions granted on top of the role. */
  extraPermissions?: string[];
  /** Permissions withheld even though the role would grant them. */
  deniedPermissions?: string[];
  isActive: boolean;
  invitedByUserId?: string;
  invitedAt?: number;
  joinedAt?: number;
  createdAt: number;
  updatedAt: number;
}

/* -------------------------------------------------------------------------- */
/* Agency CRM                                                                  */
/* -------------------------------------------------------------------------- */

/** The owner of a property the agency manages on their behalf. */
export interface LandlordRecord {
  _id: string;
  _creationTime: number;
  agencyId: string;
  /** The platform account of the landlord, when they have one. */
  userId?: string;
  fullName: string;
  companyName?: string;
  email?: string;
  phone: string;
  alternativePhone?: string;
  nationalIdNumber?: string;
  tinNumber?: string;
  bankName?: string;
  bankAccountName?: string;
  /** Held encrypted at rest and only ever returned to the agency. */
  bankAccountNumber?: string;
  physicalAddress?: string;
  district?: District;
  notes?: string;
  isVerified: boolean;
  createdAt: number;
  updatedAt: number;
}

/** A person the agency is dealing with, kept as a CRM record. */
export interface CustomerRecord {
  _id: string;
  _creationTime: number;
  agencyId: string;
  /** The platform account of the customer, when they have one. */
  userId?: string;
  fullName: string;
  email?: string;
  phone: string;
  type: 'buyer' | 'tenant' | 'investor' | 'landlord';
  budgetMin?: number;
  budgetMax?: number;
  currency?: Currency;
  preferredDistricts?: District[];
  preferredPropertyTypes?: PropertyType[];
  requirements?: string;
  /** Where the customer came from, e.g. "referral" or "walk-in". */
  source?: string;
  assignedAgentId?: string;
  /** Where the customer sits in the sales pipeline. */
  stage?: string;
  nationalIdNumber?: string;
  kycStatus: VerificationStatus;
  isArchived: boolean;
  createdAt: number;
  updatedAt: number;
}

/** Who is responsible for a property. */
export interface PropertyAssignment {
  _id: string;
  _creationTime: number;
  agencyId: string;
  propertyId: string;
  assigneeUserId: string;
  role: 'listing-agent' | 'property-manager' | 'account-manager' | 'maintenance-contact';
  assignedByUserId: string;
  startsAt: number;
  endsAt?: number;
  /** The default assignee for the role on this property. */
  isPrimary: boolean;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

/* -------------------------------------------------------------------------- */
/* Multi-property viewing passes                                               */
/* -------------------------------------------------------------------------- */

/**
 * The commercial kind of a viewing pass package.
 *
 * The kind is a label, not a rule. How many credits a package grants and what
 * it costs are both administrator-configured values read from the database, so
 * a package whose kind is `five-property` may be sold with any number of
 * credits at any price. Nothing in the system derives a price or a limit from
 * this value.
 */
export type ViewingPackageType =
  | 'three-property'
  | 'five-property'
  | 'ten-property'
  | 'custom'
  | 'promotional'
  | 'agency'
  | 'platform-wide';

/**
 * Where a package may be used.
 *
 * - `agency` — only the selling agency's own listings.
 * - `participating` — the selling agency plus the agencies named on the package.
 * - `platform-wide` — any published listing on the platform.
 */
export type ViewingPackageScope = 'agency' | 'participating' | 'platform-wide';

/**
 * A bundle of viewing credits an agency or the platform sells.
 *
 * One payment buys one package; one package grants a number of credits; one
 * credit authorises one eligible physical property viewing.
 */
export interface ViewingPackage {
  _id: string;
  _creationTime: number;
  /** The agency that owns and sells the package. */
  agencyId: string;
  /** The commercial kind. */
  packageType: ViewingPackageType;
  /** Where the package may be used. */
  scope: ViewingPackageScope;
  name: string;
  description?: string;
  /** The price, in the smallest unit of the currency. Administrator-configured. */
  price: number;
  currency: Currency;
  /** How many viewing credits the package grants. Administrator-configured. */
  credits: number;
  /** How long the credits stay usable, in days. Administrator-configured. */
  validityDays: number;
  /** The agencies whose listings the package may be used against. */
  participatingAgencyIds?: string[];
  /**
   * The listings the package may be used against.
   *
   * Absent or empty means every eligible listing within the package's scope.
   */
  eligiblePropertyIds?: string[];
  /** The cancellation policy, in the operator's own words. */
  cancellationPolicy?: string;
  /** The rescheduling policy. */
  reschedulingPolicy?: string;
  /** The refund policy. */
  refundPolicy?: string;
  /** A short marketing note shown on the package card. */
  promoLabel?: string;
  isActive: boolean;
  /** Whether the package appears in the public catalogue. */
  isPublished: boolean;
  createdAt: number;
  updatedAt: number;
}

/** The state of a pass entitlement. */
export type PassEntitlementStatus = 'active' | 'exhausted' | 'expired' | 'revoked';

/**
 * The right to use a number of viewing credits, granted by a verified payment.
 *
 * The three counters are the authoritative balance. They always satisfy
 * `total = available + reserved + consumed`, and every change to them is
 * accompanied by an immutable ledger entry that records the same movement, so
 * the balance can always be re-derived from the ledger alone.
 */
export interface PassEntitlement {
  _id: string;
  _creationTime: number;
  /** The agency that issued the entitlement. */
  agencyId: string;
  /** The package the entitlement was bought from. */
  packageId?: string;
  /** The account the entitlement was issued to. */
  userId?: string;
  /** The viewing pass the entitlement was attached to. */
  passId?: string;
  /** Credits bought and not yet spent. */
  creditsTotal: number;
  /** Credits held by a booking that has not been completed yet. */
  creditsReserved: number;
  /** Credits spent on completed viewings. */
  creditsConsumed: number;
  status: PassEntitlementStatus;
  /** The payment that granted the credits. */
  paymentId?: string;
  issuedAt: number;
  expiresAt: number;
  issuedByUserId?: string;
  createdAt: number;
  updatedAt: number;
}

/** Why a credit moved. */
export type ViewingCreditReason =
  'issue' | 'reserve' | 'release' | 'consume' | 'refund' | 'expire' | 'adjustment';

/**
 * One movement on the viewing credit ledger.
 *
 * The ledger is append-only: a correction is a new entry that reverses an old
 * one, never an edit. That way the balance of an entitlement can always be
 * re-derived from its entries, and a disputed charge can be traced to the exact
 * moment it was made.
 *
 * Each entry records the movement of each of the three balances rather than a
 * single net figure, because a credit moving from "available" to "reserved" is
 * not a spend — the customer still owns it, it is simply spoken for.
 */
export interface ViewingCreditEntry {
  _id: string;
  _creationTime: number;
  agencyId: string;
  entitlementId: string;
  userId?: string;
  bookingId?: string;
  /** The payment that caused the movement, when there was one. */
  paymentId?: string;
  /** Credits added to the available balance. */
  availableDelta: number;
  /** Credits moved into the reserved balance. */
  reservedDelta: number;
  /** Credits moved into the consumed balance. */
  consumedDelta: number;
  /** The available balance after this entry was applied. */
  availableAfter: number;
  /** The reserved balance after this entry was applied. */
  reservedAfter: number;
  /** The consumed balance after this entry was applied. */
  consumedAfter: number;
  reason: ViewingCreditReason;
  reference?: string;
  performedByUserId: string;
  createdAt: number;
}

/**
 * The state of the credit a booking holds.
 *
 * - `reserved` — the credit is spoken for but the viewing has not happened.
 * - `consumed` — the viewing happened and the credit is spent.
 * - `released` — the booking ended without a viewing and the credit came back.
 * - `none` — the booking was not paid for with a credit.
 */
export type ViewingCreditState = 'reserved' | 'consumed' | 'released' | 'none';

/**
 * The state a viewing booking can be in.
 *
 * - `requested` — the customer asked for the slot and an agent has yet to agree.
 * - `confirmed` — an agent agreed to the slot; the customer may now travel to it.
 * - `in-progress` — the viewing is under way.
 * - `completed` — the viewing happened.
 * - `cancelled` — the booking was called off before it happened.
 * - `no-show` — the customer did not turn up and the slot was wasted.
 * - `rescheduled` — the slot was moved and awaits re-agreement.
 */
export type ViewingBookingStatus =
  'requested' | 'confirmed' | 'in-progress' | 'completed' | 'cancelled' | 'no-show' | 'rescheduled';

/** The part of the day a slot falls in. */
export type ViewingSlotPeriod = 'morning' | 'afternoon' | 'evening';

/** A booked slot for a viewing. */
export interface ViewingBooking {
  _id: string;
  _creationTime: number;
  agencyId: string;
  propertyId: string;
  passId?: string;
  entitlementId?: string;
  /** The state of the credit this booking holds. */
  creditState: ViewingCreditState;
  agentId?: string;
  userId?: string;
  guestName: string;
  guestPhone: string;
  guestEmail?: string;
  scheduledFor: number;
  /** The exact start of the slot the booking holds. */
  slotStart?: number;
  /** The exact end of the slot the booking holds. */
  slotEnd?: number;
  slot: ViewingSlotPeriod;
  status: ViewingBookingStatus;
  notes?: string;
  confirmedAt?: number;
  cancelledAt?: number;
  cancellationReason?: string;
  /**
   * A client-supplied key that makes the request idempotent.
   *
   * Two submissions carrying the same key are the same booking, not two.
   */
  requestId?: string;
  /** When the credit was reserved for this booking. */
  reservedAt?: number;
  /** When the viewing was completed and the credit consumed. */
  completedAt?: number;
  /** When the viewing started. */
  startedAt?: number;
  /** When the slot was last moved. */
  rescheduledAt?: number;
  /** The slot the booking occupied before it was moved. */
  previousScheduledFor?: number;
  /** When the customer marked the viewing attended or missed. */
  attendanceRecordedAt?: number;
  /** Whether the customer turned up. */
  attended?: boolean;
  createdAt: number;
  updatedAt: number;
}

/**
 * A concrete bookable slot an agent has offered.
 *
 * The identifier is derived from the agent, the date and the start of the
 * slot, so the same slot has the same identity across requests.
 */
export interface ViewingSlot {
  id: string;
  /** Epoch milliseconds when the slot opens. */
  start: number;
  /** Epoch milliseconds when the slot closes. */
  end: number;
  /** A human label, e.g. "09:00 – 09:30". */
  label: string;
  /** The part of the day the slot sits in. */
  period: ViewingSlotPeriod;
  /** The agent offering the slot. */
  agentId: string;
  /** Whether the slot can still be taken. */
  available: boolean;
  /** The booking that occupies the slot, when it is taken. */
  bookingId?: string;
}

/**
 * The hours an agent works, expressed per weekday.
 *
 * The slots a customer can choose are generated from this template, minus the
 * slots already taken by a booking.
 */
export interface ViewingAvailability {
  _id: string;
  agencyId: string;
  agentId: string;
  /** 0 is Sunday and 6 is Saturday. */
  weekday: number;
  /** Minutes after midnight the agent starts working. */
  startMinute: number;
  /** Minutes after midnight the agent stops working. */
  endMinute: number;
  /** How long one slot runs, in minutes. */
  slotMinutes: number;
  /** The listings this availability covers. */
  propertyIds?: string[];
  isActive: boolean;
  createdAt: number;
  updatedAt: number;
}

/**
 * Where an agent meets a customer for a viewing.
 *
 * The meeting point is what a customer is given when they are not cleared for
 * the exact address of the listing.
 */
export interface ViewingMeetingPoint {
  _id: string;
  agencyId: string;
  propertyId: string;
  agentId?: string;
  /** A short name, e.g. "Kampala Road gate". */
  label: string;
  /** What to do on arrival. */
  instructions?: string;
  latitude: number;
  longitude: number;
  createdAt: number;
  updatedAt: number;
}

/** How a customer felt about a viewing. */
export type ViewingFeedbackSentiment = 'positive' | 'neutral' | 'negative';

/** What the customer wants to happen next after a viewing. */
export type ViewingNextStep = 'interested' | 'more-info' | 'offer' | 'declined';

/** What a customer said after a viewing. */
export interface ViewingFeedback {
  _id: string;
  agencyId: string;
  bookingId: string;
  propertyId: string;
  agentId?: string;
  userId?: string;
  /** One to five stars. */
  rating: number;
  sentiment: ViewingFeedbackSentiment;
  comment?: string;
  nextStep?: ViewingNextStep;
  createdAt: number;
}

/** Whether a follow-up task is still outstanding. */
export type ViewingFollowUpStatus = 'pending' | 'done';

/** A task an agent owns after a viewing. */
export interface ViewingFollowUp {
  _id: string;
  agencyId: string;
  bookingId: string;
  agentId: string;
  note: string;
  /** What came of the task. */
  outcome?: string;
  status: ViewingFollowUpStatus;
  /** When the task is due. */
  dueAt?: number;
  createdAt: number;
  updatedAt: number;
}

/** Which reminder fired. */
export type ViewingReminderKind = 'day-before' | 'one-hour';

/** A reminder queued for a viewing. */
export interface ViewingReminder {
  _id: string;
  agencyId: string;
  bookingId: string;
  userId: string;
  kind: ViewingReminderKind;
  /** When the reminder is due to fire. */
  scheduledFor: number;
  /** When it actually fired. */
  sentAt?: number;
  createdAt: number;
}

/**
 * How precise a location may be shown.
 *
 * - `exact` — the true coordinates of the listing.
 * - `approximate` — a point moved away from the true coordinates.
 */
export type MapLocationPrecision = 'exact' | 'approximate';

/** A point on a map, with the precision the viewer is cleared for. */
export interface MapLocation {
  latitude: number;
  longitude: number;
  precision: MapLocationPrecision;
  /** How far the approximate point sits from the true location, in metres. */
  radiusMeters?: number;
  address?: string;
  district?: string;
}

/**
 * How a customer wants to travel to a viewing.
 *
 * Uganda has three ways of getting somewhere, and the customer picks the one
 * they will actually use. A boda-boda is a motorcycle taxi: it is the fastest
 * way across Kampala during the day, it is what most people will actually
 * use, and it is the one a car route gets wrong.
 */
export type RouteMode = 'driving' | 'walking' | 'boda-boda';

/** One instruction of a route. */
export interface RouteStep {
  instruction: string;
  distanceMeters: number;
  durationSeconds: number;
}

/** A route between two points. */
export interface RouteSummary {
  mode: RouteMode;
  distanceMeters: number;
  durationSeconds: number;
  /** The encoded path the map draws. */
  polyline?: string;
  steps: RouteStep[];
}

/** The state of a payment for a viewing pass. */
export type PassPaymentStatus = 'pending' | 'verified' | 'failed' | 'refunded';

/**
 * A payment for a viewing pass.
 *
 * The gateway's `paymentReference` is the idempotency key: one reference may
 * issue credits exactly once, no matter how many times the confirmation is
 * delivered.
 */
export interface PassPayment {
  _id: string;
  _creationTime: number;
  /** The agency that issued the pass being paid for. */
  agencyId: string;
  packageId: string;
  /** The account that paid. */
  userId: string;
  /** The gateway's unique reference for this payment. */
  paymentReference: string;
  amount: number;
  currency: Currency;
  /** How the payer paid. Every method is one the app takes itself. */
  method: InAppPaymentMethod;
  status: PassPaymentStatus;
  /** Set when the payment was verified. */
  verifiedAt?: number;
  /** The entitlement the payment created. */
  entitlementId?: string;
  /** Why the payment failed, when it did. */
  failureReason?: string;
  refundedAt?: number;
  createdAt: number;
  updatedAt: number;
}

/* -------------------------------------------------------------------------- */
/* Money                                                                       */
/* -------------------------------------------------------------------------- */

/** A bill raised against a lease for one period. */
export interface RentInvoice {
  _id: string;
  _creationTime: number;
  agencyId: string;
  leaseId: string;
  tenantId: string;
  invoiceNumber: string;
  periodStart: number;
  periodEnd: number;
  amount: number;
  amountPaid: number;
  balance: number;
  currency: Currency;
  status: 'draft' | 'issued' | 'part-paid' | 'paid' | 'overdue' | 'void';
  dueDate: number;
  issuedAt?: number;
  paidAt?: number;
  createdAt: number;
  updatedAt: number;
}

/** Money the agency spent. */
export interface Expense {
  _id: string;
  _creationTime: number;
  agencyId: string;
  propertyId?: string;
  category:
    | 'maintenance'
    | 'utilities'
    | 'transport'
    | 'marketing'
    | 'salaries'
    | 'rent'
    | 'tax'
    | 'licence'
    | 'commission-paid'
    | 'other';
  description: string;
  amount: number;
  currency: Currency;
  incurredOn: number;
  vendor?: string;
  receiptUrl?: string;
  recordedByUserId: string;
  status: 'pending' | 'approved' | 'rejected';
  approvedByUserId?: string;
  createdAt: number;
  updatedAt: number;
}

/** A contract the agency is party to. */
export interface Agreement {
  _id: string;
  _creationTime: number;
  agencyId: string;
  propertyId?: string;
  type: 'purchase' | 'sale' | 'rent' | 'lease' | 'management' | 'mandate' | 'viewing' | 'other';
  title: string;
  status: 'draft' | 'sent' | 'signed' | 'executed' | 'void' | 'expired';
  landlordId?: string;
  tenantId?: string;
  customerId?: string;
  propertyAmount?: number;
  commissionAmount?: number;
  currency: Currency;
  documentUrl?: string;
  signedAt?: number;
  expiresAt?: number;
  createdByUserId: string;
  createdAt: number;
  updatedAt: number;
}

/** An offer made on a listing. */
export interface Offer {
  _id: string;
  _creationTime: number;
  agencyId: string;
  propertyId: string;
  customerId?: string;
  userId?: string;
  offeredBy: 'buyer' | 'agent' | 'landlord';
  amount: number;
  currency: Currency;
  paymentPeriod?: PaymentPeriod;
  depositAmount?: number;
  conditions?: string;
  status: 'draft' | 'submitted' | 'countered' | 'accepted' | 'rejected' | 'withdrawn' | 'expired';
  expiresAt?: number;
  /** The offer this one counters. */
  parentOfferId?: string;
  respondedByUserId?: string;
  respondedAt?: number;
  createdAt: number;
  updatedAt: number;
}

/** A commission earned, owed or paid. */
export interface Commission {
  _id: string;
  _creationTime: number;
  agencyId: string;
  propertyId?: string;
  agreementId?: string;
  agentId?: string;
  landlordId?: string;
  type: 'agency' | 'agent' | 'referral' | 'landlord' | 'deduction';
  basis: 'sale' | 'rent' | 'lease' | 'service';
  amount: number;
  /** The percentage the amount was worked out from. */
  rate: number;
  currency: Currency;
  status: 'projected' | 'pending' | 'approved' | 'paid' | 'cancelled';
  dueDate?: number;
  paidAt?: number;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

/* -------------------------------------------------------------------------- */
/* Subscriptions                                                               */
/* -------------------------------------------------------------------------- */

/**
 * The capabilities a plan may unlock.
 *
 * These are the *product* capabilities — the things the business model says a
 * plan buys. They are deliberately separate from the platform's permissions
 * (`Permission`): a permission says who inside an agency may do something, and
 * a capability says whether the agency's plan pays for it at all.
 *
 * The list is fixed because the product has a fixed shape, but *which* plan
 * unlocks each one is configuration, not code.
 */
export const PLAN_CAPABILITIES = [
  /** Basic property management — the core of the product. */
  'property-management',
  /** Standard listings and their media. */
  'listings',
  /** Basic reports. */
  'reports',
  /** Advanced reports and exports. */
  'advanced-reports',
  /** Viewing management — booking, rescheduling, feedback. */
  'viewing-management',
  /** Landlord management — records, statements, ownership. */
  'landlord-management',
  /** Per-agency branding on public pages. */
  'branding',
  /** More than one branch under the same agency. */
  'multiple-branches',
  /** Fine-grained permissions beyond the fixed roles. */
  'advanced-permissions',
  /** Advanced analytics. */
  'advanced-analytics',
  /** Priority support. */
  'priority-support',
  /** Integrations with third-party services. */
  'advanced-integrations',
  /** Custom limits negotiated with the platform. */
  'custom-limits',
] as const;

export type PlanCapability = (typeof PLAN_CAPABILITIES)[number];

/** A capability, with a human-readable name for the interface. */
export interface PlanCapabilityDescriptor {
  capability: PlanCapability;
  label: string;
  description: string;
}

/**
 * The countable allowances a plan sets.
 *
 * A limit of `null` means "no limit", which is different from a limit of `0` —
 * zero means the capability is not bought at all.
 */
export interface PlanLimits {
  /** Listings the agency may hold in total. */
  maxProperties: number | null;
  /** Listings the agency may have published at the same time. */
  maxActiveListings: number | null;
  /** People the agency may employ, counting the owner. */
  maxTeamMembers: number | null;
  /** Branches the agency may operate. */
  maxBranches: number | null;
  /** Landlords the agency may hold records for. */
  maxLandlords: number | null;
  /** Viewings the agency may book in a calendar month. */
  maxViewingsPerMonth: number | null;
  /** Report exports the agency may run in a calendar month. */
  maxReportExportsPerMonth: number | null;
}

/** The identifiers of the countable allowances. */
export const PLAN_LIMIT_KEYS = [
  'maxProperties',
  'maxActiveListings',
  'maxTeamMembers',
  'maxBranches',
  'maxLandlords',
  'maxViewingsPerMonth',
  'maxReportExportsPerMonth',
] as const;

export type PlanLimitKey = (typeof PLAN_LIMIT_KEYS)[number];

/** A plan the platform sells. */
export interface SubscriptionPlan {
  _id: string;
  _creationTime: number;
  /** The stable identifier used in URLs and API calls, e.g. "professional". */
  code: string;
  /** The name shown in the interface, e.g. "Professional". */
  name: string;
  /** One line describing who the plan is for. */
  description: string;
  /** The bullet points shown on the pricing page. */
  features: string[];
  /**
   * The plan's position in the ladder.
   *
   * Upgrading means moving to a higher rank; downgrading means moving to a
   * lower one. A plan that is not sold is still ranked, so the ladder stays
   * meaningful.
   */
  rank: number;
  /** Whether the plan may be bought right now. */
  isActive: boolean;
  /** Whether the plan appears on the public pricing page. */
  isPublic: boolean;
  /** The price of one month on this plan. */
  monthlyPrice: number;
  /** The price of one year on this plan. */
  annualPrice: number;
  currency: Currency;
  /** How long a trial on this plan lasts, in days. Zero means no trial. */
  trialDays: number;
  /** How long a lapsed subscription stays read-only before it expires. */
  gracePeriodDays: number;
  /** The countable allowances this plan sets. */
  limits: PlanLimits;
  /** The capabilities this plan unlocks. */
  capabilities: PlanCapability[];
  createdAt: number;
  updatedAt: number;
}

/**
 * The state a subscription is in.
 *
 * The stored status says what was *done*; the derived status says what is
 * *true now*. A subscription whose period has run out is still stored as
 * `active` until the sweep says otherwise, because until then nobody has
 * confirmed the lapse.
 */
export const SUBSCRIPTION_STATUSES = [
  /** On a trial that has not ended yet. */
  'trialing',
  /** Paid up and inside its period. */
  'active',
  /** The period ended and payment has not been confirmed. */
  'past-due',
  /** Past due, but inside the grace period — read-only, not expired. */
  'grace',
  /** The agency asked to stop. It runs until the end of the period. */
  'cancelled',
  /** Over. The agency's data is kept, but the plan's allowances are withdrawn. */
  'expired',
] as const;

export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

/** How a subscription is billed. */
export type BillingCycle = 'monthly' | 'annual';

/** A change to the plan that takes effect when the current period ends. */
export interface ScheduledPlanChange {
  planId: string;
  planCode: string;
  /** Whether the change raises or lowers the rank. */
  kind: 'upgrade' | 'downgrade';
  /** When the change takes effect. */
  effectiveAt: number;
  /** The amount that will be charged once it takes effect. */
  amount: number;
  currency: Currency;
  billingCycle: BillingCycle;
}

/** The agency's subscription to the platform. */
export interface Subscription {
  _id: string;
  _creationTime: number;
  agencyId: string;
  /** The plan the agency is on. */
  planId: string;
  /** The plan's code, kept for readability and for reporting. */
  planCode: string;
  /** The plan's name, kept so a renamed plan does not rewrite history. */
  planName: string;
  status: SubscriptionStatus;
  billingCycle: BillingCycle;
  /** The price paid for the current period, in shillings. */
  amount: number;
  currency: Currency;
  /** The allowances in force, copied from the plan at the time of purchase. */
  limits: PlanLimits;
  /** The capabilities in force, copied from the plan at the time of purchase. */
  capabilities: PlanCapability[];
  currentPeriodStart: number;
  currentPeriodEnd: number;
  /** When the trial ends. Absent when the plan has no trial. */
  trialEndsAt?: number;
  /** When the grace period ends. Absent while the subscription is healthy. */
  gracePeriodEndsAt?: number;
  providerCustomerId?: string;
  providerSubscriptionId?: string;
  /** When the agency asked to cancel. */
  cancelledAt?: number;
  /**
   * Whether the cancellation waits for the end of the period.
   *
   * A cancellation that takes effect immediately ends the period; one that
   * waits lets the agency use what it has paid for until the period ends.
   */
  cancelAtPeriodEnd: boolean;
  /** A change that takes effect when the current period ends. */
  scheduledChange?: ScheduledPlanChange;
  /** How many times the subscription has been renewed. */
  renewalCount: number;
  /** When the last confirmed payment landed. */
  lastPaymentAt?: number;
  createdAt: number;
  updatedAt: number;
}

/** A bill for one period of a subscription. */
export interface SubscriptionInvoice {
  _id: string;
  _creationTime: number;
  agencyId: string;
  subscriptionId: string;
  /** The agency's own reference, e.g. "SUB-2026-000042". */
  invoiceNumber: string;
  planId: string;
  planCode: string;
  planName: string;
  billingCycle: BillingCycle;
  periodStart: number;
  periodEnd: number;
  amount: number;
  currency: Currency;
  status: 'draft' | 'issued' | 'paid' | 'void' | 'uncollectible';
  /** The individual charges that make up the amount. */
  lineItems: SubscriptionInvoiceLine[];
  issuedAt?: number;
  dueAt?: number;
  paidAt?: number;
  /** The payment that settled the invoice. */
  paymentId?: string;
  createdAt: number;
  updatedAt: number;
}

/** One charge on a subscription invoice. */
export interface SubscriptionInvoiceLine {
  description: string;
  amount: number;
  /** The number of units billed, for a plan that is priced per unit. */
  quantity?: number;
}

/** A payment made against a subscription invoice. */
export interface SubscriptionPayment {
  _id: string;
  _creationTime: number;
  agencyId: string;
  subscriptionId: string;
  invoiceId?: string;
  amount: number;
  currency: Currency;
  /** The provider that took the money, e.g. "mtn-momo". */
  provider: string;
  /** The provider's own reference for the payment. */
  providerReference: string;
  /** How the agency paid. Every method is one the app takes itself. */
  method: InAppPaymentMethod;
  status: 'pending' | 'verified' | 'failed' | 'refunded';
  /**
   * The evidence that the payment was real.
   *
   * Kept so that an operator can prove a subscription was paid for without
   * trusting the row that says it was.
   */
  verification?: SubscriptionPaymentVerification;
  /** The digest of the provider callback, for replay detection. */
  callbackDigest?: string;
  paidAt?: number;
  verifiedAt?: number;
  failureReason?: string;
  createdAt: number;
  updatedAt: number;
}

/** The evidence that a payment was verified. */
export interface SubscriptionPaymentVerification {
  /** The provider that confirmed the payment. */
  provider: string;
  /** The provider's reference for the confirmed payment. */
  providerReference: string;
  /** The digest of the callback that confirmed it. */
  digest: string;
  /** Whether the signature on the callback was valid. */
  signatureValid: boolean;
  verifiedAt: number;
}

/** What happened to a subscription. */
export type SubscriptionEventType =
  | 'registered'
  | 'trial-started'
  | 'trial-ended'
  | 'renewed'
  | 'upgraded'
  | 'downgraded'
  | 'change-scheduled'
  | 'change-applied'
  | 'cancelled'
  | 'resumed'
  | 'payment-recorded'
  | 'payment-verified'
  | 'payment-failed'
  | 'entered-grace'
  | 'expired'
  | 'invoice-issued';

/** An entry in the subscription's history. */
export interface SubscriptionEvent {
  _id: string;
  _creationTime: number;
  agencyId: string;
  subscriptionId: string;
  type: SubscriptionEventType;
  fromPlanCode?: string;
  toPlanCode?: string;
  fromStatus?: SubscriptionStatus;
  toStatus?: SubscriptionStatus;
  amount?: number;
  currency?: Currency;
  /** The account that caused the event, when a person did. */
  actorUserId?: string;
  /** Any detail worth keeping, free of secrets. */
  metadata?: Record<string, unknown>;
  createdAt: number;
}

/**
 * How much of the agency's plan is being used.
 *
 * The counters are computed on demand rather than kept in step, because a
 * counter that drifts is worse than no counter at all.
 */
export interface SubscriptionUsage {
  agencyId: string;
  properties: number;
  activeListings: number;
  teamMembers: number;
  branches: number;
  landlords: number;
  viewingsThisMonth: number;
  reportExportsThisMonth: number;
  /** What each allowance allows, or null when it is unlimited. */
  limits: PlanLimits;
  /** How close each allowance is to being reached, from 0 to 1. */
  utilisation: Record<PlanLimitKey, number>;
  /** The allowances that have been passed. */
  exceeded: PlanLimitKey[];
}

/**
 * What the agency may do right now, given its subscription.
 *
 * This is the single answer the interface and the backend both read.
 */
export interface SubscriptionAccess {
  /** Whether the agency may write at all. */
  canWrite: boolean;
  /** Whether the agency may read. */
  canRead: boolean;
  /** The status in force right now, after the dates have been applied. */
  status: SubscriptionStatus;
  /** Whether the subscription is in good standing. */
  isEntitled: boolean;
  /** Why writing is refused, when it is. */
  reason?:
    'no-subscription' | 'trial-ended' | 'payment-due' | 'grace-period' | 'expired' | 'cancelled';
  /** The capabilities the agency currently has. */
  capabilities: PlanCapability[];
  /** The allowances the agency currently has. */
  limits: PlanLimits;
  /** When the current period ends. */
  currentPeriodEnd: number;
  /** When the grace period ends, when there is one. */
  gracePeriodEndsAt?: number;
  /** When the trial ends, when there is one. */
  trialEndsAt?: number;
  /** When a scheduled plan change takes effect. */
  scheduledChangeAt?: number;
}
