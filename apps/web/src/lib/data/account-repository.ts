/**
 * The signed-in person's own records.
 *
 * Everything here is the account's own: the viewings it holds, the tenancy it
 * lives in, the notifications addressed to it and the landlord records linked
 * to it. Each read is made with the session token, and each of the backend
 * functions behind them checks that the caller is the account in question —
 * so these helpers never have to decide who may see what.
 *
 * When nobody is signed in, or the backend cannot be reached, every function
 * answers with an empty list rather than an error. A page that shows nothing
 * is better than a page that fails.
 */
import { getSessionToken } from '@/lib/auth/session';

import { convexQuery, isConvexConfigured } from './convex-client';

/** One of the account's own viewings, with the property and the agent. */
export interface ViewingHistoryEntry {
  id: string;
  status: string;
  scheduledFor: number;
  slot?: string;
  property: {
    id: string;
    title: string;
    slug?: string;
    district?: string;
    imageUrl?: string | null;
  } | null;
  agent: {
    id: string;
    fullName: string;
    phone?: string;
    email?: string;
  } | null;
}

/** One of the account's own tenancies. */
export interface TenancyEntry {
  tenant: { _id: string; fullName: string; phone?: string; email?: string };
  property: {
    _id: string;
    title: string;
    address?: string;
    area?: string;
    district?: string;
    city?: string;
  } | null;
  lease: {
    _id: string;
    status: string;
    rentAmount: number;
    currency?: string;
    paymentPeriod?: string;
    startDate: number;
    endDate: number;
  } | null;
  schedule: {
    amount?: number;
    currency?: string;
    frequency?: string;
    dueDayOfMonth?: number;
    gracePeriodDays?: number;
    startsOn?: number;
    endsOn?: number;
    isActive?: boolean;
  } | null;
}

/** A renewal offered on one of the account's leases. */
export interface RenewalEntry {
  _id: string;
  leaseId: string;
  status: string;
  proposedRent?: number;
  currency?: string;
  proposedEndDate?: number;
  createdAt: number;
}

/** A notification addressed to the account. */
export interface NotificationEntry {
  _id: string;
  title: string;
  body?: string;
  href?: string;
  isRead?: boolean;
  createdAt: number;
}

/** A landlord record linked to the account, with the properties it holds. */
export interface LandlordRecordEntry {
  landlord: {
    id: string;
    fullName: string;
    companyName?: string;
    email?: string;
    phone: string;
    district?: string;
    isVerified: boolean;
  };
  agency: { id: string; name: string; slug: string } | null;
  properties: {
    ownershipId: string;
    ownershipType: string;
    sharePercent: number;
    isPrimary: boolean;
    property: {
      id: string;
      title: string;
      slug?: string;
      address?: string;
      district?: string;
      area?: string;
      city?: string;
      status: string;
      imageUrl?: string | null;
      rentAmount?: number;
      price?: number;
      currency?: string;
    };
  }[];
}

/** Portfolio figures and properties visible to the signed-in landlord. */
export interface LandlordPortfolioEntry {
  landlord: { _id: string; fullName: string; companyName?: string; isVerified: boolean };
  properties: Array<{
    propertyId: string;
    title: string;
    address?: string;
    area?: string | null;
    district?: string | null;
    imageUrl?: string | null;
    sharePercent: number;
    isOccupied: boolean;
    rentAmount: number;
    income: number;
    leaseEndDate?: number | null;
    agentName?: string | null;
    managerName?: string | null;
  }>;
  totalProperties: number;
  occupiedProperties: number;
  occupancyRate: number;
  totalIncome: number;
}

/** The token, when there is a session to spend. */
async function token(): Promise<string | undefined> {
  if (!isConvexConfigured()) return undefined;

  return getSessionToken();
}

/** The account's own viewings, newest first. */
export async function getMyViewingHistory(): Promise<ViewingHistoryEntry[]> {
  const session = await token();
  if (!session) return [];

  return convexQuery<ViewingHistoryEntry[]>('viewings:myViewingHistory', {}, session);
}

/** The account's own tenancy. */
export async function getMyTenancy(): Promise<TenancyEntry[]> {
  const session = await token();
  if (!session) return [];

  return convexQuery<TenancyEntry[]>('tenants:myTenancy', {}, session);
}

/** The renewals offered on the account's leases. */
export async function getMyRenewals(): Promise<RenewalEntry[]> {
  const session = await token();
  if (!session) return [];

  return convexQuery<RenewalEntry[]>('tenants:myRenewals', {}, session);
}

/** The notifications addressed to the account. */
export async function getMyNotifications(): Promise<NotificationEntry[]> {
  const session = await token();
  if (!session) return [];

  return convexQuery<NotificationEntry[]>('tenants:myNotifications', {}, session);
}

/** The landlord records linked to the account. */
export async function getMyLandlordRecords(): Promise<LandlordRecordEntry[]> {
  const session = await token();
  if (!session) return [];

  return convexQuery<LandlordRecordEntry[]>('crm:myLandlordRecords', {}, session);
}

/** The signed-in landlord's portfolio summary, occupancy and collected rent. */
export async function getMyLandlordPortfolio(): Promise<LandlordPortfolioEntry[]> {
  const session = await token();
  if (!session) return [];

  return convexQuery<LandlordPortfolioEntry[]>('portfolio:myPortfolio', {}, session);
}
