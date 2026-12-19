import { convexMutation, convexQuery } from './session';

/**
 * The tenant's own tenancy, on the phone.
 *
 * A tenant's phone holds the two things they care about: where they live,
 * and what they owe. Everything else — the agency's invoices, the rent
 * schedule, the maintenance jobs — is shown here in the tenant's own words,
 * and only ever the tenant's own records.
 *
 * Every read uses the signed-in tenant's session. A failed request must stay
 * distinguishable from a successful lookup with no tenancy records.
 */

/** Where a lease stands in its term. */
export type MobileLeaseStatus = 'draft' | 'active' | 'expired' | 'terminated';

/** One line of the tenant's rent position. */
export interface MobileRentLine {
  /** The `YYYY-MM` period the line bills. */
  key: string;
  dueDate: number;
  /** What the period costs. */
  amount: number;
  /** What has been paid against it. */
  amountPaid: number;
  /** What is still owed. */
  balance: number;
  /** How many days late the period is. */
  daysLate: number;
  status: string;
}

/** The tenant's rent position. */
export interface MobileRentSummary {
  /** Everything unpaid, late or not. */
  totalOutstanding: number;
  /** The part of the unpaid total that is late. */
  totalArrears: number;
  /** How many periods are behind. */
  periodsInArrears: number;
  /** The oldest period that is still unpaid. */
  oldestUnpaidPeriod: string | null;
  lines: MobileRentLine[];
}

/** A lease, as the tenant needs it. */
export interface MobileLease {
  id: string;
  status: MobileLeaseStatus;
  rentAmount: number;
  paymentPeriod: string;
  securityDeposit: number;
  startDate: number;
  endDate: number;
  /** The day of the month rent falls due. */
  dueDayOfMonth: number;
  /** The property the tenant is renting. */
  propertyTitle?: string;
  propertyAddress?: string;
  propertyDistrict?: string;
  /** The property's id, which a fault report needs. */
  propertyId?: string;
  /** The tenant's own record, which a fault report needs. */
  tenantId?: string;
  /** The agency that manages the property. */
  agencyId?: string;
  /** The rent position. */
  summary?: MobileRentSummary;
  /** The lease loaded, but its current rent position could not be confirmed. */
  summaryUnavailable?: boolean;
}

/** An invoice, as the tenant needs it. */
export interface MobileInvoice {
  id: string;
  invoiceNumber: string;
  periodKey?: string;
  amount: number;
  amountPaid: number;
  balance: number;
  status: string;
  dueDate: number;
}

/** A payment, as the tenant needs it. */
export interface MobilePayment {
  id: string;
  amount: number;
  method: string;
  kind: string;
  periodKey?: string;
  createdAt: number;
}

/** A fault the tenant has reported. */
export interface MobileMaintenanceRequest {
  id: string;
  title: string;
  category: string;
  priority: string;
  status: string;
  createdAt: number;
  resolutionNotes?: string;
}

/** Something the agency has told the tenant. */
export interface MobileNotification {
  id: string;
  title: string;
  body: string;
  type: string;
  isRead: boolean;
  createdAt: number;
}

/** A renewal the tenant has been offered. */
export interface MobileRenewal {
  id: string;
  leaseId: string;
  proposedEndDate: number;
  proposedRent: number;
  proposedEscalationPercent: number;
  status: string;
}

/** The tenant's leases. */
export async function getMobileLeases(): Promise<MobileLease[]> {
  const [tenanciesResult, summariesResult] = await Promise.allSettled([
    convexQuery<
      Array<{
        lease: {
          _id: string;
          status: MobileLeaseStatus;
          rentAmount: number;
          paymentPeriod: string;
          securityDeposit: number;
          startDate: number;
          endDate: number;
        } | null;
        property: { _id: string; title: string; address?: string; district?: string } | null;
        tenant: { _id: string; agencyId: string } | null;
        schedule: { dueDayOfMonth: number } | null;
      }>
    >('tenants:myTenancy'),
    convexQuery<
      Array<{
        leaseId: string;
        summary: {
          totalOutstanding: number;
          totalArrears: number;
          periodsInArrears: number;
          oldestUnpaidPeriod: string | null;
          lines: MobileRentLine[];
        };
      }>
    >('rent:myRentSummary'),
  ]);

  if (tenanciesResult.status === 'rejected') throw tenanciesResult.reason;

  const tenancies = tenanciesResult.value;
  const summaries = summariesResult.status === 'fulfilled' ? summariesResult.value : [];

  const byLease = new Map(summaries.map((summary) => [summary.leaseId, summary.summary]));

  const leases = tenancies
    .filter((tenancy) => tenancy.lease !== null)
    .map((tenancy) => ({
      id: tenancy.lease!._id,
      status: tenancy.lease!.status,
      rentAmount: tenancy.lease!.rentAmount,
      paymentPeriod: tenancy.lease!.paymentPeriod,
      securityDeposit: tenancy.lease!.securityDeposit,
      startDate: tenancy.lease!.startDate,
      endDate: tenancy.lease!.endDate,
      dueDayOfMonth: tenancy.schedule?.dueDayOfMonth ?? 1,
      propertyTitle: tenancy.property?.title,
      propertyAddress: tenancy.property?.address,
      propertyDistrict: tenancy.property?.district,
      propertyId: tenancy.property?._id,
      tenantId: tenancy.tenant?._id,
      agencyId: tenancy.tenant?.agencyId,
      summary: byLease.get(tenancy.lease!._id),
      summaryUnavailable:
        summariesResult.status === 'rejected' || !byLease.has(tenancy.lease!._id),
    }));

  return leases;
}

