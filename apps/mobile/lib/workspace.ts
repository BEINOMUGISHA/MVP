import type { InAppPaymentMethod } from '@webinfo-net/shared';
import type {
  AgentDetail,
  AgentSchedule,
  CommissionRuleRecord,
  GatewayPayment,
  PassAgencyOption,
  PassPackage,
  PassPropertyOption,
  ReferralPartnerRecord,
} from '@webinfo-net/shared/catalogue';

import { convexMutation, convexQuery } from './session';

/**
 * The agency's workspace, on the phone.
 *
 * The workspace is the agent's own view of their agency: their listings,
 * their enquiries, their diary, their customers, their commission and the
 * numbers that say how the month is going. The backend assembles it in one
 * call, so the phone shows the same figures the website's dashboard shows
 * and they cannot disagree.
 */

/** The agent's own record and their agency's identity. */
export interface WorkspaceProfile {
  id: string;
  fullName: string;
  email?: string;
  phone?: string;
  avatarUrl?: string;
  title?: string;
  bio?: string;
  specialisations?: string[];
  agencyId: string;
  agencyName: string;
  agencySlug: string;
  agencyVerified: boolean;
  agencyRole: string;
  scope?: string;
  canManageListings?: boolean;
  canManageTeam?: boolean;
  isVerified: boolean;
  joinedAt: number;
}

/** The figures on the dashboard. */
export interface WorkspacePerformance {
  properties: number;
  enquiries: number;
  openEnquiries: number;
  viewingsThisMonth: number;
  completedViewings: number;
  offers: number;
  customers: number;
  commissionThisMonth: number;
  commissionTotal: number;
  commissionPending: number;
  conversionRate: number;
  enquiryTrend: number;
  viewingTrend: number;
  agencyShare: number;
}

/** The whole workspace. */
export interface Workspace {
  profile: WorkspaceProfile;
  properties: WorkspaceProperty[];
  customers: WorkspaceCustomer[];
  enquiries: WorkspaceEnquiry[];
  viewings: WorkspaceViewing[];
  followUps: WorkspaceFollowUp[];
  offers: WorkspaceOffer[];
  commissions: WorkspaceCommission[];
  performance: WorkspacePerformance;
  /**
   * The moment the workspace was read.
   *
   * The screens compare dates against it — a viewing is upcoming or it is
   * not — and reading the clock during a render would give a different answer
   * on every frame. One reading, taken when the data arrived, keeps them all
   * saying the same thing.
   */
  fetchedAt: number;
}

/** A listing in the agent's portfolio. */
export interface WorkspaceProperty {
  id: string;
  title: string;
  slug?: string;
  status?: string;
  propertyType?: string;
  transactionType?: string;
  price?: number;
  rentAmount?: number;
  currency?: string;
  district?: string;
  area?: string;
  bedrooms?: number;
  bathrooms?: number;
  imageUrl?: string | null;
  isFeatured?: boolean;
  createdAt?: number;
}

/** A customer in the agent's book. */
export interface WorkspaceCustomer {
  id: string;
  fullName: string;
  email?: string;
  phone?: string;
  type?: string;
  stage?: string;
  budgetMin?: number;
  budgetMax?: number;
  currency?: string;
  kycStatus?: string;
  inquiryCount: number;
  viewingCount: number;
  offerCount: number;
  lastActivityAt: number;
  createdAt: number;
}

/** An enquiry. */
export interface WorkspaceEnquiry {
  id: string;
  propertyId: string;
  propertyTitle: string;
  guestName: string;
  guestPhone: string;
  guestEmail?: string;
  message?: string;
  contactPreference?: string;
  isRead: boolean;
  isResolved: boolean;
  createdAt: number;
}

/** A viewing on the agent's diary. */
export interface WorkspaceViewing {
  id: string;
  propertyId: string;
  propertyTitle: string;
  guestName?: string;
  guestPhone?: string;
  scheduledFor: number;
  slot?: string;
  status: string;
  attended?: boolean;
  notes?: string;
  createdAt: number;
}

/** A follow-up task. */
export interface WorkspaceFollowUp {
  id: string;
  bookingId: string;
  propertyTitle: string;
  guestName: string;
  note?: string;
  outcome?: string;
  status: string;
  dueAt?: number;
  createdAt: number;
}

