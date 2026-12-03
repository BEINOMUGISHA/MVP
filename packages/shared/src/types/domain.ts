/**
 * Core domain model.
 *
 * These interfaces mirror the Convex schema one-to-one so a value returned by
 * a Convex query can be handed straight to a React component without a
 * translation layer.
 */
import type {
  Amenity,
  ListingStatus,
  PaymentPeriod,
  PropertyType,
  TransactionType,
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
  title?: string;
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

/** A property advertisement or managed asset. */
export interface Property {
  _id: string;
  _creationTime: number;
  agencyId: string;
  agentId: string;

  title: string;
  description: string;
  propertyType: PropertyType;
  transactionType: TransactionType;
  status: ListingStatus;

  /** Sale price in Ugandan shillings, when the property is for sale. */
  price?: number;
  /** Rent amount in Ugandan shillings, when the property is for rent. */
  rentAmount?: number;
  /** How often rent is collected. */
  paymentPeriod?: PaymentPeriod;

  bedrooms: number;
  bathrooms: number;
  /** Property area in square metres. */
  sizeSqm?: number;
  plotSizeSqm?: number;

  district: District;
  /** Neighbourhood / area name, e.g. "Ntinda", "Kololo". */
  area?: string;
  address?: string;
  latitude?: number;
  longitude?: number;

  amenities: Amenity[];
  /** Maximum number of images stored per property. */
  imageUrls: string[];
  videoUrl?: string;

  /** Denormalised counters, maintained server-side for cheap sorting. */
  viewCount: number;
  inquiryCount: number;
  favoriteCount: number;

  isFeatured: boolean;
  isVerified: boolean;
  publishedAt?: number;
  expiresAt?: number;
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
  userId: string;
  message: string;
  /** Preferred way to be contacted. */
  contactPreference: 'phone' | 'email' | 'whatsapp';
  isRead: boolean;
  isResolved: boolean;
  createdAt: number;
  updatedAt: number;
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
