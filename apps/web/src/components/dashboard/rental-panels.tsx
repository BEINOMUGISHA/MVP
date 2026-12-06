'use client';

import { formatDate, formatRelativeTime } from '@webinfo-net/shared';

import { DataTable, type DataTableColumn } from '@/components/dashboard/data-table';
import { Badge } from '@/components/ui/badge';
import type {
  ArrearsRecord,
  ExpenseReportLine,
  IncomeStatementLine,
  LandlordPortfolioRecord,
  LandlordStatementRecord,
  LeaseRecord,
  MaintenanceRequestRecord,
  PortfolioPropertyRow,
  RentInvoiceRecord,
  RentReminderRecord,
  TenantRecord,
} from '@/lib/data/types';
import { formatCount, formatPercent, presentStatus, statusBadgeVariant } from '@/lib/dashboard';

/**
 * The rental management tables.
 *
 * These wrap the shared table so that every tenancy screen searches, sorts,
 * filters and exports the same way. The data arrives from the server already
 * scoped to the agency, so the filters here only ever narrow what the caller
 * was already allowed to see.
 */

/** A status badge, so every panel words a status the same way. */
function StatusBadge({ status }: { status: string }) {
  const presentation = presentStatus(status);

  return (
    <Badge variant={statusBadgeVariant(presentation.tone)} size="sm" dot>
      {presentation.label}
    </Badge>
  );
}

/**
 * A priority badge.
 *
 * The colours run from calm to alarming, so that a list of jobs can be read
 * at a glance before a word of it is read.
 */
function PriorityBadge({ priority }: { priority: string }) {
  const tone =
    priority === 'urgent'
      ? 'danger'
      : priority === 'high'
        ? 'warning'
        : priority === 'medium'
          ? 'outline'
          : 'neutral';

  return (
    <Badge variant={tone} size="sm" dot>
      {priority.charAt(0).toUpperCase() + priority.slice(1)}
    </Badge>
  );
}

/** The agency's tenants. */
export function TenantsPanel({ tenants }: { tenants: TenantRecord[] }) {
  const columns: DataTableColumn<TenantRecord>[] = [
    {
      key: 'name',
      header: 'Tenant',
      sortValue: (row) => row.fullName,
      searchValue: (row) =>
        `${row.fullName} ${row.phone} ${row.email ?? ''} ${row.occupation ?? ''}`,
      exportValue: (row) => row.fullName,
      render: (row) => (
        <span className="min-w-0">
          <span className="block truncate font-semibold text-ink-900">{row.fullName}</span>
          <span className="block truncate text-[12px] text-ink-500">{row.phone}</span>
        </span>
      ),
    },
    {
      key: 'occupation',
      header: 'Occupation',
      sortValue: (row) => row.occupation ?? '',
      searchValue: (row) => row.occupation ?? '',
      render: (row) => <span className="text-ink-700">{row.occupation ?? '—'}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (row) => row.status,
      searchValue: (row) => row.status,
      exportValue: (row) => row.status,
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'kyc',
      header: 'KYC',
      sortValue: (row) => row.kycStatus,
      searchValue: (row) => row.kycStatus,
      render: (row) => <StatusBadge status={row.kycStatus} />,
    },
    {
      key: 'onboarded',
      header: 'Onboarded',
      sortValue: (row) => row.onboardedAt ?? row.createdAt,
      exportValue: (row) => formatDate(row.onboardedAt ?? row.createdAt),
      render: (row) => (
        <span className="text-[12px] text-ink-500">
          {formatRelativeTime(row.onboardedAt ?? row.createdAt)}
        </span>
      ),
    },
  ];

  return (
    <DataTable
      data={tenants}
      columns={columns}
      rowKey={(row) => row.id}
      exportName="tenant-records"
      searchPlaceholder="Search tenants…"
      emptyTitle="No tenants yet"
      emptyDescription="Tenants your agency has taken on will appear here."
      filters={[
        {
          key: 'status',
          label: 'Status',
          options: [
            { value: 'onboarding', label: 'Onboarding' },
            { value: 'active', label: 'Active' },
            { value: 'notice-given', label: 'Notice given' },
            { value: 'moved-out', label: 'Moved out' },
          ],
          value: (row) => row.status,
        },
        {
          key: 'kyc',
          label: 'KYC',
          options: [
            { value: 'verified', label: 'Verified' },
            { value: 'pending', label: 'Pending' },
            { value: 'unverified', label: 'Unverified' },
          ],
          value: (row) => row.kycStatus,
        },
      ]}
    />
  );
}