/** An offer. */
export interface WorkspaceOffer {
  id: string;
  propertyId: string;
  propertyTitle?: string;
  customerName?: string;
  amount?: number;
  currency?: string;
  status: string;
  createdAt: number;
}

/** A commission. */
export interface WorkspaceCommission {
  id: string;
  amount: number;
  currency: string;
  type: string;
  basis?: string;
  rate?: number;
  status: string;
  dueDate?: number;
  createdAt: number;
}

/**
 * The agent's workspace.
 *
 * The backend decides what the agent is allowed to see, so the phone asks for
 * the workspace and shows what it is given.
 */
export async function getWorkspace(): Promise<Workspace> {
  const workspace = await convexQuery<Omit<Workspace, 'fetchedAt'>>(
    'agentWorkspace:agentWorkspace',
  );

  return { ...workspace, fetchedAt: Date.now() };
}

/**
 * The agency's identity, read from the workspace.
 *
 * Most of the agency's screens need the agency's id, and the workspace is
 * already the call that carries it — so the id is read from there rather than
 * being asked for twice.
 */
export async function getAgencyId(): Promise<string> {
  const workspace = await getWorkspace();

  return workspace.profile.agencyId;
}

/** The agency's own overview, which is what a manager sees. */
export async function getAgencyOverview(agencyId: string): Promise<{
  agencyId: string;
  name?: string;
  totalProperties: number;
  activeProperties: number;
  totalEnquiries: number;
  openEnquiries: number;
  totalViewings: number;
  viewingsThisMonth: number;
  totalTenants: number;
  totalRevenue: number;
  outstandingRent: number;
  arrears: number;
  commissionEarned: number;
  commissionPending: number;
  pipelineValue: number;
  conversionRate: number;
}> {
  return convexQuery('agencyDashboard:agencyOverview', { agencyId });
}

/** The agency's inventory, including the drafts. */
export async function listInventory(agencyId: string): Promise<WorkspaceProperty[]> {
  return convexQuery<WorkspaceProperty[]>('agencyRecords:listInventory', {
    agencyId,
    includeArchived: false,
  });
}

/** The agency's leads. */
export async function listLeads(agencyId: string): Promise<WorkspaceCustomer[]> {
  return convexQuery<WorkspaceCustomer[]>('agencyRecords:listLeads', { agencyId });
}

/** The tenants on the agency's leases. */
export async function listTenants(agencyId: string): Promise<
  Array<{
    id: string;
    fullName: string;
    email?: string;
    phone?: string;
    propertyTitle?: string;
    leaseId?: string;
    leaseStatus?: string;
    rentAmount?: number;
    currency?: string;
    balance?: number;
    startDate?: number;
    endDate?: number;
  }>
> {
  return convexQuery('tenants:listTenants', { agencyId });
}

/** The agency's leases. */
export async function listLeases(agencyId: string): Promise<
  Array<{
    id: string;
    status: string;
    rentAmount: number;
    paymentPeriod?: string;
    securityDeposit?: number;
    startDate: number;
    endDate: number;
    propertyTitle?: string;
    tenantName?: string;
    propertyId?: string;
  }>
> {
  return convexQuery('leases:listLeases', { agencyId });
}

/**
 * The leases that end within a number of days.
 *
 * The backend does the comparison, so the phone and the website agree on
 * which leases are close to their end.
 */
export async function listExpiringLeases(
  agencyId: string,
  withinDays: number,
): Promise<
  Array<{
    id: string;
    status: string;
    rentAmount: number;
    paymentPeriod?: string;
    securityDeposit?: number;
    startDate: number;
    endDate: number;
    propertyTitle?: string;
    tenantName?: string;
    propertyId?: string;
  }>
> {
  return convexQuery('leases:listExpiringLeases', { agencyId, withinDays });
}

/** The agency's maintenance requests. */
export async function listMaintenanceRequests(
  agencyId: string,
  status?: string,
): Promise<
  Array<{
    id: string;
    title: string;
    description?: string;
    status: string;
    priority?: string;
    propertyTitle?: string;
    tenantName?: string;
    estimatedCost?: number;
    createdAt: number;
    dueAt?: number;
  }>
> {
  return convexQuery('maintenance:listMaintenanceRequests', { agencyId, status });
}

