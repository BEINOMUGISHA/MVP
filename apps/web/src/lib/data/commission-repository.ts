/**
 * The commission data layer.
 *
 * Everything the commission screens need is read through this module rather
 * than by calling Convex directly, so that the pages have one place to go for
 * "what does the agency's commission ledger look like" and so that a missing
 * backend is handled in the same way everywhere.
 *
 * Every function here is scoped to one agency. The agency id is never taken
 * from the browser — it comes from the caller's own membership, which the
 * backend checks again on every call — so a page cannot be pointed at another
 * agency's records by editing a URL.
 */
import { getSessionToken } from '@/lib/auth/session';

import { convexQuery, isConvexConfigured } from './convex-client';
import type {
  BeneficiaryStatement,
  CommissionDashboardSummary,
  CommissionLedgerRecord,
  CommissionRuleRecord,
  CommissionStatus,
  ReferralPartnerRecord,
  SettlementRecord,
} from './types';

/** A commission as the backend returns it, before the id is renamed. */
type RawCommission = Omit<CommissionLedgerRecord, 'id'> & { _id: string };

/** Rename the document id to the plain id the interface works with. */
function withId(commission: RawCommission): CommissionLedgerRecord {
  const { _id, ...rest } = commission;

  return { ...rest, id: _id };
}

/**
 * The agency's commission ledger.
 *
 * The filters are the ones the ledger screen offers: a status, a beneficiary,
 * and the agent or partner the share belongs to.
 */
export async function getCommissionLedger(
  agencyId: string,
  filters: {
    status?: CommissionStatus;
    beneficiaryType?: string;
    agentId?: string;
    partnerId?: string;
  } = {},
): Promise<CommissionLedgerRecord[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  try {
    const rows = await convexQuery<RawCommission[]>(
      'commissions:listCommissions',
      { agencyId, ...filters },
      token,
    );

    return rows.map(withId);
  } catch {
    return [];
  }
}

/**
 * The agency's commission dashboard: the totals, the approvals waiting and
 * the state of the settlements.
 */
export async function getCommissionDashboard(
  agencyId: string,
): Promise<CommissionDashboardSummary | null> {
  if (!isConvexConfigured()) return null;

  const token = await getSessionToken();
  if (!token) return null;

  try {
    return await convexQuery<CommissionDashboardSummary>(
      'commissions:commissionDashboard',
      { agencyId },
      token,
    );
  } catch {
    return null;
  }
}

/**
 * The agency's rules, and the platform's defaults it may work to.
 */
export async function getCommissionRules(agencyId: string): Promise<{
  agencyRules: CommissionRuleRecord[];
  platformRules: CommissionRuleRecord[];
}> {
  if (!isConvexConfigured()) return { agencyRules: [], platformRules: [] };

  const token = await getSessionToken();
  if (!token) return { agencyRules: [], platformRules: [] };

  try {
    const result = await convexQuery<{
      agencyRules: (Omit<CommissionRuleRecord, 'id'> & { _id: string })[];
      platformRules: (Omit<CommissionRuleRecord, 'id'> & { _id: string })[];
    }>('commissions:listRules', { agencyId }, token);

    return {
      agencyRules: result.agencyRules.map((rule) => ({ ...rule, id: rule._id })),
      platformRules: result.platformRules.map((rule) => ({ ...rule, id: rule._id })),
    };
  } catch {
    return { agencyRules: [], platformRules: [] };
  }
}

/**
 * The agency's settlement statements.
 */
export async function getSettlements(agencyId: string): Promise<SettlementRecord[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  try {
    const rows = await convexQuery<(Omit<SettlementRecord, 'id'> & { _id: string })[]>(
      'commissions:listSettlements',
      { agencyId },
      token,
    );

    return rows.map((settlement) => ({ ...settlement, id: settlement._id }));
  } catch {
    return [];
  }
}

/**
 * One beneficiary's own statement.
 *
 * This is the financial dashboard a beneficiary sees: what they have earned,
 * what is waiting for approval, what is payable and what has been settled.
 */
export async function getBeneficiaryStatement(
  agencyId: string,
  beneficiary: {
    beneficiaryType: string;
    agentId?: string;
    partnerId?: string;
  },
): Promise<BeneficiaryStatement | null> {
  if (!isConvexConfigured()) return null;

  const token = await getSessionToken();
  if (!token) return null;

  try {
    return await convexQuery<BeneficiaryStatement>(
      'commissions:beneficiaryStatement',
      { agencyId, ...beneficiary },
      token,
    );
  } catch {
    return null;
  }
}

/**
 * The agency's referral partners.
 */
export async function getReferralPartners(agencyId: string): Promise<ReferralPartnerRecord[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  try {
    const rows = await convexQuery<(Omit<ReferralPartnerRecord, 'id'> & { _id: string })[]>(
      'commissions:listReferralPartners',
      { agencyId },
      token,
    );

    return rows.map((partner) => ({ ...partner, id: partner._id }));
  } catch {
    return [];
  }
}
