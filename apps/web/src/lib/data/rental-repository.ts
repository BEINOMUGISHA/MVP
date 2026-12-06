import { getSessionToken } from '@/lib/auth/session';

import { convexQuery } from './convex-client';
import { isConvexConfigured } from './convex-client';
import type {
  ArrearsRecord,
  ExpenseReportRecord,
  IncomeStatementRecord,
  LandlordPortfolioRecord,
  LandlordStatementRecord,
  LeaseRecord,
  MaintenanceRequestRecord,
  PortfolioPropertyRow,
  PropertyOwnershipRecord,
  RentInvoiceRecord,
  RentReminderRecord,
  TenantRecord,
} from './types';

/**
 * The rental management data.
 *
 * The reads behind the tenancy screens: who rents, on what lease, what they
 * have been billed, what they have paid and what is still owed.
 *
 * Every function follows the same contract as the rest of the repository —
 * no deployment configured means no data, a signed-out visitor sees nothing,
 * and a backend that refuses the call leaves the screen empty rather than
 * taking the page down with it.
 */

/** The first day of this month, at midnight UTC. */
export function startOfMonth(timestamp: number = Date.now()): number {
  const date = new Date(timestamp);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
}

/** The first day of the month after this one, at midnight UTC. */
export function startOfNextMonth(timestamp: number = Date.now()): number {
  const date = new Date(timestamp);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
}

/** Read the session token, or `null` when there is nobody signed in. */
async function tokenOrNull(): Promise<string | null> {
  if (!isConvexConfigured()) return null;
  return (await getSessionToken()) ?? null;
}

/**
 * The agency's tenants.
 */
export async function getTenants(agencyId: string): Promise<TenantRecord[]> {
  const token = await tokenOrNull();
  if (!token) return [];

  try {
    const rows = await convexQuery<
      Array<{
        _id: string;
        agencyId: string;
        propertyId: string;
        userId?: string;
        fullName: string;
        phone: string;
        email?: string;
        occupation?: string;
        emergencyContactName?: string;
        emergencyContactPhone?: string;
        kycStatus: string;
        status: TenantRecord['status'];
        notes?: string;
        onboardedAt?: number;
        createdAt: number;
        updatedAt: number;
      }>
    >('tenants:listTenants', { agencyId }, token);

    return rows.map((tenant) => ({
      id: tenant._id,
      agencyId: tenant.agencyId,
      propertyId: tenant.propertyId,
      userId: tenant.userId,
      fullName: tenant.fullName,
      phone: tenant.phone,
      email: tenant.email,
      occupation: tenant.occupation,
      emergencyContactName: tenant.emergencyContactName,
      emergencyContactPhone: tenant.emergencyContactPhone,
      kycStatus: tenant.kycStatus,
      status: tenant.status,
      notes: tenant.notes,
      onboardedAt: tenant.onboardedAt,
      createdAt: tenant.createdAt,
      updatedAt: tenant.updatedAt,
    }));
  } catch {
    return [];
  }
}

/**
 * The agency's leases.
 */
export async function getLeases(agencyId: string): Promise<LeaseRecord[]> {
  const token = await tokenOrNull();
  if (!token) return [];

  try {
    const rows = await convexQuery<
      Array<{
        _id: string;
        agencyId: string;
        propertyId: string;
        tenantId: string;
        rentAmount: number;
        paymentPeriod: LeaseRecord['paymentPeriod'];
        securityDeposit: number;
        startDate: number;
        endDate: number;
        escalationPercent: number;
        status: LeaseRecord['status'];
        renewedFromLeaseId?: string;
        renewedToLeaseId?: string;
        terminatedAt?: number;
        terminationReason?: string;
        createdAt: number;
        updatedAt: number;
      }>
    >('leases:listLeases', { agencyId }, token);

    return rows.map((lease) => ({
      id: lease._id,
      agencyId: lease.agencyId,
      propertyId: lease.propertyId,
      tenantId: lease.tenantId,
      rentAmount: lease.rentAmount,
      paymentPeriod: lease.paymentPeriod,
      securityDeposit: lease.securityDeposit,
      startDate: lease.startDate,
      endDate: lease.endDate,
      escalationPercent: lease.escalationPercent,
      status: lease.status,
      renewedFromLeaseId: lease.renewedFromLeaseId,
      renewedToLeaseId: lease.renewedToLeaseId,
      terminatedAt: lease.terminatedAt,
      terminationReason: lease.terminationReason,
      createdAt: lease.createdAt,
      updatedAt: lease.updatedAt,
    }));
  } catch {
    return [];
  }
}