/** The agency's rent invoices. */
export async function listRentInvoices(agencyId: string): Promise<
  Array<{
    id: string;
    period: string;
    amount: number;
    currency: string;
    status: string;
    dueDate: number;
    paidAt?: number;
    tenantName?: string;
    propertyTitle?: string;
    leaseId?: string;
  }>
> {
  return convexQuery('rent:listRentInvoices', { agencyId });
}

/** The agency's transactions. */
export async function listTransactions(
  agencyId: string,
  stage?: string,
): Promise<
  Array<{
    id: string;
    reference?: string;
    kind: string;
    stage: string;
    amount: number;
    currency: string;
    counterpartyName?: string;
    propertyTitle?: string;
    createdAt: number;
    settledAt?: number;
  }>
> {
  const rows = await convexQuery<
    Array<{
      _id: string;
      reference?: string;
      kind: string;
      stage: string;
      dealValue?: number;
      currency?: string;
      title?: string;
      createdAt: number;
      completedAt?: number;
    }>
  >('transactions:listTransactions', { agencyId, stage });

  return rows.map((row) => ({
    id: row._id,
    reference: row.reference,
    kind: row.kind,
    stage: row.stage,
    amount: row.dealValue ?? 0,
    currency: row.currency ?? 'UGX',
    propertyTitle: row.title,
    createdAt: row.createdAt,
    settledAt: row.completedAt,
  }));
}

/** One agency transaction with negotiation, agreement, payments and commissions. */
export async function getWorkspaceTransactionDetail(transactionId: string): Promise<{
  transaction: {
    _id: string;
    title: string;
    kind: string;
    stage: string;
    dealValue: number;
    currency: string;
    reference?: string;
    createdAt: number;
    completedAt?: number;
  };
  agreement: { _id: string; status: string; title?: string } | null;
  payments: Array<{
    _id: string;
    kind: string;
    amount: number;
    amountPaid: number;
    currency: string;
    status: string;
    reference?: string;
    paidAt?: number;
  }>;
  commissions: Array<{
    _id: string;
    beneficiaryLabel?: string;
    amount: number;
    currency: string;
    status: string;
  }>;
}> {
  return convexQuery('transactions:getTransaction', { transactionId });
}

/** The agency's commissions. */
export async function listCommissions(agencyId: string): Promise<WorkspaceCommission[]> {
  return convexQuery<WorkspaceCommission[]>('commissions:listCommissions', { agencyId });
}

/** The signed-in agent's day, including available slots and outstanding follow-ups. */
export async function getAgentSchedule(date: string): Promise<AgentSchedule> {
  return convexQuery<AgentSchedule>('viewings:agentSchedule', { date });
}

/** The agency's rules and the platform defaults it works to. */
export async function getCommissionRules(agencyId: string): Promise<{
  agencyRules: CommissionRuleRecord[];
  platformRules: CommissionRuleRecord[];
}> {
  const result = await convexQuery<{
    agencyRules: Array<Omit<CommissionRuleRecord, 'id'> & { _id: string }>;
    platformRules: Array<Omit<CommissionRuleRecord, 'id'> & { _id: string }>;
  }>('commissions:listRules', { agencyId });

  return {
    agencyRules: result.agencyRules.map(({ _id, ...rule }) => ({ ...rule, id: _id })),
    platformRules: result.platformRules.map(({ _id, ...rule }) => ({ ...rule, id: _id })),
  };
}

/** Team members and referral partners who may receive a commission share. */
export async function getCommissionBeneficiaries(agencyId: string): Promise<{
  agents: Array<{ id: string; name: string }>;
  partners: ReferralPartnerRecord[];
}> {
  const [members, rawPartners] = await Promise.all([
    convexQuery<Array<{ userId: string; fullName: string }>>('memberships:listMembers', {
      agencyId,
    }),
    convexQuery<Array<Omit<ReferralPartnerRecord, 'id'> & { _id: string }>>(
      'commissions:listReferralPartners',
      { agencyId },
    ),
  ]);

  return {
    agents: members.map((member) => ({ id: member.userId, name: member.fullName })),
    partners: rawPartners.map(({ _id, ...partner }) => ({ ...partner, id: _id })),
  };
}

