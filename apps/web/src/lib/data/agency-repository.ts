/**
 * The agency management data layer.
 *
 * The web app reads agency and agent data through this module rather than
 * calling Convex directly, so that the pages have one place to go for "what
 * does the signed-in person's agency look like" and so that a missing backend
 * is handled in the same way everywhere.
 *
 * Every function here is scoped to one agency. The agency id is never taken
 * from the browser — it comes from the caller's own membership, which the
 * backend checks again on every call — so a page cannot be pointed at another
 * agency's records by editing a URL.
 */
import { getSessionToken } from '@/lib/auth/session';

import { convexQuery, isConvexConfigured } from './convex-client';
import type {
  AgencyOverview,
  AgencyProfile,
  AgentDetail,
  AgentPerformanceRow,
  AgentWorkspace,
  CommissionSettings,
  CustomerRecord,
  DashboardFilters,
  InventoryProperty,
  LandlordRecord,
  LeadRecord,
  PaymentReport,
  TeamMember,
} from './types';

/**
 * The agency the signed-in user belongs to.
 *
 * This is the anchor for every other call in this module. The id it returns
 * is the only agency id the browser ever holds.
 */
export interface CurrentAgency {
  id: string;
  name: string;
  slug: string;
  role: string;
  scope: string;
  canManageListings: boolean;
  canManageTeam: boolean;
  listingCount: number;
  agentCount: number;
  isVerified: boolean;
}

/**
 * The signed-in person's agency, or `null` when they do not have one.
 */
export async function getCurrentAgency(): Promise<CurrentAgency | null> {
  if (!isConvexConfigured()) return null;

  const token = await getSessionToken();
  if (!token) return null;

  try {
    const result = await convexQuery<{
      _id: string;
      name: string;
      slug: string;
      role: string;
      scope: string;
      canManageListings: boolean;
      canManageTeam: boolean;
      listingCount: number;
      agentCount: number;
      isVerified: boolean;
    } | null>('agencies:getAgencyForUser', {}, token);

    if (!result) return null;

    return {
      id: result._id,
      name: result.name,
      slug: result.slug,
      role: result.role,
      scope: result.scope,
      canManageListings: result.canManageListings,
      canManageTeam: result.canManageTeam,
      listingCount: result.listingCount,
      agentCount: result.agentCount,
      isVerified: result.isVerified,
    };
  } catch {
    return null;
  }
}

/**
 * The agency dashboard.
 *
 * Returns `null` when there is no backend, no session or no agency — the page
 * then says so plainly rather than showing an empty dashboard that looks like
 * bad news.
 */
export async function getAgencyOverview(
  agencyId: string,
  conversionDays?: number,
): Promise<AgencyOverview | null> {
  if (!isConvexConfigured()) return null;

  const token = await getSessionToken();
  if (!token) return null;

  try {
    return await convexQuery<AgencyOverview>(
      'agencyDashboard:agencyOverview',
      { agencyId, conversionDays },
      token,
    );
  } catch {
    return null;
  }
}

/**
 * How each member of the agency is performing.
 */
export async function getAgentPerformanceRows(agencyId: string): Promise<AgentPerformanceRow[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  try {
    return await convexQuery<AgentPerformanceRow[]>(
      'agencyDashboard:agentPerformance',
      { agencyId },
      token,
    );
  } catch {
    return [];
  }
}

/**
 * The signed-in agent's own workspace.
 */
export async function getAgentWorkspace(): Promise<AgentWorkspace | null> {
  if (!isConvexConfigured()) return null;

  const token = await getSessionToken();
  if (!token) return null;

  try {
    return await convexQuery<AgentWorkspace>('agentWorkspace:agentWorkspace', {}, token);
  } catch {
    return null;
  }
}

/**
 * One agent's record, as their manager sees it.
 */
export async function getAgentPerformance(
  agencyId: string,
  userId: string,
): Promise<AgentDetail | null> {
  if (!isConvexConfigured()) return null;

  const token = await getSessionToken();
  if (!token) return null;

  try {
    return await convexQuery<AgentDetail>(
      'agentWorkspace:getAgentPerformance',
      { agencyId, userId },
      token,
    );
  } catch {
    return null;
  }
}

/**
 * The agency's own record — profile, branding and verification state.
 */
export async function getAgencyProfile(agencyId: string): Promise<AgencyProfile | null> {
  if (!isConvexConfigured()) return null;

  const token = await getSessionToken();
  if (!token) return null;

  try {
    return await convexQuery<AgencyProfile>('agencyAdmin:getAgencyProfile', { agencyId }, token);
  } catch {
    return null;
  }
}

/**
 * The agency's commission rules.
 */
export async function getCommissionSettings(agencyId: string): Promise<CommissionSettings | null> {
  if (!isConvexConfigured()) return null;

  const token = await getSessionToken();
  if (!token) return null;

  try {
    return await convexQuery<CommissionSettings>(
      'agencyAdmin:getCommissionSettings',
      { agencyId },
      token,
    );
  } catch {
    return null;
  }
}

/**
 * The agency's payment report.
 */
export async function getPaymentReport(
  agencyId: string,
  filters?: DashboardFilters,
): Promise<PaymentReport | null> {
  if (!isConvexConfigured()) return null;

  const token = await getSessionToken();
  if (!token) return null;

  try {
    return await convexQuery<PaymentReport>(
      'reports:agencyPaymentReport',
      { agencyId, filters: filters ?? {} },
      token,
    );
  } catch {
    return null;
  }
}