/**
 * The invoices the agency has raised.
 */
export async function getRentInvoices(agencyId: string): Promise<RentInvoiceRecord[]> {
  const token = await tokenOrNull();
  if (!token) return [];

  try {
    const rows = await convexQuery<
      Array<{
        _id: string;
        agencyId: string;
        leaseId: string;
        tenantId: string;
        invoiceNumber: string;
        periodStart: number;
        periodEnd: number;
        amount: number;
        amountPaid: number;
        balance: number;
        currency: RentInvoiceRecord['currency'];
        status: RentInvoiceRecord['status'];
        dueDate: number;
        issuedAt?: number;
        paidAt?: number;
        periodKey?: string;
        lateFee?: number;
        daysLate?: number;
        createdAt: number;
        updatedAt: number;
      }>
    >('rent:listRentInvoices', { agencyId }, token);

    return rows.map((invoice) => ({
      id: invoice._id,
      agencyId: invoice.agencyId,
      leaseId: invoice.leaseId,
      tenantId: invoice.tenantId,
      invoiceNumber: invoice.invoiceNumber,
      periodStart: invoice.periodStart,
      periodEnd: invoice.periodEnd,
      amount: invoice.amount,
      amountPaid: invoice.amountPaid,
      balance: invoice.balance,
      currency: invoice.currency,
      status: invoice.status,
      dueDate: invoice.dueDate,
      issuedAt: invoice.issuedAt,
      paidAt: invoice.paidAt,
      periodKey: invoice.periodKey,
      lateFee: invoice.lateFee,
      daysLate: invoice.daysLate,
      createdAt: invoice.createdAt,
      updatedAt: invoice.updatedAt,
    }));
  } catch {
    return [];
  }
}

/**
 * The leases that are behind on their rent.
 */
export async function getArrearsReport(agencyId: string): Promise<ArrearsRecord[]> {
  const token = await tokenOrNull();
  if (!token) return [];

  try {
    return await convexQuery<ArrearsRecord[]>('rent:getArrearsReport', { agencyId }, token);
  } catch {
    return [];
  }
}

/**
 * The rent reminders the agency has scheduled.
 */
export async function getRentReminders(agencyId: string): Promise<RentReminderRecord[]> {
  const token = await tokenOrNull();
  if (!token) return [];

  try {
    const rows = await convexQuery<
      Array<{
        _id: string;
        agencyId: string;
        leaseId: string;
        tenantId: string;
        invoiceId?: string;
        kind: RentReminderRecord['kind'];
        channel: string;
        scheduledFor: number;
        sentAt?: number;
        status: RentReminderRecord['status'];
        message: string;
        createdAt: number;
        updatedAt: number;
      }>
    >('rent:listRentReminders', { agencyId }, token);

    return rows.map((reminder) => ({
      id: reminder._id,
      agencyId: reminder.agencyId,
      leaseId: reminder.leaseId,
      tenantId: reminder.tenantId,
      invoiceId: reminder.invoiceId,
      kind: reminder.kind,
      channel: reminder.channel,
      scheduledFor: reminder.scheduledFor,
      sentAt: reminder.sentAt,
      status: reminder.status,
      message: reminder.message,
      createdAt: reminder.createdAt,
      updatedAt: reminder.updatedAt,
    }));
  } catch {
    return [];
  }
}

/**
 * The agency's maintenance requests.
 */
