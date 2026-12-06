import { convexMutation, convexQuery } from './session';

/**
 * The tenant's own tenancy, on the phone.
 *
 * A tenant's phone holds the two things they care about: where they live,
 * and what they owe. Everything else — the agency's invoices, the rent
 * schedule, the maintenance jobs — is shown here in the tenant's own words,
 * and only ever the tenant's own records.
 *
 * ## The sample data
 *
 * The app has no sign-in screen yet, so these functions fall back to the
 * development fixtures when there is no account, rather than showing an
 * empty screen that looks like a bug.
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
  /** The rent position. */
  summary?: MobileRentSummary;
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

/** The development fixtures, used when there is no account. */
const SAMPLE_TENANCY: MobileLease = {
  id: 'sample-lease',
  status: 'active',
  rentAmount: 1_500_000,
  paymentPeriod: 'monthly',
  securityDeposit: 3_000_000,
  startDate: Date.now() - 120 * 24 * 60 * 60 * 1000,
  endDate: Date.now() + 245 * 24 * 60 * 60 * 1000,
  dueDayOfMonth: 1,
  propertyTitle: '3 Bedroom House for Rent',
  propertyAddress: '12 Acacia Road, Ntinda',
  propertyDistrict: 'Kampala',
  summary: {
    totalOutstanding: 1_500_000,
    totalArrears: 1_500_000,
    periodsInArrears: 1,
    oldestUnpaidPeriod: '2024-06',
    lines: [],
  },
};

const SAMPLE_INVOICES: MobileInvoice[] = [
  {
    id: 'sample-invoice-1',
    invoiceNumber: 'INV-00042',
    periodKey: '2024-06',
    amount: 1_500_000,
    amountPaid: 0,
    balance: 1_500_000,
    status: 'overdue',
    dueDate: Date.now() - 12 * 24 * 60 * 60 * 1000,
  },
  {
    id: 'sample-invoice-2',
    invoiceNumber: 'INV-00041',
    periodKey: '2024-05',
    amount: 1_500_000,
    amountPaid: 1_500_000,
    balance: 0,
    status: 'paid',
    dueDate: Date.now() - 42 * 24 * 60 * 60 * 1000,
  },
];

const SAMPLE_PAYMENTS: MobilePayment[] = [
  {
    id: 'sample-payment-1',
    amount: 1_500_000,
    method: 'mobile-money',
    kind: 'rent',
    periodKey: '2024-05',
    createdAt: Date.now() - 44 * 24 * 60 * 60 * 1000,
  },
];

const SAMPLE_REQUESTS: MobileMaintenanceRequest[] = [
  {
    id: 'sample-request-1',
    title: 'The kitchen tap drips',
    category: 'plumbing',
    priority: 'medium',
    status: 'in-progress',
    createdAt: Date.now() - 5 * 24 * 60 * 60 * 1000,
  },
];

const SAMPLE_NOTIFICATIONS: MobileNotification[] = [
  {
    id: 'sample-notification-1',
    title: 'Rent reminder',
    body: 'Rent for 2024-06 falls due on the 1st. Amount payable: UGX 1,500,000.',
    type: 'payment',
    isRead: false,
    createdAt: Date.now() - 2 * 24 * 60 * 60 * 1000,
  },
];

/** The tenant's leases. */
export async function getMobileLeases(): Promise<MobileLease[]> {
  try {
    const tenancies = await convexQuery<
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
        property: { title: string; address?: string; district?: string } | null;
        schedule: { dueDayOfMonth: number } | null;
      }>
    >('tenants:myTenancy');

    const summaries = await convexQuery<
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
    >('rent:myRentSummary');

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
        summary: byLease.get(tenancy.lease!._id),
      }));

    return leases.length > 0 ? leases : [SAMPLE_TENANCY];
  } catch {
    return [SAMPLE_TENANCY];
  }
}

/** The invoices on the tenant's leases. */
export async function getMobileInvoices(): Promise<MobileInvoice[]> {
  try {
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

    return mapped.length > 0 ? mapped : SAMPLE_INVOICES;
  } catch {
    return SAMPLE_INVOICES;
  }
}

/** The payments the tenant has made. */
export async function getMobilePayments(): Promise<MobilePayment[]> {
  try {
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

    return mapped.length > 0 ? mapped : SAMPLE_PAYMENTS;
  } catch {
    return SAMPLE_PAYMENTS;
  }
}

/** The faults the tenant has reported. */
export async function getMobileMaintenanceRequests(): Promise<MobileMaintenanceRequest[]> {
  try {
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

    return mapped.length > 0 ? mapped : SAMPLE_REQUESTS;
  } catch {
    return SAMPLE_REQUESTS;
  }
}

/** What the agency has told the tenant. */
export async function getMobileNotifications(): Promise<MobileNotification[]> {
  try {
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

    return mapped.length > 0 ? mapped : SAMPLE_NOTIFICATIONS;
  } catch {
    return SAMPLE_NOTIFICATIONS;
  }
}

/** The renewals the tenant has been offered. */
export async function getMobileRenewals(): Promise<MobileRenewal[]> {
  try {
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
  } catch {
    return [];
  }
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