/**
 * The agency's inventory, including drafts.
 */
export async function getInventory(agencyId: string): Promise<InventoryProperty[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  try {
    const rows = await convexQuery<
      {
        id: string;
        title: string;
        reference?: string;
        status: string;
        verificationStatus: string;
        availabilityStatus: string;
        transactionType: string;
        propertyType: string;
        district: string;
        area?: string;
        rentAmount?: number;
        price?: number;
        currency: 'UGX' | 'USD';
        bedrooms: number;
        agentName?: string;
        imageUrl?: string;
        inquiryCount: number;
        viewCount: number;
        createdAt: number;
      }[]
    >('agencyRecords:listInventory', { agencyId }, token);

    return rows;
  } catch {
    return [];
  }
}

/**
 * The agency's pipeline of leads.
 */
export async function getLeads(agencyId: string): Promise<LeadRecord[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  try {
    return await convexQuery<LeadRecord[]>('agencyRecords:listLeads', { agencyId }, token);
  } catch {
    return [];
  }
}

/**
 * The agency's commission ledger, with names joined.
 */
export async function getCommissionLedger(agencyId: string): Promise<
  {
    id: string;
    propertyTitle?: string;
    agentName?: string;
    type: string;
    basis: string;
    amount: number;
    currency: 'UGX' | 'USD';
    rate: number;
    status: string;
    dueDate?: number;
    paidAt?: number;
    notes?: string;
    overdue: boolean;
    createdAt: number;
  }[]
> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  try {
    return await convexQuery('agencyRecords:listCommissionLedger', { agencyId }, token);
  } catch {
    return [];
  }
}

/**
 * The agency's customers.
 */
export async function getCustomers(agencyId: string): Promise<CustomerRecord[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  try {
    const rows = await convexQuery<
      {
        _id: string;
        fullName: string;
        email?: string;
        phone: string;
        type: string;
        stage?: string;
        budgetMin?: number;
        budgetMax?: number;
        currency?: 'UGX' | 'USD';
        kycStatus: string;
        assignedAgentId?: string;
        inquiryCount?: number;
        viewingCount?: number;
        offerCount?: number;
        lastActivityAt?: number;
        createdAt: number;
        updatedAt: number;
      }[]
    >('crm:listCustomers', { agencyId }, token);

    return rows.map((customer) => ({
      id: customer._id,
      fullName: customer.fullName,
      email: customer.email,
      phone: customer.phone,
      type: customer.type,
      stage: customer.stage,
      budgetMin: customer.budgetMin,
      budgetMax: customer.budgetMax,
      currency: customer.currency,
      kycStatus: customer.kycStatus,
      agentName: undefined,
      inquiryCount: customer.inquiryCount ?? 0,
      viewingCount: customer.viewingCount ?? 0,
      offerCount: customer.offerCount ?? 0,
      lastActivityAt: customer.lastActivityAt ?? customer.updatedAt,
      createdAt: customer.createdAt,
    }));
  } catch {
    return [];
  }
}

/**
 * The agency's landlords.
 */
export async function getLandlords(agencyId: string): Promise<LandlordRecord[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  try {
    const rows = await convexQuery<
      {
        _id: string;
        fullName: string;
        email?: string;
        phone: string;
        district?: string;
        nationalIdNumber?: string;
        kycStatus: string;
        propertyCount?: number;
        outstandingBalance?: number;
        createdAt: number;
      }[]
    >('crm:listLandlords', { agencyId }, token);

    return rows.map((landlord) => ({
      id: landlord._id,
      fullName: landlord.fullName,
      email: landlord.email,
      phone: landlord.phone,
      district: landlord.district as LandlordRecord['district'],
      nationalIdNumber: landlord.nationalIdNumber,
      kycStatus: landlord.kycStatus,
      propertyCount: landlord.propertyCount ?? 0,
      outstandingBalance: landlord.outstandingBalance ?? 0,
      createdAt: landlord.createdAt,
    }));
  } catch {
    return [];
  }
}

/**
 * The agency's team.
 */
export async function getTeamMembers(agencyId: string): Promise<TeamMember[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  try {
    const rows = await convexQuery<
      {
        membershipId: string;
        userId: string;
        fullName: string;
        email?: string;
        phone?: string;
        agencyRole: string;
        scope: string;
        canManageListings: boolean;
        canManageTeam: boolean;
        isActive: boolean;
        joinedAt?: number;
      }[]
    >('memberships:listMembers', { agencyId }, token);

    return rows.map((member) => ({
      id: member.membershipId,
      userId: member.userId,
      fullName: member.fullName,
      email: member.email ?? '',
      phone: member.phone,
      avatarUrl: undefined,
      agencyRole: member.agencyRole,
      scope: member.scope,
      canManageListings: member.canManageListings,
      canManageTeam: member.canManageTeam,
      isActive: member.isActive,
      title: undefined,
      joinedAt: member.joinedAt ?? 0,
    }));
  } catch {
    return [];
  }
}

/**
 * The agency's subscription.
 *
 * The subscription itself — its plan, its dates, what it allows and how much
 * of it is being used — is read through the subscription repository, which
 * also carries the platform administrator's screens.
 */
