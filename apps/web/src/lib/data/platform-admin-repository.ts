import type {
  DisputeKind,
  DisputeResolution,
  DisputeStatus,
  FraudSignalKind,
  FraudSignalSeverity,
  FraudSignalStatus,
  PlatformConfigKey,
  PlatformMetrics,
  SecurityControlArea,
  SecurityControlStatus,
  SecurityFinding,
  SecurityPosture,
} from '@webinfo-net/shared';

import { getSessionToken } from '@/lib/auth/session';

import { convexMutation, convexQuery, isConvexConfigured } from './convex-client';

/**
 * The platform administration data layer.
 *
 * Everything the administrator's screens read and change goes through here,
 * so that the shape of the data is decided in one place and the screens
 * stay about presentation.
 *
 * The rules about who may call what are not here: the backend enforces them,
 * and this layer simply reports the refusal. A screen that shows "not
 * permitted" is doing its job; a screen that hides a button and then fails
 * when it is called is not.
 */

/* -------------------------------------------------------------------------- */
/* Shapes                                                                      */
/* -------------------------------------------------------------------------- */

/** A page of rows and the counts around it. */
export interface AdminPage<T> {
  rows: T[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

/** One agency, as the administrator reads it. */
export interface PlatformAgencySummary {
  id: string;
  name: string;
  slug: string;
  contactEmail: string;
  contactPhone: string;
  district?: string;
  isVerified: boolean;
  isActive: boolean;
  commissionRate: number;
  approvalStatus: string;
  registrationNumber?: string;
  submittedAt?: number;
  reviewedAt?: number;
  reviewNotes?: string;
  subscriptionStatus?: string;
  subscriptionPlan?: string;
  memberCount: number;
  createdAt: number;
}

/** One request for an agency to be let in. */
export interface PlatformApprovalSummary {
  id: string;
  agencyId: string;
  agencyName: string;
  agencySlug: string;
  contactEmail: string;
  contactPhone: string;
  district?: string;
  status: 'pending' | 'approved' | 'rejected';
  registrationNumber: string;
  registrationDocumentUrl: string;
  taxDocumentUrl: string;
  idDocumentUrl: string;
  notes?: string;
  reviewNotes?: string;
  submittedBy: string;
  submittedByUserId: string;
  /** When the request was first made. */
  submittedAt?: number;
  reviewedBy?: string;
  reviewedAt?: number;
  waitingDays: number;
  createdAt: number;
}

/** One account on the platform. */
export interface PlatformUserSummary {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: string;
  isVerified: boolean;
  isSuspended: boolean;
  kycStatus: string;
  emailVerifiedAt?: number;
  phoneVerifiedAt?: number;
  lastLoginAt?: number;
  lockedUntil?: number;
  failedLoginCount?: number;
  defaultAgencyName?: string;
  memberships: { agencyId: string; agencyName: string; agencyRole: string; isActive: boolean }[];
  membershipCount: number;
  createdAt: number;
}

/** One agent awaiting an identity check. */
export interface PlatformAgentSummary {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  kycStatus: string;
  isVerified: boolean;
  isSuspended: boolean;
  agencyId: string;
  agencyName: string;
  title?: string;
  specialisations?: string[];
  profileId: string;
  lastLoginAt?: number;
  createdAt: number;
}

/** One landlord awaiting a check. */
export interface PlatformLandlordSummary {
  id: string;
  fullName: string;
  companyName?: string;
  email?: string;
  phone: string;
  nationalIdNumber?: string;
  tinNumber?: string;
  district?: string;
  isVerified: boolean;
  agencyId: string;
  agencyName: string;
  linkedUserId?: string;
  linkedUserName?: string;
  createdAt: number;
}

/** One listing, as the moderator reads it. */
export interface PlatformListingSummary {
  id: string;
  title: string;
  slug?: string;
  status: string;
  propertyType: string;
  transactionType: string;
  price?: number;
  rentAmount?: number;
  currency: string;
  district?: string;
  city?: string;
  agencyId: string;
  agencyName: string;
  agentId?: string;
  agentName?: string;
  isVerified: boolean;
  verificationStatus: string;
  isFeatured: boolean;
  isArchived: boolean;
  moderationNotes?: string;
  moderatedAt?: number;
  publishedAt?: number;
  createdAt: number;
  waitingDays: number;
}

/** One viewing pass that has been sold. */
export interface PlatformViewingPassSummary {
  id: string;
  code: string;
  propertyId: string;
  propertyTitle: string;
  agencyId: string;
  agencyName: string;
  agentName?: string;
  guestName: string;
  guestPhone: string;
  userId?: string;
  preferredDate: string;
  preferredSlot: string;
  status: string;
  confirmedAt?: number;
  validUntil?: number;
  isExpired: boolean;
  createdAt: number;
}

/** One viewing package on sale. */
export interface PlatformViewingPackageSummary {
  id: string;
  name: string;
  description?: string;
  packageType: string;
  scope: string;
  price: number;
  currency: string;
  credits: number;
  validityDays: number;
  isActive: boolean;
  agencyId: string;
  agencyName: string;
  createdAt: number;
}

/** One payment the platform has taken. */
export interface PlatformPaymentSummary {
  id: string;
  reference: string;
  purpose: string;
  provider: string;
  method: string;
  mode: string;
  status: string;
  amount: number;
  refundedAmount: number;
  currency: string;
  payerName?: string;
  payerPhone?: string;
  failureReason?: string;
  reconciled: boolean;
  reconciledAt?: number;
  agencyId?: string;
  agencyName?: string;
  userId?: string;
  userName?: string;
  settledAt?: number;
  waitingDays?: number;
  createdAt: number;
}

/** One refund request. */
export interface PlatformRefundSummary {
  id: string;
  reference: string;
  refundReference: string;
  transactionId: string;
  provider: string;
  kind: string;
  status: string;
  amount: number;
  currency: string;
  reason?: string;
  purpose?: string;
  payerName?: string;
  payerPhone?: string;
  agencyId?: string;
  agencyName?: string;
  requestedBy?: string;
  waitingDays: number;
  initiatedAt: number;
  settledAt?: number;
  createdAt: number;
}

/** One dispute the platform is adjudicating. */
export interface PlatformDisputeSummary {
  id: string;
  agencyId: string;
  agencyName: string;
  kind: DisputeKind;
  status: DisputeStatus;
  subject: string;
  description: string;
  requestedOutcome: string;
  resolutionNote?: string;
  resolution?: DisputeResolution;
  relatedType?: string;
  relatedId?: string;
  amountAtStake?: number;
  currency?: string;
  raisedBy?: string;
  assignedTo?: string;
  respondentResponseDueAt?: number;
  isOverdue: boolean;
  lastActivityAt: number;
  resolvedAt?: number;
  createdAt: number;
}

/** One commission. */
export interface PlatformCommissionSummary {
  id: string;
  agencyId: string;
  agencyName: string;
  type: string;
  beneficiaryType?: string;
  beneficiaryLabel?: string;
  agentName?: string;
  amount: number;
  rate: number;
  basis: string;
  status: string;
  transactionId?: string;
  propertyId?: string;
  settlementId?: string;
  dueDate?: number;
  settledAt?: number;
  createdAt: number;
}

/** One commission settlement. */
export interface PlatformSettlementSummary {
  id: string;
  agencyId: string;
  agencyName: string;
  beneficiaryType: string;
  beneficiaryName?: string;
  periodStart: number;
  periodEnd: number;
  status: string;
  totalAmount: number;
  currency: string;
  reference?: string;
  notes?: string;
  lineItemCount: number;
  paidAmount: number;
  isUnpaid: boolean;
  authorizedAt?: number;
  paidAt?: number;
  createdAt: number;
}

/** One commission approval request. */
export interface PlatformCommissionApprovalSummary {
  id: string;
  agencyId: string;
  agencyName: string;
  commissionId: string;
  decision: string;
  requestedBy?: string;
  decidedBy?: string;
  decisionNotes?: string;
  requestedAt: number;
  decidedAt?: number;
  waitingDays: number;
}

/** One entry in the audit trail. */
export interface PlatformAuditEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  actorUserId: string;
  actorName: string;
  agencyId?: string;
  agencyName?: string;
  targetUserId?: string;
  targetUserName?: string;
  severity: string;
  outcome: string;
  ipAddress?: string;
  metadata?: unknown;
  createdAt: number;
}

/** One fraud signal. */
export interface PlatformFraudSignal {
  id: string;
  kind: FraudSignalKind;
  severity: FraudSignalSeverity;
  status: FraudSignalStatus;
  summary: string;
  evidence: string;
  agencyId?: string;
  agencyName?: string;
  subjectUserId?: string;
  subjectUserName?: string;
  relatedType?: string;
  relatedId?: string;
  occurrences: number;
  assignedToUserId?: string;
  assignedToName?: string;
  resolutionNote?: string;
  firstSeenAt: number;
  lastSeenAt: number;
  createdAt: number;
}

/** One platform setting. */
export interface PlatformSetting {
  key: PlatformConfigKey;
  value: boolean | number | string;
  description: string;
  valueType: 'boolean' | 'number' | 'string';
  isDefault: boolean;
  updatedAt?: number;
  updatedByUserId?: string;
}

/** The platform overview. */
export interface PlatformOverviewSummary {
  counts: {
    agencies: number;
    activeAgencies: number;
    users: number;
    suspendedUsers: number;
    properties: number;
    publishedListings: number;
    pendingListings: number;
    viewingPassSales: number;
    completedViewings: number;
    rentalTransactions: number;
    salesTransactions: number;
    auditEntries: number;
  };
  revenue: { platform: number; subscription: number; viewingPass: number; currency: string };
  queues: {
    pendingApprovals: number;
    pendingListings: number;
    pendingRefunds: number;
    openDisputes: number;
    openFraudSignals: number;
    unreconciledPayments: number;
  };
  recentActivity: {
    id: string;
    action: string;
    entityType: string;
    severity: string;
    outcome: string;
    createdAt: number;
  }[];
  generatedAt: number;
}

/** The money summary. */
export interface PlatformFinanceSummary {
  collected: number;
  refunded: number;
  net: number;
  unsettled: number;
  settledCommissions: number;
  pendingRefunds: number;
  unreconciled: number;
  currency: string;
  generatedAt: number;
}

/* -------------------------------------------------------------------------- */
/* Reading                                                                      */
/* -------------------------------------------------------------------------- */

/** The filters a list screen may apply. */
export interface AdminFilters {
  status?: string;
  kind?: string;
  role?: string;
  state?: string;
  /** Whether an agency is switched on or off. */
  active?: string;
  kycStatus?: string;
  severity?: string;
  purpose?: string;
  provider?: string;
  action?: string;
  entityType?: string;
  outcome?: string;
  decision?: string;
  agencyId?: string;
  actorUserId?: string;
  /** The security control area, for the audit screen. */
  area?: string;
  /** How many days a series or comparison window covers. */
  days?: number;
  search?: string;
  page?: number;
  pageSize?: number;
}

/**
 * Run a platform query and return its result.
 *
 * Every read returns an empty page rather than throwing when the caller is
 * not allowed in: the screen behind it shows the refusal, and the
 * application does not fall over because a support administrator opened a
 * super administrator's screen.
 */
async function read<T>(
  name: Parameters<typeof convexQuery>[0],
  filters?: AdminFilters,
): Promise<T> {
  if (!isConvexConfigured()) return null as T;

  const token = await getSessionToken();
  if (!token) return null as T;

  try {
    return await convexQuery<T>(name, { ...filters, token }, token);
  } catch {
    return null as T;
  }
}

/**
 * Run a platform mutation.
 *
 * Unlike a read, a change throws: the person who pressed the button needs
 * to know that it did not happen.
 */
async function write<T>(
  name: Parameters<typeof convexMutation>[0],
  args: Record<string, unknown>,
): Promise<T> {
  if (!isConvexConfigured()) {
    throw new Error('No Convex deployment is configured.');
  }

  const token = await getSessionToken();
  if (!token) throw new Error('Sign in to continue.');

  return convexMutation<T>(name, { ...args, token }, token);
}

/** The platform overview. */
export async function getPlatformOverview(): Promise<PlatformOverviewSummary | null> {
  return read<PlatformOverviewSummary>('platform/overview:overview');
}

/** The headline figures. */
export async function getPlatformMetrics(): Promise<PlatformMetrics | null> {
  return read<PlatformMetrics>('platform/analytics:metrics');
}

/** The daily series behind the dashboard charts. */
export async function getPlatformSeries(days = 30) {
  return read<{
    from: number;
    to: number;
    days: number;
    revenue: { period: number; value: number }[];
    viewings: { period: number; value: number }[];
    agencies: { period: number; value: number }[];
    deals: { period: number; value: number }[];
  }>('platform/analytics:series', { days });
}

/** How the figures compare with the period before. */
export async function getPlatformTrends(days = 30) {
  return read<Record<string, { current: number; previous: number }>>('platform/analytics:trends', {
    days,
  });
}

/** Every agency. */
export async function listPlatformAgencies(
  filters?: AdminFilters,
): Promise<AdminPage<PlatformAgencySummary> | null> {
  return read<AdminPage<PlatformAgencySummary>>('platform/agencies:listAgencies', filters);
}

/** The approvals queue. */
export async function listPlatformApprovals(
  filters?: AdminFilters,
): Promise<AdminPage<PlatformApprovalSummary> | null> {
  return read<AdminPage<PlatformApprovalSummary>>('platform/agencies:listApprovals', filters);
}

/** The counts of agencies in each state. */
export async function getApprovalCounts() {
  return read<{
    pending: number;
    approved: number;
    rejected: number;
    unsubmitted: number;
    total: number;
  }>('platform/agencies:approvalCounts');
}

/** Every account. */
export async function listPlatformUsers(
  filters?: AdminFilters,
): Promise<AdminPage<PlatformUserSummary> | null> {
  return read<AdminPage<PlatformUserSummary>>('platform/users:listUsers', filters);
}

/** The counts of accounts in each state. */
export async function getUserCounts() {
  return read<{
    total: number;
    suspended: number;
    locked: number;
    unverified: number;
    pending: number;
    platformStaff: number;
  }>('platform/users:userCounts');
}

/** The agents waiting for an identity check. */
export async function listAgentVerifications(
  filters?: AdminFilters,
): Promise<AdminPage<PlatformAgentSummary> | null> {
  return read<AdminPage<PlatformAgentSummary>>('platform/users:listAgentVerifications', filters);
}

/** The landlords waiting for a check. */
export async function listLandlordVerifications(
  filters?: AdminFilters,
): Promise<AdminPage<PlatformLandlordSummary> | null> {
  return read<AdminPage<PlatformLandlordSummary>>(
    'platform/users:listLandlordVerifications',
    filters,
  );
}

/** Every listing. */
export async function listPlatformListings(
  filters?: AdminFilters,
): Promise<AdminPage<PlatformListingSummary> | null> {
  return read<AdminPage<PlatformListingSummary>>('platform/moderation:listListings', filters);
}

/** The counts behind the moderation queue. */
export async function getModerationCounts() {
  return read<{
    listings: Record<string, number>;
    passes: Record<string, number>;
    totalListings: number;
  }>('platform/moderation:moderationCounts');
}

/** The viewing passes that have been sold. */
export async function listPlatformViewingPasses(
  filters?: AdminFilters,
): Promise<AdminPage<PlatformViewingPassSummary> | null> {
  return read<AdminPage<PlatformViewingPassSummary>>(
    'platform/moderation:listViewingPasses',
    filters,
  );
}

/** The viewing packages agencies have on sale. */
export async function listPlatformViewingPackages(
  filters?: AdminFilters,
): Promise<AdminPage<PlatformViewingPackageSummary> | null> {
  return read<AdminPage<PlatformViewingPackageSummary>>(
    'platform/moderation:listViewingPackages',
    filters,
  );
}

/** The payments waiting to be signed off. */
export async function listUnreconciledPayments(
  filters?: AdminFilters,
): Promise<AdminPage<PlatformPaymentSummary> | null> {
  return read<AdminPage<PlatformPaymentSummary>>('platform/finance:listUnreconciled', filters);
}

/** Every payment the platform has taken. */
export async function listPlatformPayments(
  filters?: AdminFilters,
): Promise<AdminPage<PlatformPaymentSummary> | null> {
  return read<AdminPage<PlatformPaymentSummary>>('platform/finance:listPayments', filters);
}

/** The refund requests waiting for a person. */
export async function listPlatformRefunds(
  filters?: AdminFilters,
): Promise<AdminPage<PlatformRefundSummary> | null> {
  return read<AdminPage<PlatformRefundSummary>>('platform/finance:listRefundRequests', filters);
}

/** The disputes the platform is adjudicating. */
export async function listPlatformDisputes(
  filters?: AdminFilters,
): Promise<AdminPage<PlatformDisputeSummary> | null> {
  return read<AdminPage<PlatformDisputeSummary>>('platform/finance:listDisputes', filters);
}

/** The commissions calculated on the platform. */
export async function listPlatformCommissions(
  filters?: AdminFilters,
): Promise<AdminPage<PlatformCommissionSummary> | null> {
  return read<AdminPage<PlatformCommissionSummary>>('platform/finance:listCommissions', filters);
}

/** The commission settlements. */
export async function listPlatformSettlements(
  filters?: AdminFilters,
): Promise<AdminPage<PlatformSettlementSummary> | null> {
  return read<AdminPage<PlatformSettlementSummary>>(
    'platform/finance:listCommissionSettlements',
    filters,
  );
}

/** The commission approvals waiting for a decision. */
export async function listPlatformCommissionApprovals(
  filters?: AdminFilters,
): Promise<AdminPage<PlatformCommissionApprovalSummary> | null> {
  return read<AdminPage<PlatformCommissionApprovalSummary>>(
    'platform/finance:listCommissionApprovals',
    filters,
  );
}

/** The money the platform has. */
export async function getPlatformFinance(): Promise<PlatformFinanceSummary | null> {
  return read<PlatformFinanceSummary>('platform/finance:financeSummary');
}

/** The audit trail. */
export async function listPlatformAuditLogs(
  filters?: AdminFilters,
): Promise<AdminPage<PlatformAuditEntry> | null> {
  return read<AdminPage<PlatformAuditEntry>>('platform/oversight:listAuditLogs', filters);
}

/** The distinct actions in the trail. */
export async function listPlatformAuditActions() {
  return read<{ action: string; count: number }[]>('platform/oversight:listAuditActions');
}

/** The fraud signals in the queue. */
export async function listPlatformFraudSignals(
  filters?: AdminFilters,
): Promise<AdminPage<PlatformFraudSignal> | null> {
  return read<AdminPage<PlatformFraudSignal>>('platform/oversight:listFraudSignals', filters);
}

/** Run the fraud rules over the platform. */
export async function scanPlatformFraud() {
  return read<{
    detected: {
      kind: FraudSignalKind;
      severity: FraudSignalSeverity;
      summary: string;
      evidence: string;
      agencyId?: string;
      subjectUserId?: string;
      occurrences: number;
      firstSeenAt: number;
      lastSeenAt: number;
    }[];
    generatedAt: number;
  }>('platform/oversight:scanFraud');
}

/** The security posture of the platform. */
export async function getSecurityPosture(): Promise<SecurityPosture | null> {
  return read<SecurityPosture>('platform/oversight:securityPosture');
}

/** The posture of one control area. */
export async function getSecurityControl(area: SecurityControlArea) {
  return read<{
    control?: {
      area: SecurityControlArea;
      status: SecurityControlStatus;
      summary: string;
      findingCount: number;
    };
    findings: SecurityFinding[];
  }>('platform/oversight:securityControl', { area });
}

/** Every platform setting. */
export async function listPlatformSettings(): Promise<PlatformSetting[] | null> {
  return read<PlatformSetting[]>('platform/oversight:listConfig');
}

/* -------------------------------------------------------------------------- */
/* Changing                                                                     */
/* -------------------------------------------------------------------------- */

/** Decide on an agency's request to join the platform. */
export async function decideAgencyApproval(input: {
  verificationId: string;
  decision: 'approved' | 'rejected';
  reviewNotes?: string;
}): Promise<{ agencyId: string; status: string }> {
  return write('platform/agencies:decideApproval', input);
}

/** Turn an agency on or off. */
export async function setAgencyActive(input: {
  agencyId: string;
  isActive: boolean;
  reason?: string;
}): Promise<{ agencyId: string; isActive: boolean }> {
  return write('platform/agencies:setAgencyActive', input);
}

/** Suspend an account, or let it back in. */
export async function setUserSuspended(input: {
  userId: string;
  isSuspended: boolean;
  reason?: string;
}): Promise<{ userId: string; isSuspended: boolean }> {
  return write('platform/users:setUserSuspended', input);
}

/** Change the role of an account. */
export async function setUserRole(input: {
  userId: string;
  role: string;
  reason?: string;
}): Promise<{ userId: string; role: string }> {
  return write('platform/users:setUserRole', input);
}

/** Decide whether an agent's identity is verified. */
export async function decideAgentVerification(input: {
  userId: string;
  decision: 'verified' | 'rejected';
  notes?: string;
}): Promise<{ userId: string; kycStatus: string }> {
  return write('platform/users:decideAgentVerification', input);
}

/** Decide whether a landlord is verified. */
export async function decideLandlordVerification(input: {
  landlordId: string;
  isVerified: boolean;
  notes?: string;
}): Promise<{ landlordId: string; isVerified: boolean }> {
  return write('platform/users:decideLandlordVerification', input);
}

/** Listing reports awaiting platform moderation. */
export async function listListingReports(status?: string): Promise<unknown[] | null> {
  return read<unknown[]>('trust:listListingReports', status ? { status } : {});
}

/** Decide a listing report. */
export async function decideListingReport(input: {
  reportId: string;
  status: 'investigating' | 'resolved' | 'dismissed';
  resolution?: string;
}) {
  return write('trust:decideListingReport', input);
}

/** Property reviews awaiting moderation. */
export async function listPropertyReviewsForModeration(): Promise<unknown[] | null> {
  return read<unknown[]>('trust:listPropertyReviewsForModeration');
}

/** Approve or reject a viewing-derived property review. */
export async function moderatePropertyReview(input: {
  reviewId: string;
  decision: 'approved' | 'rejected';
}) {
  return write('trust:moderatePropertyReview', input);
}

/** Duplicate listing candidates awaiting human review. */
export async function listDuplicateListingFlags(): Promise<unknown[] | null> {
  return read<unknown[]>('trust:listDuplicateListingFlags');
}

/** Confirm or dismiss a duplicate listing candidate. */
export async function decideDuplicateListingFlag(input: {
  flagId: string;
  status: 'confirmed' | 'dismissed';
  resolution?: string;
}) {
  return write('trust:decideDuplicateListingFlag', input);
}

/** Run the duplicate-listing similarity scan. */
export async function scanDuplicateListings() {
  return write('trust:scanDuplicateListings', {});
}

/** Publish a listing, or turn it down. */
export async function decideListing(input: {
  propertyId: string;
  decision: 'published' | 'rejected';
  reason?: string;
}): Promise<{ propertyId: string; status: string }> {
  return write('platform/moderation:decideListing', input);
}

/** Turn a viewing package on or off. */
export async function setPackageActive(input: {
  packageId: string;
  isActive: boolean;
  reason?: string;
}): Promise<{ packageId: string; isActive: boolean }> {
  return write('platform/moderation:setPackageActive', input);
}

/** Decide on a refund request. */
export async function decideRefund(input: {
  refundId: string;
  decision: 'completed' | 'declined';
  reason?: string;
}): Promise<{ refundId: string; status: string }> {
  return write('platform/finance:decideRefund', input);
}

/** Open a dispute. */
export async function openPlatformDispute(input: {
  agencyId: string;
  kind: DisputeKind;
  subject: string;
  description: string;
  requestedOutcome: string;
  relatedType?: string;
  relatedId?: string;
  amountAtStake?: number;
  currency?: string;
  responseWindowDays?: number;
}): Promise<{ disputeId: string }> {
  return write('platform/finance:openDispute', input);
}

/** Move a dispute along. */
export async function updatePlatformDispute(input: {
  disputeId: string;
  status: DisputeStatus;
  note?: string;
  resolution?: DisputeResolution;
}): Promise<{ disputeId: string; status: string }> {
  return write('platform/finance:updateDispute', input);
}

/** Raise a fraud signal by hand. */
export async function raiseFraudSignal(input: {
  kind: FraudSignalKind;
  severity: FraudSignalSeverity;
  summary: string;
  evidence: string;
  agencyId?: string;
  subjectUserId?: string;
  relatedType?: string;
  relatedId?: string;
}): Promise<{ signalId: string }> {
  return write('platform/oversight:raiseFraudSignal', input);
}

/** Move a fraud signal through its triage. */
export async function updateFraudSignal(input: {
  signalId: string;
  status: FraudSignalStatus;
  resolutionNote?: string;
}): Promise<{ signalId: string; status: string }> {
  return write('platform/oversight:updateFraudSignal', input);
}

/** Change a platform setting. */
export async function setPlatformConfig(input: {
  key: PlatformConfigKey;
  value: boolean | number | string;
  reason?: string;
}): Promise<{ key: string; value: boolean | number | string }> {
  return write('platform/oversight:setConfig', input);
}