/** Save an agency commission rule using the backend's permission checked mutation. */
export async function saveAgencyCommissionRule(
  agencyId: string,
  input: Omit<CommissionRuleRecord, 'id' | 'scope' | 'agencyId' | 'createdAt' | 'updatedAt'>,
  ruleId?: string,
): Promise<void> {
  if (ruleId) {
    await convexMutation('commissions:updateRule', { ruleId, ...input });
    return;
  }

  await convexMutation('commissions:createRule', { agencyId, ...input });
}

/** Retire an agency commission rule while keeping its audit history. */
export async function archiveAgencyCommissionRule(ruleId: string): Promise<void> {
  await convexMutation('commissions:archiveRule', { ruleId });
}

/** The agency's viewing pass packages, selection options and payment history. */
export async function getAgencyPassManagement(agencyId: string): Promise<{
  packages: PassPackage[];
  agencies: PassAgencyOption[];
  properties: PassPropertyOption[];
  payments: GatewayPayment[];
}> {
  const [packages, agencies, properties, payments] = await Promise.all([
    convexQuery<PassPackage[]>('viewingPackages:listPackages', { agencyId }),
    convexQuery<PassAgencyOption[]>('viewingPackages:listParticipatingAgencies'),
    convexQuery<PassPropertyOption[]>('viewingPackages:listEligibleProperties', { agencyId }),
    convexQuery<GatewayPayment[]>('payments:listPaymentHistory', { agencyId, limit: 100 }),
  ]);

  return {
    packages,
    agencies,
    properties,
    payments: payments.filter((payment) => payment.purpose === 'viewing-pass'),
  };
}

/** Create or update a viewing pass package. */
export async function saveAgencyPassPackage(
  agencyId: string,
  input: Record<string, unknown>,
  packageId?: string,
): Promise<void> {
  if (packageId) {
    await convexMutation('viewingPackages:updatePackage', { packageId, input });
    return;
  }

  await convexMutation('viewingPackages:createPackage', { agencyId, input });
}

/** Publish or retire a viewing pass package. */
export async function setAgencyPassPackageState(
  packageId: string,
  isPublished: boolean,
): Promise<void> {
  await convexMutation('viewingPackages:setPackageState', {
    packageId,
    isActive: isPublished,
    isPublished,
  });
}

/** The agency's approval queue. */
export async function listApprovals(agencyId: string): Promise<
  Array<{
    _id: string;
    kind: string;
    title: string;
    detail?: string;
    source?: string;
    status: string;
    createdAt: number;
  }>
> {
  return convexQuery('ai/approvals:listApprovals', { agencyId, status: 'pending' });
}

/** The agency's members. */
export async function listMembers(agencyId: string): Promise<
  Array<{
    id: string;
    userId: string;
    fullName: string;
    email?: string;
    phone?: string;
    agencyRole: string;
    scope?: string;
    isActive: boolean;
    joinedAt: number;
    properties: number;
    enquiries: number;
    openEnquiries: number;
    viewings: number;
    viewingsThisMonth: number;
    completedViewings: number;
    customers: number;
    commissions: number;
    commissionEarned: number;
    commissionPending: number;
  }>
> {
  return convexQuery('memberships:listMembers', { agencyId });
}

/** A manager's performance view for one agency member. */
export async function getAgentPerformance(
  agencyId: string,
  userId: string,
): Promise<AgentDetail | null> {
  return convexQuery<AgentDetail | null>('agentWorkspace:getAgentPerformance', {
    agencyId,
    userId,
  });
}

/** The agency's customers. */
export async function listCustomers(agencyId: string): Promise<WorkspaceCustomer[]> {
  return convexQuery<WorkspaceCustomer[]>('crm:listCustomers', { agencyId });
}

/** The agency's landlords. */
export async function listLandlords(agencyId: string): Promise<
  Array<{
    id: string;
    fullName: string;
    email?: string;
    phone?: string;
    propertyCount?: number;
    activeLeaseCount?: number;
    isVerified?: boolean;
    createdAt: number;
  }>
> {
  return convexQuery('crm:listLandlords', { agencyId });
}

/** The agency's income statement, over a period. */
export async function getIncomeStatement(
  agencyId: string,
  period?: { periodStart: number; periodEnd: number },
): Promise<{
  periodStart: number;
  periodEnd: number;
  lines: Array<{ label: string; amount: number; currency?: string }>;
  totals: { income: number; expenses: number; net: number; currency?: string };
}> {
  const window = period ?? currentMonthWindow();

  return convexQuery('financials:getIncomeStatement', { agencyId, ...window });
}