/** The agency's leases. */
export function LeasesPanel({ leases }: { leases: LeaseRecord[] }) {
  const columns: DataTableColumn<LeaseRecord>[] = [
    {
      key: 'rent',
      header: 'Rent',
      numeric: true,
      sortValue: (row) => row.rentAmount,
      exportValue: (row) => row.rentAmount,
      render: (row) => (
        <span className="font-semibold text-ink-900">{formatCount(row.rentAmount)}</span>
      ),
    },
    {
      key: 'period',
      header: 'Paid',
      sortValue: (row) => row.paymentPeriod,
      searchValue: (row) => row.paymentPeriod,
      render: (row) => <span className="text-ink-700">{row.paymentPeriod}</span>,
    },
    {
      key: 'term',
      header: 'Term',
      sortValue: (row) => row.startDate,
      exportValue: (row) => `${formatDate(row.startDate)} → ${formatDate(row.endDate)}`,
      render: (row) => (
        <span className="text-[12px] text-ink-500">
          {formatDate(row.startDate)} → {formatDate(row.endDate)}
        </span>
      ),
    },
    {
      key: 'deposit',
      header: 'Deposit',
      numeric: true,
      sortValue: (row) => row.securityDeposit,
      exportValue: (row) => row.securityDeposit,
      render: (row) => <span className="text-ink-700">{formatCount(row.securityDeposit)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (row) => row.status,
      searchValue: (row) => row.status,
      exportValue: (row) => row.status,
      render: (row) => <StatusBadge status={row.status} />,
    },
  ];

  return (
    <DataTable
      data={leases}
      columns={columns}
      rowKey={(row) => row.id}
      exportName="lease-records"
      searchPlaceholder="Search leases…"
      emptyTitle="No leases yet"
      emptyDescription="The agreements your agency has written will appear here."
      filters={[
        {
          key: 'status',
          label: 'Status',
          options: [
            { value: 'draft', label: 'Draft' },
            { value: 'active', label: 'Active' },
            { value: 'expired', label: 'Expired' },
            { value: 'terminated', label: 'Terminated' },
          ],
          value: (row) => row.status,
        },
        {
          key: 'period',
          label: 'Payment period',
          options: [
            { value: 'monthly', label: 'Monthly' },
            { value: 'quarterly', label: 'Quarterly' },
            { value: 'semi-annual', label: 'Semi-annual' },
            { value: 'annual', label: 'Annual' },
          ],
          value: (row) => row.paymentPeriod,
        },
      ]}
    />
  );
}

/** The leases that are behind on their rent. */
export function ArrearsPanel({ arrears }: { arrears: ArrearsRecord[] }) {
  const columns: DataTableColumn<ArrearsRecord>[] = [
    {
      key: 'arrears',
      header: 'Arrears',
      numeric: true,
      sortValue: (row) => row.arrears,
      exportValue: (row) => row.arrears,
      render: (row) => (
        <span className="font-semibold text-ink-900">{formatCount(row.arrears)}</span>
      ),
    },
    {
      key: 'outstanding',
      header: 'Outstanding',
      numeric: true,
      sortValue: (row) => row.outstanding,
      exportValue: (row) => row.outstanding,
      render: (row) => <span className="text-ink-700">{formatCount(row.outstanding)}</span>,
    },
    {
      key: 'periods',
      header: 'Periods behind',
      numeric: true,
      sortValue: (row) => row.periodsInArrears,
      exportValue: (row) => row.periodsInArrears,
      render: (row) => <span className="text-ink-700">{row.periodsInArrears}</span>,
    },
    {
      key: 'oldest',
      header: 'Oldest unpaid',
      sortValue: (row) => row.oldestUnpaidPeriod ?? '',
      searchValue: (row) => row.oldestUnpaidPeriod ?? '',
      exportValue: (row) => row.oldestUnpaidPeriod ?? '',
      render: (row) => <span className="text-ink-700">{row.oldestUnpaidPeriod ?? '—'}</span>,
    },
    {
      key: 'late',
      header: 'Days late',
      numeric: true,
      sortValue: (row) => row.daysLate,
      exportValue: (row) => row.daysLate,
      render: (row) => <span className="text-ink-700">{row.daysLate}</span>,
    },
  ];

  return (
    <DataTable
      data={arrears}
      columns={columns}
      rowKey={(row) => row.leaseId}
      exportName="rent-arrears"
      searchPlaceholder="Search arrears…"
      emptyTitle="Nothing is behind"
      emptyDescription="Every tenant on your books is up to date with their rent."
      filters={[
        {
          key: 'depth',
          label: 'How far behind',
          options: [
            { value: '1', label: '1 period' },
            { value: '2', label: '2 periods' },
            { value: '3', label: '3 or more' },
          ],
          value: (row) => {
            if (row.periodsInArrears >= 3) return '3';
            if (row.periodsInArrears === 2) return '2';
            if (row.periodsInArrears === 1) return '1';
            return undefined;
          },
        },
      ]}
    />
  );
}

/** The invoices the agency has raised. */
export function InvoicesPanel({ invoices }: { invoices: RentInvoiceRecord[] }) {
  const columns: DataTableColumn<RentInvoiceRecord>[] = [
    {
      key: 'number',
      header: 'Invoice',
      sortValue: (row) => row.invoiceNumber,
      searchValue: (row) => `${row.invoiceNumber} ${row.periodKey ?? ''}`,
      exportValue: (row) => row.invoiceNumber,
      render: (row) => (
        <span className="min-w-0">
          <span className="block truncate font-semibold text-ink-900">{row.invoiceNumber}</span>
          <span className="block truncate text-[12px] text-ink-500">{row.periodKey ?? '—'}</span>
        </span>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      numeric: true,
      sortValue: (row) => row.amount,
      exportValue: (row) => row.amount,
      render: (row) => (
        <span className="font-semibold text-ink-900">{formatCount(row.amount)}</span>
      ),
    },
    {
      key: 'paid',
      header: 'Paid',
      numeric: true,
      sortValue: (row) => row.amountPaid,
      exportValue: (row) => row.amountPaid,
      render: (row) => <span className="text-ink-700">{formatCount(row.amountPaid)}</span>,
    },
    {
      key: 'balance',
      header: 'Balance',
      numeric: true,
      sortValue: (row) => row.balance,
      exportValue: (row) => row.balance,
      render: (row) => (
        <span className={row.balance > 0 ? 'font-semibold text-ink-900' : 'text-ink-500'}>
          {formatCount(row.balance)}
        </span>
      ),
    },
    {
      key: 'due',
      header: 'Due',
      sortValue: (row) => row.dueDate,
      exportValue: (row) => formatDate(row.dueDate),
      render: (row) => <span className="text-[12px] text-ink-500">{formatDate(row.dueDate)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (row) => row.status,
      searchValue: (row) => row.status,
      exportValue: (row) => row.status,
      render: (row) => <StatusBadge status={row.status} />,
    },
  ];

  return (
    <DataTable
      data={invoices}
      columns={columns}
      rowKey={(row) => row.id}
      exportName="rent-invoices"
      searchPlaceholder="Search invoices…"
      emptyTitle="No invoices yet"
      emptyDescription="Raise a lease's invoices and the bills will appear here."
      filters={[
        {
          key: 'status',
          label: 'Status',
          options: [
            { value: 'issued', label: 'Issued' },
            { value: 'part-paid', label: 'Part paid' },
            { value: 'paid', label: 'Paid' },
            { value: 'overdue', label: 'Overdue' },
            { value: 'void', label: 'Void' },
          ],
          value: (row) => row.status,
        },
      ]}
    />
  );
}

/** The agency's maintenance requests. */
export function MaintenancePanel({ requests }: { requests: MaintenanceRequestRecord[] }) {
  const columns: DataTableColumn<MaintenanceRequestRecord>[] = [
    {
      key: 'title',
      header: 'Fault',
      sortValue: (row) => row.title,
      searchValue: (row) => `${row.title} ${row.description} ${row.category}`,
      exportValue: (row) => row.title,
      render: (row) => (
        <span className="min-w-0">
          <span className="block truncate font-semibold text-ink-900">{row.title}</span>
          <span className="block truncate text-[12px] text-ink-500">{row.category}</span>
        </span>
      ),
    },
    {
      key: 'priority',
      header: 'Priority',
      sortValue: (row) => row.priority,
      searchValue: (row) => row.priority,
      exportValue: (row) => row.priority,
      render: (row) => <PriorityBadge priority={row.priority} />,
    },
    {
      key: 'cost',
      header: 'Cost',
      numeric: true,
      sortValue: (row) => row.actualCost ?? row.estimatedCost ?? 0,
      exportValue: (row) => row.actualCost ?? row.estimatedCost ?? 0,
      render: (row) => (
        <span className="text-ink-700">
          {formatCount(row.actualCost ?? row.estimatedCost ?? 0)}
        </span>
      ),
    },
    {
      key: 'estimate',
      header: 'Estimate',
      numeric: true,
      sortValue: (row) => row.estimatedCost ?? 0,
      exportValue: (row) => row.estimatedCost ?? 0,
      render: (row) => <span className="text-ink-500">{formatCount(row.estimatedCost ?? 0)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (row) => row.status,
      searchValue: (row) => row.status,
      exportValue: (row) => row.status,
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'reported',
      header: 'Reported',
      sortValue: (row) => row.createdAt,
      exportValue: (row) => formatDate(row.createdAt),
      render: (row) => (
        <span className="text-[12px] text-ink-500">{formatRelativeTime(row.createdAt)}</span>
      ),
    },
  ];

  return (
    <DataTable
      data={requests}
      columns={columns}
      rowKey={(row) => row.id}
      exportName="maintenance-requests"
      searchPlaceholder="Search faults…"
      emptyTitle="No maintenance requests"
      emptyDescription="Faults reported by your tenants will appear here."
      filters={[
        {
          key: 'status',
          label: 'Status',
          options: [
            { value: 'open', label: 'Open' },
            { value: 'in-progress', label: 'In progress' },
            { value: 'resolved', label: 'Resolved' },
            { value: 'cancelled', label: 'Cancelled' },
          ],
          value: (row) => row.status,
        },
        {
          key: 'priority',
          label: 'Priority',
          options: [
            { value: 'urgent', label: 'Urgent' },
            { value: 'high', label: 'High' },
            { value: 'medium', label: 'Medium' },
            { value: 'low', label: 'Low' },
          ],
          value: (row) => row.priority,
        },
      ]}
    />
  );
}

/** The landlords' portfolios. */
export function LandlordPortfoliosPanel({ portfolios }: { portfolios: LandlordPortfolioRecord[] }) {
  const columns: DataTableColumn<LandlordPortfolioRecord>[] = [
    {
      key: 'landlord',
      header: 'Landlord',
      sortValue: (row) => row.landlordName,
      searchValue: (row) => `${row.landlordName} ${row.companyName ?? ''}`,
      exportValue: (row) => row.landlordName,
      render: (row) => (
        <span className="min-w-0">
          <span className="block truncate font-semibold text-ink-900">{row.landlordName}</span>
          <span className="block truncate text-[12px] text-ink-500">{row.companyName ?? '—'}</span>
        </span>
      ),
    },
    {
      key: 'properties',
      header: 'Properties',
      numeric: true,
      sortValue: (row) => row.totalProperties,
      exportValue: (row) => row.totalProperties,
      render: (row) => <span className="text-ink-700">{row.totalProperties}</span>,
    },
    {
      key: 'occupancy',
      header: 'Occupancy',
      numeric: true,
      sortValue: (row) => row.occupancyRate,
      exportValue: (row) => formatPercent(row.occupancyRate * 100),
      render: (row) => (
        <span className="text-ink-700">{formatPercent(row.occupancyRate * 100)}</span>
      ),
    },
    {
      key: 'income',
      header: 'Income',
      numeric: true,
      sortValue: (row) => row.totalIncome,
      exportValue: (row) => row.totalIncome,
      render: (row) => (
        <span className="font-semibold text-ink-900">{formatCount(row.totalIncome)}</span>
      ),
    },
  ];

  return (
    <DataTable
      data={portfolios}
      columns={columns}
      rowKey={(row) => row.landlordId}
      exportName="landlord-portfolios"
      searchPlaceholder="Search landlords…"
      emptyTitle="No landlord portfolios"
      emptyDescription="Record who owns a property and their portfolio will appear here."
    />
  );
}

/**
 * The properties across a landlord's portfolio.
 *
 * The listing agent and the property manager are different people doing
 * different jobs, and a landlord is entitled to know who to speak to about
 * which — so both are named here rather than being buried in a list of
 * assignments.
 */
export function PortfolioPropertiesPanel({ rows }: { rows: PortfolioPropertyRow[] }) {
  const columns: DataTableColumn<PortfolioPropertyRow>[] = [
    {
      key: 'property',
      header: 'Property',
      sortValue: (row) => row.title,
      searchValue: (row) => `${row.title} ${row.address} ${row.landlordName} ${row.district ?? ''}`,
      exportValue: (row) => row.title,
      render: (row) => (
        <span className="min-w-0">
          <span className="block truncate font-semibold text-ink-900">{row.title}</span>
          <span className="block truncate text-[12px] text-ink-500">{row.address}</span>
        </span>
      ),
    },
    {
      key: 'landlord',
      header: 'Owner',
      sortValue: (row) => row.landlordName,
      searchValue: (row) => row.landlordName,
      exportValue: (row) => row.landlordName,
      render: (row) => <span className="text-ink-700">{row.landlordName}</span>,
    },
    {
      key: 'agent',
      header: 'Agent',
      sortValue: (row) => row.agentName ?? '',
      searchValue: (row) => row.agentName ?? '',
      exportValue: (row) => row.agentName ?? '',
      render: (row) => <span className="text-ink-700">{row.agentName ?? '—'}</span>,
    },
    {
      key: 'manager',
      header: 'Property manager',
      sortValue: (row) => row.managerName ?? '',
      searchValue: (row) => row.managerName ?? '',
      exportValue: (row) => row.managerName ?? '',
      render: (row) => <span className="text-ink-700">{row.managerName ?? '—'}</span>,
    },
    {
      key: 'occupied',
      header: 'Let',
      sortValue: (row) => (row.isOccupied ? '1' : '0'),
      exportValue: (row) => (row.isOccupied ? 'Let' : 'Vacant'),
      render: (row) => <StatusBadge status={row.isOccupied ? 'occupied' : 'vacant'} />,
    },
    {
      key: 'income',
      header: 'Income',
      numeric: true,
      sortValue: (row) => row.income,
      exportValue: (row) => row.income,
      render: (row) => (
        <span className="font-semibold text-ink-900">{formatCount(row.income)}</span>
      ),
    },
  ];

  return (
    <DataTable
      data={rows}
      columns={columns}
      rowKey={(row) => row.propertyId}
      exportName="portfolio-properties"
      searchPlaceholder="Search properties…"
      emptyTitle="No properties on file"
      emptyDescription="Record who owns a property and it will appear here."
      filters={[
        {
          key: 'occupied',
          label: 'Occupancy',
          options: [
            { value: 'occupied', label: 'Let' },
            { value: 'vacant', label: 'Vacant' },
          ],
          value: (row) => (row.isOccupied ? 'occupied' : 'vacant'),
        },
      ]}
    />
  );
}

/** The statements the agency has issued. */
export function LandlordStatementsPanel({ statements }: { statements: LandlordStatementRecord[] }) {
  const columns: DataTableColumn<LandlordStatementRecord>[] = [
    {
      key: 'period',
      header: 'Period',
      sortValue: (row) => row.periodStart,
      exportValue: (row) => `${formatDate(row.periodStart)} → ${formatDate(row.periodEnd)}`,
      render: (row) => (
        <span className="text-[12px] text-ink-700">
          {formatDate(row.periodStart)} → {formatDate(row.periodEnd)}
        </span>
      ),
    },
    {
      key: 'gross',
      header: 'Gross income',
      numeric: true,
      sortValue: (row) => row.grossIncome,
      exportValue: (row) => row.grossIncome,
      render: (row) => <span className="text-ink-700">{formatCount(row.grossIncome)}</span>,
    },
    {
      key: 'expenses',
      header: 'Expenses',
      numeric: true,
      sortValue: (row) => row.totalExpenses,
      exportValue: (row) => row.totalExpenses,
      render: (row) => <span className="text-ink-700">{formatCount(row.totalExpenses)}</span>,
    },
    {
      key: 'fee',
      header: 'Management fee',
      numeric: true,
      sortValue: (row) => row.managementFee,
      exportValue: (row) => row.managementFee,
      render: (row) => <span className="text-ink-500">{formatCount(row.managementFee)}</span>,
    },
    {
      key: 'net',
      header: 'Net income',
      numeric: true,
      sortValue: (row) => row.netIncome,
      exportValue: (row) => row.netIncome,
      render: (row) => (
        <span className="font-semibold text-ink-900">{formatCount(row.netIncome)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (row) => row.status,
      searchValue: (row) => row.status,
      exportValue: (row) => row.status,
      render: (row) => <StatusBadge status={row.status} />,
    },
  ];

  return (
    <DataTable
      data={statements}
      columns={columns}
      rowKey={(row) => row.id}
      exportName="landlord-statements"
      searchPlaceholder="Search statements…"
      emptyTitle="No statements yet"
      emptyDescription="Generate a statement and it will appear here."
      filters={[
        {
          key: 'status',
          label: 'Status',
          options: [
            { value: 'draft', label: 'Draft' },
            { value: 'finalised', label: 'Finalised' },
          ],
          value: (row) => row.status,
        },
      ]}
    />
  );
}

/** The income statement, period by period. */
export function IncomeStatementPanel({ lines }: { lines: IncomeStatementLine[] }) {
  const columns: DataTableColumn<IncomeStatementLine>[] = [
    {
      key: 'period',
      header: 'Period',
      sortValue: (row) => row.periodKey,
      searchValue: (row) => row.periodKey,
      exportValue: (row) => row.periodKey,
      render: (row) => <span className="font-semibold text-ink-900">{row.periodKey}</span>,
    },
    {
      key: 'billed',
      header: 'Billed',
      numeric: true,
      sortValue: (row) => row.billed,
      exportValue: (row) => row.billed,
      render: (row) => <span className="text-ink-700">{formatCount(row.billed)}</span>,
    },
    {
      key: 'collected',
      header: 'Collected',
      numeric: true,
      sortValue: (row) => row.collected,
      exportValue: (row) => row.collected,
      render: (row) => (
        <span className="font-semibold text-ink-900">{formatCount(row.collected)}</span>
      ),
    },
    {
      key: 'outstanding',
      header: 'Outstanding',
      numeric: true,
      sortValue: (row) => row.outstanding,
      exportValue: (row) => row.outstanding,
      render: (row) => (
        <span className={row.outstanding > 0 ? 'font-semibold text-ink-900' : 'text-ink-500'}>
          {formatCount(row.outstanding)}
        </span>
      ),
    },
    {
      key: 'invoices',
      header: 'Invoices',
      numeric: true,
      sortValue: (row) => row.invoiceCount,
      exportValue: (row) => row.invoiceCount,
      render: (row) => <span className="text-ink-700">{row.invoiceCount}</span>,
    },
  ];

  return (
    <DataTable
      data={lines}
      columns={columns}
      rowKey={(row) => row.periodKey}
      exportName="income-statement"
      searchPlaceholder="Search periods…"
      emptyTitle="Nothing billed in this period"
      emptyDescription="Raise your leases' invoices and the income statement will fill in."
    />
  );
}

/** The agency's spending, category by category. */
export function ExpenseReportPanel({ lines }: { lines: ExpenseReportLine[] }) {
  const columns: DataTableColumn<ExpenseReportLine>[] = [
    {
      key: 'category',
      header: 'Category',
      sortValue: (row) => row.category,
      searchValue: (row) => row.category,
      exportValue: (row) => row.category,
      render: (row) => (
        <span className="font-semibold text-ink-900">
          {row.category.charAt(0).toUpperCase() + row.category.slice(1)}
        </span>
      ),
    },
    {
      key: 'total',
      header: 'Total',
      numeric: true,
      sortValue: (row) => row.total,
      exportValue: (row) => row.total,
      render: (row) => <span className="font-semibold text-ink-900">{formatCount(row.total)}</span>,
    },
    {
      key: 'count',
      header: 'Entries',
      numeric: true,
      sortValue: (row) => row.count,
      exportValue: (row) => row.count,
      render: (row) => <span className="text-ink-700">{row.count}</span>,
    },
  ];

  return (
    <DataTable
      data={lines}
      columns={columns}
      rowKey={(row) => row.category}
      exportName="expense-report"
      searchPlaceholder="Search categories…"
      emptyTitle="No expenses in this period"
      emptyDescription="Approved expenses against your properties will appear here."
    />
  );
}

/** The rent reminders the agency has scheduled. */
export function RentRemindersPanel({ reminders }: { reminders: RentReminderRecord[] }) {
  const columns: DataTableColumn<RentReminderRecord>[] = [
    {
      key: 'message',
      header: 'Reminder',
      sortValue: (row) => row.message,
      searchValue: (row) => `${row.message} ${row.kind}`,
      exportValue: (row) => row.message,
      render: (row) => (
        <span className="min-w-0">
          <span className="block truncate font-semibold text-ink-900">{row.kind}</span>
          <span className="block truncate text-[12px] text-ink-500">{row.message}</span>
        </span>
      ),
    },
    {
      key: 'channel',
      header: 'Channel',
      sortValue: (row) => row.channel,
      searchValue: (row) => row.channel,
      render: (row) => <span className="text-ink-700">{row.channel}</span>,
    },
    {
      key: 'scheduled',
      header: 'Scheduled for',
      sortValue: (row) => row.scheduledFor,
      exportValue: (row) => formatDate(row.scheduledFor),
      render: (row) => (
        <span className="text-[12px] text-ink-500">{formatDate(row.scheduledFor)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (row) => row.status,
      searchValue: (row) => row.status,
      exportValue: (row) => row.status,
      render: (row) => <StatusBadge status={row.status} />,
    },
  ];

  return (
    <DataTable
      data={reminders}
      columns={columns}
      rowKey={(row) => row.id}
      exportName="rent-reminders"
      searchPlaceholder="Search reminders…"
      emptyTitle="No reminders scheduled"
      emptyDescription="Schedule the reminders a lease owes and they will appear here."
      filters={[
        {
          key: 'status',
          label: 'Status',
          options: [
            { value: 'scheduled', label: 'Scheduled' },
            { value: 'sent', label: 'Sent' },
            { value: 'cancelled', label: 'Cancelled' },
          ],
          value: (row) => row.status,
        },
      ]}
    />
  );
}