export async function getMaintenanceRequests(
  agencyId: string,
): Promise<MaintenanceRequestRecord[]> {
  const token = await tokenOrNull();
  if (!token) return [];

  try {
    const rows = await convexQuery<
      Array<{
        _id: string;
        agencyId: string;
        propertyId: string;
        tenantId: string;
        title: string;
        description: string;
        category: string;
        priority: MaintenanceRequestRecord['priority'];
        status: MaintenanceRequestRecord['status'];
        estimatedCost?: number;
        actualCost?: number;
        resolvedAt?: number;
        assignedToUserId?: string;
        assignedAt?: number;
        reportedByUserId?: string;
        photoUrls: string[];
        scheduledFor?: number;
        resolutionNotes?: string;
        completedByUserId?: string;
        completedAt?: number;
        landlordId?: string;
        createdAt: number;
        updatedAt: number;
      }>
    >('maintenance:listMaintenanceRequests', { agencyId }, token);

    return rows.map((request) => ({
      id: request._id,
      agencyId: request.agencyId,
      propertyId: request.propertyId,
      tenantId: request.tenantId,
      title: request.title,
      description: request.description,
      category: request.category,
      priority: request.priority,
      status: request.status,
      estimatedCost: request.estimatedCost,
      actualCost: request.actualCost,
      resolvedAt: request.resolvedAt,
      assignedToUserId: request.assignedToUserId,
      assignedAt: request.assignedAt,
      reportedByUserId: request.reportedByUserId,
      photoUrls: request.photoUrls ?? [],
      scheduledFor: request.scheduledFor,
      resolutionNotes: request.resolutionNotes,
      completedByUserId: request.completedByUserId,
      completedAt: request.completedAt,
      landlordId: request.landlordId,
      createdAt: request.createdAt,
      updatedAt: request.updatedAt,
    }));
  } catch {
    return [];
  }
}

/**
 * The landlords' portfolios.
 *
 * The landlord list comes from the CRM and the portfolio from the rental
 * module, so the two are read separately and joined here — a landlord with
 * no properties simply has no portfolio.
 */
export async function getLandlordPortfolios(
  agencyId: string,
  periodStart?: number,
  periodEnd?: number,
): Promise<LandlordPortfolioRecord[]> {
  const token = await tokenOrNull();
  if (!token) return [];

  try {
    const landlords = await convexQuery<
      Array<{ _id: string; fullName: string; companyName?: string; isVerified: boolean }>
    >('crm:listLandlords', { agencyId }, token);

    const portfolios: LandlordPortfolioRecord[] = [];

    for (const landlord of landlords) {
      const portfolio = await convexQuery<{
        landlord: { _id: string; fullName: string; companyName?: string; isVerified: boolean };
        properties: LandlordPortfolioRecord['properties'];
        totalProperties: number;
        occupiedProperties: number;
        occupancyRate: number;
        totalIncome: number;
      }>(
        'portfolio:getLandlordPortfolio',
        { landlordId: landlord._id, periodStart, periodEnd },
        token,
      );

      portfolios.push({
        landlordId: portfolio.landlord._id,
        landlordName: portfolio.landlord.fullName,
        companyName: portfolio.landlord.companyName,
        isVerified: portfolio.landlord.isVerified,
        properties: portfolio.properties,
        totalProperties: portfolio.totalProperties,
        occupiedProperties: portfolio.occupiedProperties,
        occupancyRate: portfolio.occupancyRate,
        totalIncome: portfolio.totalIncome,
      });
    }

    return portfolios;
  } catch {
    return [];
  }
}

/**
 * The ownership records for a landlord.
 */