/** The agency's expense report, over a period. */
export async function getExpenseReport(
  agencyId: string,
  period?: { periodStart: number; periodEnd: number },
): Promise<{
  periodStart: number;
  periodEnd: number;
  lines: Array<{ label: string; amount: number; currency?: string; category?: string }>;
  totals: { expenses: number; currency?: string };
}> {
  const window = period ?? currentMonthWindow();

  return convexQuery('financials:getExpenseReport', { agencyId, ...window });
}

/** The agency's automated workflows. */
export async function listWorkflows(agencyId: string): Promise<
  Array<{
    _id: string;
    kind: string;
    isEnabled: boolean;
    delayMinutes?: number;
    lastRunAt?: number;
    createdAt: number;
  }>
> {
  return convexQuery('automation:listWorkflows', { agencyId });
}

/** The agency's subscription. */
export async function getSubscription(agencyId: string): Promise<{
  id: string;
  planName: string;
  status: string;
  startedAt?: number;
  renewsAt?: number;
  trialEndsAt?: number;
  listingAllowance?: number;
  usedListings?: number;
  price?: number;
  currency?: string;
} | null> {
  const result = await convexQuery<{
    subscription: {
      id: string;
      planName: string;
      status: string;
      currentPeriodStart?: number;
      currentPeriodEnd?: number;
      trialEndsAt?: number;
      amount?: number;
      currency?: string;
      limits?: { maxActiveListings?: number | null };
    } | null;
    usage?: { listings?: number } | null;
  }>('subscriptions:getSubscription', { agencyId });

  if (!result.subscription) return null;

  return {
    id: result.subscription.id,
    planName: result.subscription.planName,
    status: result.subscription.status,
    startedAt: result.subscription.currentPeriodStart,
    renewsAt: result.subscription.currentPeriodEnd,
    trialEndsAt: result.subscription.trialEndsAt,
    listingAllowance: result.subscription.limits?.maxActiveListings ?? undefined,
    usedListings: result.usage?.listings,
    price: result.subscription.amount,
    currency: result.subscription.currency,
  };
}

/** The server's current write entitlement, shared with the web workspace. */
export async function getSubscriptionAccess(agencyId: string): Promise<{
  canWrite: boolean;
  status: string;
  reason?: string;
  currentPeriodEnd: number;
  trialEndsAt?: number;
  daysRemaining: number;
} | null> {
  return convexQuery('subscriptions:getAccess', { agencyId });
}

/** A plan available to this agency. */
export interface WorkspacePlanOption {
  id: string;
  code: string;
  name: string;
  description: string;
  features: string[];
  monthlyPrice: number;
  annualPrice: number;
  currency: string;
  trialDays: number;
}

/** Plans the agency's authorised billing administrator may select. */
export async function getSubscriptionOptions(agencyId: string): Promise<WorkspacePlanOption[]> {
  const result = await convexQuery<{ options: WorkspacePlanOption[] }>(
    'subscriptions:listOptions',
    {
      agencyId,
    },
  );
  return result.options;
}

/** Start the plan's initial server-configured trial. */
export async function startSubscriptionTrial(agencyId: string, planCode: string): Promise<string> {
  return convexMutation<string>('subscriptions:register', {
    input: { agencyId, planCode, billingCycle: 'monthly', startTrial: true },
  });
}

/** The agency's usage against its plan. */
export async function getUsage(agencyId: string): Promise<{
  listings: number;
  listingAllowance: number;
  agents: number;
  agentAllowance: number;
  storageMb: number;
  storageAllowanceMb: number;
}> {
  return convexQuery('subscriptions:getUsage', { agencyId });
}

/* -------------------------------------------------------------------------- */
/* The things an agent does                                                   */
/* -------------------------------------------------------------------------- */

/** Mark an enquiry as read. */
export async function markEnquiryRead(inquiryId: string): Promise<void> {
  await convexMutation('inquiries:markInquiryRead', { inquiryId });
}

/** Record what happened at a viewing. */
export async function recordViewingOutcome(input: {
  bookingId: string;
  attended: boolean;
  notes?: string;
}): Promise<void> {
  await convexMutation('viewings:recordAttendance', { input });
}