/** The kind of fault a tenant can report. */
export type MaintenanceCategory =
  'plumbing' | 'electrical' | 'structural' | 'appliance' | 'pest-control' | 'other';

/**
 * Report a fault.
 *
 * The photographs are taken on the phone and sent as addresses — the phone
 * uploads them and the backend keeps the list, exactly as it does for the
 * website's form.
 */
export async function reportMobileFault(input: {
  agencyId: string;
  propertyId: string;
  tenantId: string;
  title: string;
  description: string;
  category: MaintenanceCategory;
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  photoUrls?: string[];
}): Promise<string> {
  return convexMutation<string>('maintenance:reportMaintenanceIssue', input);
}

/** The invoices on the tenant's leases. */
export async function getMobileInvoices(): Promise<MobileInvoice[]> {
  const invoices = await convexQuery<
    Array<{
      _id: string;
      invoiceNumber: string;
      periodKey?: string;
      amount: number;
      amountPaid: number;
      balance: number;
      status: string;
      dueDate: number;
    }>
  >('rent:listMyInvoices');

  const mapped = invoices.map((invoice) => ({
    id: invoice._id,
    invoiceNumber: invoice.invoiceNumber,
    periodKey: invoice.periodKey,
    amount: invoice.amount,
    amountPaid: invoice.amountPaid,
    balance: invoice.balance,
    status: invoice.status,
    dueDate: invoice.dueDate,
  }));

  return mapped;
}

/** The payments the tenant has made. */
export async function getMobilePayments(): Promise<MobilePayment[]> {
  const payments = await convexQuery<
    Array<{
      _id: string;
      amount: number;
      method: string;
      kind: string;
      periodKey?: string;
      createdAt: number;
    }>
  >('rent:listMyPayments');

  const mapped = payments.map((payment) => ({
    id: payment._id,
    amount: payment.amount,
    method: payment.method,
    kind: payment.kind,
    periodKey: payment.periodKey,
    createdAt: payment.createdAt,
  }));

  return mapped;
}

/** The faults the tenant has reported. */
export async function getMobileMaintenanceRequests(): Promise<MobileMaintenanceRequest[]> {
  const requests = await convexQuery<
    Array<{
      _id: string;
      title: string;
      category: string;
      priority: string;
      status: string;
      createdAt: number;
      resolutionNotes?: string;
    }>
  >('maintenance:myMaintenanceRequests');

  const mapped = requests.map((request) => ({
    id: request._id,
    title: request.title,
    category: request.category,
    priority: request.priority,
    status: request.status,
    createdAt: request.createdAt,
    resolutionNotes: request.resolutionNotes,
  }));

  return mapped;
}

/** What the agency has told the tenant. */
export async function getMobileNotifications(): Promise<MobileNotification[]> {
  const notifications = await convexQuery<
    Array<{
      _id: string;
      title: string;
      body: string;
      type: string;
      isRead: boolean;
      createdAt: number;
    }>
  >('tenants:myNotifications');

  const mapped = notifications.map((notification) => ({
    id: notification._id,
    title: notification.title,
    body: notification.body,
    type: notification.type,
    isRead: notification.isRead,
    createdAt: notification.createdAt,
  }));

  return mapped;
}

/** The renewals the tenant has been offered. */
export async function getMobileRenewals(): Promise<MobileRenewal[]> {
  const renewals = await convexQuery<
    Array<{
      _id: string;
      leaseId: string;
      proposedEndDate: number;
      proposedRent: number;
      proposedEscalationPercent: number;
      status: string;
    }>
  >('tenants:myRenewals');

  return renewals.map((renewal) => ({
    id: renewal._id,
    leaseId: renewal.leaseId,
    proposedEndDate: renewal.proposedEndDate,
    proposedRent: renewal.proposedRent,
    proposedEscalationPercent: renewal.proposedEscalationPercent,
    status: renewal.status,
  }));
}

/**
 * Answer a renewal offer.
 *
 * Accepting creates the next lease straight away, so the tenant never has a
 * gap in which they have no tenancy at all.
 */
export async function answerRenewal(
  renewalId: string,
  response: 'accepted' | 'declined',
): Promise<{ declined: boolean; newLeaseId: string | null }> {
  return convexMutation<{ declined: boolean; newLeaseId: string | null }>(
    'leases:respondToRenewal',
    { renewalId, response },
  );
}
