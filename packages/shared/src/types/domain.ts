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

/** Roles within a multi-agency platform. */
export const USER_ROLES = [
  'customer',
  'agent',
  'agency-owner',
  'agency-admin',
  'platform-admin',
] as const;

export type UserRole = (typeof USER_ROLES)[number];

/** Roles a user can hold inside an agency. */
export const AGENCY_ROLES = ['agent', 'agency-owner', 'agency-admin'] as const;

export type AgencyRole = (typeof AGENCY_ROLES)[number];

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
  /** Roles granted inside this agency. */
  roles: Exclude<UserRole, 'customer'>[];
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
  /** A low-resolution placeholder shown while the full image loads. */
  thumbnailUrl?: string;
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
  method: 'cash' | 'bank-transfer' | 'mobile-money' | 'cheque';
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