/** Close a follow-up task. */
export async function completeFollowUp(input: {
  followUpId: string;
  outcome: string;
}): Promise<void> {
  await convexMutation('viewings:completeViewingFollowUp', { input });
}

/** Publish a listing, or take it off the market. */
export async function setListingStatus(propertyId: string, status: string): Promise<void> {
  await convexMutation('properties:changePropertyStatus', { propertyId, status });
}

/** Withdraw a listing. */
export async function withdrawListing(propertyId: string): Promise<void> {
  await convexMutation('properties:archiveProperty', { propertyId });
}

/** Bring a lease into force. */
export async function activateLease(leaseId: string): Promise<void> {
  await convexMutation('leases:activateLease', { leaseId });
}

/** End a lease. */
export async function terminateLease(leaseId: string, reason: string): Promise<void> {
  await convexMutation('leases:terminateLease', { leaseId, reason });
}

/** Move a maintenance request on. */
export async function updateMaintenanceRequest(
  requestId: string,
  patch: { status?: string; priority?: string; estimatedCost?: number; scheduledFor?: number },
): Promise<void> {
  await convexMutation('maintenance:updateMaintenanceRequest', { requestId, ...patch });
}

/** Complete a maintenance request. */
export async function completeMaintenance(
  requestId: string,
  resolutionNotes: string,
  actualCost?: number,
): Promise<void> {
  await convexMutation('maintenance:completeMaintenance', {
    requestId,
    resolutionNotes,
    actualCost,
  });
}

/** Invite somebody to join the agency. */
export async function inviteMember(
  agencyId: string,
  input: { email: string; fullName?: string; agencyRole: string; scope?: string },
): Promise<void> {
  await convexMutation('memberships:inviteMember', { agencyId, input });
}

/** Take a member off the agency. */
export async function deactivateMember(membershipId: string): Promise<void> {
  await convexMutation('memberships:deactivateMember', { membershipId });
}

/** Turn a workflow on or off. */
export async function setWorkflowActive(
  agencyId: string,
  workflowId: string,
  kind: string,
  isEnabled: boolean,
): Promise<void> {
  await convexMutation('automation:upsertWorkflow', {
    agencyId,
    workflowId,
    kind,
    isEnabled,
  });
}

/** Decide on a commission that is waiting for approval. */
export async function decideCommission(
  agencyId: string,
  commissionId: string,
  decision: 'approved' | 'rejected',
  notes?: string,
): Promise<void> {
  await convexMutation('commissions:decideApproval', { agencyId, commissionId, decision, notes });
}

/** Put a commission forward for approval. */
export async function submitCommissionForApproval(
  agencyId: string,
  commissionId: string,
  note?: string,
): Promise<void> {
  await convexMutation('commissions:submitForApproval', { agencyId, commissionId, note });
}

/**
 * Record a rent payment.
 *
 * The money was taken by the app, so this is not told that a payment
 * happened — it is shown one. The `paymentReference` names the payment the
 * gateway took, and the backend checks the gateway's own record: the payment
 * has to exist, to have settled, and to be for this agency, this amount and
 * this method.
 */
export async function recordRentPayment(input: {
  leaseId: string;
  amount: number;
  /** How the money was paid. Every method is one the app takes itself. */
  method: InAppPaymentMethod;
  /** The gateway's reference for the payment that was taken in the app. */
  paymentReference: string;
  invoiceId?: string;
  periodKey?: string;
  reference?: string;
}): Promise<void> {
  await convexMutation('rent:recordRentPayment', {
    leaseId: input.leaseId,
    amount: input.amount,
    method: input.method,
    paymentReference: input.paymentReference,
    invoiceId: input.invoiceId,
    periodKey: input.periodKey,
    reference: input.reference,
  });
}

/**
 * The month the agency is in.
 *
 * Uganda's month runs to the last day of the month, and the statements are
 * read over that window — so the phone and the website's statements cover
 * the same days.
 */
export function currentMonthWindow(at = Date.now()): { periodStart: number; periodEnd: number } {
  const start = new Date(at);
  start.setDate(1);
  start.setHours(0, 0, 0, 0);

  const end = new Date(at);
  end.setMonth(end.getMonth() + 1, 1);
  end.setHours(0, 0, 0, 0);

  return { periodStart: start.getTime(), periodEnd: end.getTime() };
}