export async function getLandlordOwnerships(
  landlordId: string,
): Promise<PropertyOwnershipRecord[]> {
  const token = await tokenOrNull();
  if (!token) return [];

  try {
    const rows = await convexQuery<
      Array<{
        _id: string;
        agencyId: string;
        propertyId: string;
        landlordId: string;
        ownershipType: PropertyOwnershipRecord['ownershipType'];
        sharePercent: number;
        isPrimary: boolean;
        acquiredOn?: number;
        endedOn?: number;
        notes?: string;
        createdAt: number;
        updatedAt: number;
      }>
    >('portfolio:listLandlordOwnerships', { landlordId }, token);

    return rows.map((ownership) => ({
      id: ownership._id,
      agencyId: ownership.agencyId,
      propertyId: ownership.propertyId,
      landlordId: ownership.landlordId,
      ownershipType: ownership.ownershipType,
      sharePercent: ownership.sharePercent,
      isPrimary: ownership.isPrimary,
      acquiredOn: ownership.acquiredOn,
      endedOn: ownership.endedOn,
      notes: ownership.notes,
      createdAt: ownership.createdAt,
      updatedAt: ownership.updatedAt,
    }));
  } catch {
    return [];
  }
}

/**
 * The properties across every landlord's portfolio.
 *
 * The portfolio is per landlord; the property list is what a landlord's
 * agent and manager actually work from, so it is flattened out here.
 */
export async function getPortfolioProperties(
  agencyId: string,
  periodStart?: number,
  periodEnd?: number,
): Promise<PortfolioPropertyRow[]> {
  const portfolios = await getLandlordPortfolios(agencyId, periodStart, periodEnd);

  return portfolios.flatMap((portfolio) =>
    portfolio.properties.map((property) => ({
      landlordId: portfolio.landlordId,
      landlordName: portfolio.landlordName,
      propertyId: property.propertyId,
      title: property.title,
      address: property.address,
      area: property.area,
      district: property.district,
      sharePercent: property.sharePercent,
      isOccupied: property.isOccupied,
      rentAmount: property.rentAmount,
      income: property.income,
      agentName: property.agentName ?? null,
      managerName: property.managerName ?? null,
    })),
  );
}

/**
 * The statements the agency has issued to landlords.
 */
export async function getLandlordStatements(agencyId: string): Promise<LandlordStatementRecord[]> {
  const token = await tokenOrNull();
  if (!token) return [];

  try {
    const rows = await convexQuery<
      Array<{
        _id: string;
        agencyId: string;
        landlordId: string;
        propertyId?: string;
        periodStart: number;
        periodEnd: number;
        grossIncome: number;
        totalExpenses: number;
        netIncome: number;
        managementFee: number;
        currency: LandlordStatementRecord['currency'];
        status: LandlordStatementRecord['status'];
        generatedAt: number;
        createdAt: number;
        updatedAt: number;
      }>
    >('financials:listLandlordStatements', { agencyId }, token);

    return rows.map((statement) => ({
      id: statement._id,
      agencyId: statement.agencyId,
      landlordId: statement.landlordId,
      propertyId: statement.propertyId,
      periodStart: statement.periodStart,
      periodEnd: statement.periodEnd,
      grossIncome: statement.grossIncome,
      totalExpenses: statement.totalExpenses,
      netIncome: statement.netIncome,
      managementFee: statement.managementFee,
      currency: statement.currency,
      status: statement.status,
      generatedAt: statement.generatedAt,
      createdAt: statement.createdAt,
      updatedAt: statement.updatedAt,
    }));
  } catch {
    return [];
  }
}

/**
 * The agency's income over a period.
 */
export async function getIncomeStatement(
  agencyId: string,
  periodStart: number,
  periodEnd: number,
): Promise<IncomeStatementRecord | null> {
  const token = await tokenOrNull();
  if (!token) return null;

  try {
    return await convexQuery<IncomeStatementRecord>(
      'financials:getIncomeStatement',
      { agencyId, periodStart, periodEnd },
      token,
    );
  } catch {
    return null;
  }
}

/**
 * The agency's expenses over a period.
 */
export async function getExpenseReport(
  agencyId: string,
  periodStart: number,
  periodEnd: number,
): Promise<ExpenseReportRecord | null> {
  const token = await tokenOrNull();
  if (!token) return null;

  try {
    return await convexQuery<ExpenseReportRecord>(
      'financials:getExpenseReport',
      { agencyId, periodStart, periodEnd },
      token,
    );
  } catch {
    return null;
  }
}
