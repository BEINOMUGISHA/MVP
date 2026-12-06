'use client';

import { formatDate, formatDateTime, formatRelativeTime } from '@webinfo-net/shared';

import { DataTable, type DataTableColumn } from '@/components/dashboard/data-table';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import type {
  AgentPerformanceRow,
  CustomerRecord,
  InventoryProperty,
  LandlordRecord,
  LeadRecord,
  PaymentReportRow,
  TeamMember,
} from '@/lib/data/types';
import {
  formatCount,
  formatPercent,
  presentCustomerType,
  presentMethod,
  presentRole,
  presentStatus,
  statusBadgeVariant,
} from '@/lib/dashboard';

/**
 * The agency's tables.
 *
 * These wrap the shared table so that every agency screen searches, sorts,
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

/** The agency's property inventory. */
export function InventoryPanel({ properties }: { properties: InventoryProperty[] }) {
  const columns: DataTableColumn<InventoryProperty>[] = [
    {
      key: 'title',
      header: 'Property',
      sortValue: (row) => row.title,
      searchValue: (row) =>
        `${row.title} ${row.reference ?? ''} ${row.district} ${row.area ?? ''} ${row.propertyType}`,
      exportValue: (row) => row.title,
      render: (row) => (
        <span className="min-w-0">
          <span className="block truncate font-semibold text-ink-900">{row.title}</span>
          <span className="block truncate text-[12px] text-ink-500">
            {row.reference ? `${row.reference} · ` : ''}
            {row.area ? `${row.area}, ` : ''}
            {row.district}
          </span>
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (row) => row.status,
      searchValue: (row) => row.status,
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'availability',
      header: 'Availability',
      sortValue: (row) => row.availabilityStatus,
      searchValue: (row) => row.availabilityStatus,
      render: (row) => <StatusBadge status={row.availabilityStatus} />,
    },
    {
      key: 'verification',
      header: 'Verified',
      sortValue: (row) => row.verificationStatus,
      searchValue: (row) => row.verificationStatus,
      render: (row) => <StatusBadge status={row.verificationStatus} />,
    },
    {
      key: 'price',
      header: 'Price',
      numeric: true,
      sortValue: (row) => row.rentAmount ?? row.price ?? 0,
      exportValue: (row) => row.rentAmount ?? row.price ?? 0,
      render: (row) =>
        row.rentAmount ? (
          <span className="font-semibold text-ink-900">
            {formatCount(row.rentAmount)} {row.currency}/mo
          </span>
        ) : row.price ? (
          <span className="font-semibold text-ink-900">
            {formatCount(row.price)} {row.currency}
          </span>
        ) : (
          '—'
        ),
    },
    {
      key: 'agent',
      header: 'Agent',
      sortValue: (row) => row.agentName ?? '',
      searchValue: (row) => row.agentName ?? '',
      render: (row) => <span className="text-ink-700">{row.agentName ?? 'Unassigned'}</span>,
    },
    {
      key: 'interest',
      header: 'Interest',
      numeric: true,
      sortValue: (row) => row.inquiryCount,
      exportValue: (row) => row.inquiryCount,
      render: (row) => (
        <span className="text-ink-600">
          {row.inquiryCount} enq · {row.viewCount} views
        </span>
      ),
    },
  ];

  return (
    <DataTable
      data={properties}
      columns={columns}
      rowKey={(row) => row.id}
      exportName="property-inventory"
      searchPlaceholder="Search the inventory…"
      emptyTitle="No properties yet"
      emptyDescription="Listings your agency creates will appear here."
      filters={[
        {
          key: 'status',
          label: 'Status',
          options: [
            { value: 'published', label: 'Published' },
            { value: 'draft', label: 'Draft' },
          ],
          value: (row: InventoryProperty) => row.status,
        },
        {
          key: 'availability',
          label: 'Availability',
          options: [
            { value: 'available-now', label: 'Available now' },
            { value: 'available-from', label: 'Available from a date' },
            { value: 'occupied', label: 'Occupied' },
            { value: 'let-agreed', label: 'Let agreed' },
          ],
          value: (row: InventoryProperty) => row.availabilityStatus,
        },
        {
          key: 'transaction',
          label: 'Type',
          options: [
            { value: 'sale', label: 'For sale' },
            { value: 'rent', label: 'To rent' },
          ],
          value: (row: InventoryProperty) => row.transactionType,
        },
      ]}
    />
  );
}

/** The agency's customer records. */
export function CustomersPanel({ customers }: { customers: CustomerRecord[] }) {
  const columns: DataTableColumn<CustomerRecord>[] = [
    {
      key: 'name',
      header: 'Customer',
      sortValue: (row) => row.fullName,
      searchValue: (row) => `${row.fullName} ${row.email ?? ''} ${row.phone}`,
      exportValue: (row) => row.fullName,
      render: (row) => (
        <span className="min-w-0">
          <span className="block truncate font-semibold text-ink-900">{row.fullName}</span>
          <span className="block truncate text-[12px] text-ink-500">{row.phone}</span>
        </span>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      sortValue: (row) => row.type,
      searchValue: (row) => row.type,
      render: (row) => (
        <Badge variant="neutral" size="sm">
          {presentCustomerType(row.type)}
        </Badge>
      ),
    },
    {
      key: 'stage',
      header: 'Stage',
      sortValue: (row) => row.stage ?? '',
      searchValue: (row) => row.stage ?? '',
      render: (row) => (row.stage ? <StatusBadge status={row.stage} /> : '—'),
    },
    {
      key: 'budget',
      header: 'Budget',
      numeric: true,
      sortValue: (row) => row.budgetMax ?? 0,
      exportValue: (row) => row.budgetMax ?? 0,
      render: (row) =>
        row.budgetMax ? `${formatCount(row.budgetMax)} ${row.currency ?? 'UGX'}` : '—',
    },
    {
      key: 'kyc',
      header: 'KYC',
      sortValue: (row) => row.kycStatus,
      searchValue: (row) => row.kycStatus,
      render: (row) => <StatusBadge status={row.kycStatus} />,
    },
    {
      key: 'activity',
      header: 'Last activity',
      sortValue: (row) => row.lastActivityAt,
      exportValue: (row) => formatDate(row.lastActivityAt),
      render: (row) => (
        <span className="text-[12px] text-ink-500">{formatRelativeTime(row.lastActivityAt)}</span>
      ),
    },
  ];

  return (
    <DataTable
      data={customers}
      columns={columns}
      rowKey={(row) => row.id}
      exportName="customer-records"
      searchPlaceholder="Search customers…"
      emptyTitle="No customers yet"
      emptyDescription="Customers your agency has dealt with will appear here."
      filters={[
        {
          key: 'type',
          label: 'Type',
          options: [
            { value: 'buyer', label: 'Buyer' },
            { value: 'tenant', label: 'Tenant' },
            { value: 'landlord', label: 'Landlord' },
            { value: 'seller', label: 'Seller' },
          ],
          value: (row: CustomerRecord) => row.type,
        },
        {
          key: 'kyc',
          label: 'KYC',
          options: [
            { value: 'verified', label: 'Verified' },
            { value: 'pending', label: 'Pending' },
            { value: 'unverified', label: 'Unverified' },
          ],
          value: (row: CustomerRecord) => row.kycStatus,
        },
      ]}
    />
  );
}

/** The agency's landlord records. */
export function LandlordsPanel({ landlords }: { landlords: LandlordRecord[] }) {
  const columns: DataTableColumn<LandlordRecord>[] = [
    {
      key: 'name',
      header: 'Landlord',
      sortValue: (row) => row.fullName,
      searchValue: (row) => `${row.fullName} ${row.email ?? ''} ${row.phone} ${row.district ?? ''}`,
      exportValue: (row) => row.fullName,
      render: (row) => (
        <span className="min-w-0">
          <span className="block truncate font-semibold text-ink-900">{row.fullName}</span>
          <span className="block truncate text-[12px] text-ink-500">{row.phone}</span>
        </span>
      ),
    },
    {
      key: 'district',
      header: 'District',
      sortValue: (row) => row.district ?? '',
      searchValue: (row) => row.district ?? '',
      render: (row) => <span className="text-ink-700">{row.district ?? '—'}</span>,
    },
    {
      key: 'properties',
      header: 'Properties',
      numeric: true,
      sortValue: (row) => row.propertyCount,
      exportValue: (row) => row.propertyCount,
      render: (row) => formatCount(row.propertyCount),
    },
    {
      key: 'outstanding',
      header: 'Outstanding',
      numeric: true,
      sortValue: (row) => row.outstandingBalance,
      exportValue: (row) => row.outstandingBalance,
      render: (row) => (
        <span className="font-semibold text-ink-900">{formatCount(row.outstandingBalance)}</span>
      ),
    },
    {
      key: 'kyc',
      header: 'KYC',
      sortValue: (row) => row.kycStatus,
      searchValue: (row) => row.kycStatus,
      render: (row) => <StatusBadge status={row.kycStatus} />,
    },
    {
      key: 'since',
      header: 'Since',
      sortValue: (row) => row.createdAt,
      exportValue: (row) => formatDate(row.createdAt),
      render: (row) => (
        <span className="text-[12px] text-ink-500">{formatDate(row.createdAt)}</span>
      ),
    },
  ];

  return (
    <DataTable
      data={landlords}
      columns={columns}
      rowKey={(row) => row.id}
      exportName="landlords"
      searchPlaceholder="Search landlords…"
      emptyTitle="No landlords yet"
      emptyDescription="The property owners your agency manages will appear here."
      filters={[
        {
          key: 'kyc',
          label: 'KYC',
          options: [
            { value: 'verified', label: 'Verified' },
            { value: 'pending', label: 'Pending' },
            { value: 'unverified', label: 'Unverified' },
          ],
          value: (row: LandlordRecord) => row.kycStatus,
        },
      ]}
    />
  );
}

/** The agency's pipeline of leads. */
export function LeadsPanel({ leads }: { leads: LeadRecord[] }) {
  const columns: DataTableColumn<LeadRecord>[] = [
    {
      key: 'name',
      header: 'Lead',
      sortValue: (row) => row.fullName,
      searchValue: (row) =>
        `${row.fullName} ${row.email ?? ''} ${row.phone} ${row.propertyTitle ?? ''}`,
      exportValue: (row) => row.fullName,
      render: (row) => (
        <span className="min-w-0">
          <span className="block truncate font-semibold text-ink-900">{row.fullName}</span>
          <span className="block truncate text-[12px] text-ink-500">{row.phone}</span>
        </span>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      sortValue: (row) => row.type,
      searchValue: (row) => row.type,
      render: (row) => (
        <Badge variant="neutral" size="sm">
          {presentCustomerType(row.type)}
        </Badge>
      ),
    },
    {
      key: 'property',
      header: 'Property',
      sortValue: (row) => row.propertyTitle ?? '',
      searchValue: (row) => row.propertyTitle ?? '',
      render: (row) => (
        <span className="block max-w-xs truncate text-ink-700">{row.propertyTitle ?? '—'}</span>
      ),
    },
    {
      key: 'budget',
      header: 'Budget',
      numeric: true,
      sortValue: (row) => row.budgetMax ?? 0,
      exportValue: (row) => row.budgetMax ?? 0,
      render: (row) =>
        row.budgetMax ? `${formatCount(row.budgetMax)} ${row.currency ?? 'UGX'}` : '—',
    },
    {
      key: 'agent',
      header: 'Agent',
      sortValue: (row) => row.agentName ?? '',
      searchValue: (row) => row.agentName ?? '',
      render: (row) => <span className="text-ink-700">{row.agentName ?? 'Unassigned'}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (row) => row.status,
      searchValue: (row) => row.status,
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'received',
      header: 'Received',
      sortValue: (row) => row.createdAt,
      exportValue: (row) => formatDateTime(row.createdAt),
      render: (row) => (
        <span className="text-[12px] text-ink-500">{formatRelativeTime(row.createdAt)}</span>
      ),
    },
  ];

  return (
    <DataTable
      data={leads}
      columns={columns}
      rowKey={(row) => row.id}
      exportName="leads"
      searchPlaceholder="Search leads…"
      emptyTitle="No leads yet"
      emptyDescription="Enquiries your agency has received will appear here."
      filters={[
        {
          key: 'status',
          label: 'Status',
          options: [
            { value: 'new', label: 'New' },
            { value: 'read', label: 'Read' },
            { value: 'resolved', label: 'Resolved' },
            { value: 'active', label: 'Active' },
          ],
          value: (row: LeadRecord) => row.status,
        },
        {
          key: 'type',
          label: 'Type',
          options: [
            { value: 'buyer', label: 'Buyer' },
            { value: 'tenant', label: 'Tenant' },
            { value: 'landlord', label: 'Landlord' },
            { value: 'seller', label: 'Seller' },
          ],
          value: (row: LeadRecord) => row.type,
        },
      ]}
    />
  );
}

/** The agency's team. */
export function TeamPanel({ members }: { members: TeamMember[] }) {
  const columns: DataTableColumn<TeamMember>[] = [
    {
      key: 'name',
      header: 'Name',
      sortValue: (row) => row.fullName,
      searchValue: (row) => `${row.fullName} ${row.email} ${row.phone ?? ''}`,
      exportValue: (row) => row.fullName,
      render: (row) => (
        <span className="flex min-w-0 items-center gap-3">
          <Avatar name={row.fullName} src={row.avatarUrl} size="xs" />
          <span className="min-w-0">
            <span className="block truncate font-semibold text-ink-900">{row.fullName}</span>
            <span className="block truncate text-[12px] text-ink-500">{row.email}</span>
          </span>
        </span>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      sortValue: (row) => row.agencyRole,
      searchValue: (row) => row.agencyRole,
      render: (row) => (
        <Badge variant="neutral" size="sm">
          {presentRole(row.agencyRole)}
        </Badge>
      ),
    },
    {
      key: 'scope',
      header: 'Scope',
      sortValue: (row) => row.scope,
      searchValue: (row) => row.scope,
      render: (row) => (
        <span className="text-[12px] text-ink-600">
          {row.scope === 'assigned' ? 'Assigned listings' : 'Whole agency'}
        </span>
      ),
    },
    {
      key: 'permissions',
      header: 'Permissions',
      searchValue: (row) =>
        `${row.canManageListings ? 'manage listings' : ''} ${
          row.canManageTeam ? 'manage team' : ''
        }`.trim(),
      render: (row) => (
        <span className="flex flex-wrap gap-1">
          {row.canManageListings ? (
            <Badge variant="outline" size="sm">
              Listings
            </Badge>
          ) : null}
          {row.canManageTeam ? (
            <Badge variant="outline" size="sm">
              Team
            </Badge>
          ) : null}
          {!row.canManageListings && !row.canManageTeam ? (
            <span className="text-[12px] text-ink-400">Standard</span>
          ) : null}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (row) => (row.isActive ? 'active' : 'inactive'),
      searchValue: (row) => (row.isActive ? 'active' : 'inactive'),
      render: (row) => <StatusBadge status={row.isActive ? 'active' : 'inactive'} />,
    },
    {
      key: 'joined',
      header: 'Joined',
      sortValue: (row) => row.joinedAt,
      exportValue: (row) => formatDate(row.joinedAt),
      render: (row) => <span className="text-[12px] text-ink-500">{formatDate(row.joinedAt)}</span>,
    },
  ];

  return (
    <DataTable
      data={members}
      columns={columns}
      rowKey={(row) => row.id}
      exportName="agency-team"
      searchPlaceholder="Search the team…"
      emptyTitle="Nobody on the team yet"
      emptyDescription="Invite your first agent to get started."
      filters={[
        {
          key: 'role',
          label: 'Role',
          options: [
            { value: 'agency-owner', label: 'Owner' },
            { value: 'agency-admin', label: 'Administrator' },
            { value: 'agency-manager', label: 'Manager' },
            { value: 'property-manager', label: 'Property manager' },
            { value: 'agent', label: 'Agent' },
          ],
          value: (row: TeamMember) => row.agencyRole,
        },
        {
          key: 'status',
          label: 'Status',
          options: [
            { value: 'active', label: 'Active' },
            { value: 'inactive', label: 'Inactive' },
          ],
          value: (row: TeamMember) => (row.isActive ? 'active' : 'inactive'),
        },
      ]}
    />
  );
}

/** The agency's agents, with how each is performing. */
export function AgentsPanel({ agents }: { agents: AgentPerformanceRow[] }) {
  const columns: DataTableColumn<AgentPerformanceRow>[] = [
    {
      key: 'name',
      header: 'Agent',
      sortValue: (row) => row.fullName,
      searchValue: (row) => `${row.fullName} ${row.email ?? ''} ${row.phone ?? ''}`,
      exportValue: (row) => row.fullName,
      render: (row) => (
        <span className="flex min-w-0 items-center gap-3">
          <Avatar name={row.fullName} src={row.avatarUrl} size="xs" />
          <span className="min-w-0">
            <span className="block truncate font-semibold text-ink-900">{row.fullName}</span>
            <span className="block truncate text-[12px] text-ink-500">{row.email}</span>
          </span>
        </span>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      sortValue: (row) => row.agencyRole,
      searchValue: (row) => row.agencyRole,
      render: (row) => (
        <span className="flex flex-col gap-1">
          <Badge variant="neutral" size="sm">
            {presentRole(row.agencyRole)}
          </Badge>
          {!row.isActive ? (
            <Badge variant="warning" size="sm">
              Inactive
            </Badge>
          ) : null}
        </span>
      ),
    },
    {
      key: 'properties',
      header: 'Listings',
      numeric: true,
      sortValue: (row) => row.properties,
      exportValue: (row) => row.properties,
      render: (row) => formatCount(row.properties),
    },
    {
      key: 'enquiries',
      header: 'Enquiries',
      numeric: true,
      sortValue: (row) => row.enquiries,
      exportValue: (row) => row.enquiries,
      render: (row) => formatCount(row.enquiries),
    },
    {
      key: 'viewings',
      header: 'Viewings',
      numeric: true,
      sortValue: (row) => row.completedViewings,
      exportValue: (row) => row.completedViewings,
      render: (row) => formatCount(row.completedViewings),
    },
    {
      key: 'conversion',
      header: 'Conversion',
      numeric: true,
      sortValue: (row) => row.conversionRate.percentage,
      exportValue: (row) => row.conversionRate.percentage,
      render: (row) => formatPercent(row.conversionRate.percentage),
    },
    {
      key: 'commission',
      header: 'Commission',
      numeric: true,
      sortValue: (row) => row.commissionEarned,
      exportValue: (row) => row.commissionEarned,
      render: (row) => (
        <span className="font-semibold text-ink-900">{formatCount(row.commissionEarned)}</span>
      ),
    },
  ];

  return (
    <DataTable
      data={agents}
      columns={columns}
      rowKey={(row) => row.userId}
      exportName="agent-performance"
      searchPlaceholder="Search agents…"
      emptyTitle="No agents yet"
      emptyDescription="Invite agents to your agency to see how they perform."
      filters={[
        {
          key: 'role',
          label: 'Role',
          options: [
            { value: 'agency-owner', label: 'Owner' },
            { value: 'agency-admin', label: 'Administrator' },
            { value: 'agency-manager', label: 'Manager' },
            { value: 'property-manager', label: 'Property manager' },
            { value: 'agent', label: 'Agent' },
          ],
          value: (row: AgentPerformanceRow) => row.agencyRole,
        },
        {
          key: 'status',
          label: 'Status',
          options: [
            { value: 'active', label: 'Active' },
            { value: 'inactive', label: 'Inactive' },
          ],
          value: (row: AgentPerformanceRow) => (row.isActive ? 'active' : 'inactive'),
        },
      ]}
    />
  );
}

/** One row of the agency's commission ledger. */
export interface CommissionLedgerRow {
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
}

/** The agency's commission ledger. */
export function CommissionsPanel({ commissions }: { commissions: CommissionLedgerRow[] }) {
  const columns: DataTableColumn<CommissionLedgerRow>[] = [
    {
      key: 'property',
      header: 'Property',
      sortValue: (row) => row.propertyTitle ?? '',
      searchValue: (row) => `${row.propertyTitle ?? ''} ${row.agentName ?? ''} ${row.notes ?? ''}`,
      exportValue: (row) => row.propertyTitle ?? '',
      render: (row) => (
        <span className="min-w-0">
          <span className="block truncate font-semibold text-ink-900">
            {row.propertyTitle ?? 'General commission'}
          </span>
          <span className="block truncate text-[12px] text-ink-500">
            {row.agentName ?? 'No agent named'}
          </span>
        </span>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      sortValue: (row) => row.type,
      searchValue: (row) => row.type,
      render: (row) => (
        <Badge variant="neutral" size="sm">
          {row.type}
        </Badge>
      ),
    },
    {
      key: 'basis',
      header: 'Basis',
      sortValue: (row) => row.basis,
      searchValue: (row) => row.basis,
      render: (row) => <span className="text-ink-700">{row.basis}</span>,
    },
    {
      key: 'rate',
      header: 'Rate',
      numeric: true,
      sortValue: (row) => row.rate,
      exportValue: (row) => row.rate,
      render: (row) => formatPercent(row.rate, 1),
    },
    {
      key: 'amount',
      header: 'Amount',
      numeric: true,
      sortValue: (row) => row.amount,
      exportValue: (row) => row.amount,
      render: (row) => (
        <span className="font-semibold text-ink-900">
          {formatCount(row.amount)} {row.currency}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (row) => row.status,
      searchValue: (row) => row.status,
      render: (row) => (
        <span className="flex items-center gap-2">
          <StatusBadge status={row.status} />
          {row.overdue ? (
            <Badge variant="danger" size="sm">
              Overdue
            </Badge>
          ) : null}
        </span>
      ),
    },
    {
      key: 'due',
      header: 'Due',
      sortValue: (row) => row.dueDate ?? 0,
      exportValue: (row) => (row.dueDate ? formatDate(row.dueDate) : ''),
      render: (row) =>
        row.dueDate ? (
          <span className="text-[12px] text-ink-500">{formatDate(row.dueDate)}</span>
        ) : (
          '—'
        ),
    },
  ];

  return (
    <DataTable
      data={commissions}
      columns={columns}
      rowKey={(row) => row.id}
      exportName="commissions"
      searchPlaceholder="Search the ledger…"
      emptyTitle="No commission recorded yet"
      emptyDescription="Commission appears here when a deal is recorded against your agency."
      filters={[
        {
          key: 'status',
          label: 'Status',
          options: [
            { value: 'projected', label: 'Projected' },
            { value: 'pending', label: 'Pending' },
            { value: 'approved', label: 'Approved' },
            { value: 'paid', label: 'Paid' },
          ],
          value: (row: CommissionLedgerRow) => row.status,
        },
        {
          key: 'type',
          label: 'Type',
          options: [
            { value: 'agency', label: 'Agency' },
            { value: 'agent', label: 'Agent' },
            { value: 'referral', label: 'Referral' },
            { value: 'landlord', label: 'Landlord' },
            { value: 'deduction', label: 'Deduction' },
          ],
          value: (row: CommissionLedgerRow) => row.type,
        },
      ]}
    />
  );
}

/** The agency's payment report. */
export function PaymentReportPanel({ rows }: { rows: PaymentReportRow[] }) {
  const columns: DataTableColumn<PaymentReportRow>[] = [
    {
      key: 'reference',
      header: 'Reference',
      sortValue: (row) => row.reference,
      searchValue: (row) => row.reference,
      exportValue: (row) => row.reference,
      render: (row) => <span className="font-mono text-[12px] text-ink-700">{row.reference}</span>,
    },
    {
      key: 'date',
      header: 'Date',
      sortValue: (row) => row.paidAt,
      searchValue: (row) => formatDate(row.paidAt),
      exportValue: (row) => formatDateTime(row.paidAt),
      render: (row) => <span className="text-[12px] text-ink-500">{formatDate(row.paidAt)}</span>,
    },
    {
      key: 'category',
      header: 'For',
      sortValue: (row) => row.category,
      searchValue: (row) => row.category,
      render: (row) => (
        <Badge variant="neutral" size="sm">
          {row.category === 'rent' ? 'Rent' : 'Viewing package'}
        </Badge>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      sortValue: (row) => row.customerName,
      searchValue: (row) => `${row.customerName} ${row.propertyTitle ?? ''}`,
      exportValue: (row) => row.customerName,
      render: (row) => (
        <span className="min-w-0">
          <span className="block truncate font-semibold text-ink-900">{row.customerName}</span>
          <span className="block truncate text-[12px] text-ink-500">
            {row.propertyTitle ?? '—'}
          </span>
        </span>
      ),
    },
    {
      key: 'method',
      header: 'Method',
      sortValue: (row) => row.method,
      searchValue: (row) => row.method,
      render: (row) => <span className="text-ink-700">{presentMethod(row.method)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (row) => row.status,
      searchValue: (row) => row.status,
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'amount',
      header: 'Amount',
      numeric: true,
      sortValue: (row) => row.amount,
      exportValue: (row) => row.amount,
      render: (row) => (
        <span className="font-semibold text-ink-900">
          {formatCount(row.amount)} {row.currency}
        </span>
      ),
    },
  ];

  return (
    <DataTable
      data={rows}
      columns={columns}
      rowKey={(row) => row.id}
      exportName="payment-report"
      searchPlaceholder="Search the report…"
      emptyTitle="No payments in this period"
      emptyDescription="Rent collected and viewing packages sold will appear here."
      filters={[
        {
          key: 'category',
          label: 'For',
          options: [
            { value: 'rent', label: 'Rent' },
            { value: 'viewing-package', label: 'Viewing package' },
          ],
          value: (row: PaymentReportRow) => row.category,
        },
        {
          key: 'status',
          label: 'Status',
          options: [
            { value: 'completed', label: 'Completed' },
            { value: 'verified', label: 'Verified' },
            { value: 'pending', label: 'Pending' },
            { value: 'failed', label: 'Failed' },
          ],
          value: (row: PaymentReportRow) => row.status,
        },
        {
          key: 'method',
          label: 'Method',
          options: [
            { value: 'cash', label: 'Cash' },
            { value: 'bank-transfer', label: 'Bank transfer' },
            { value: 'mobile-money', label: 'Mobile money' },
            { value: 'cheque', label: 'Cheque' },
            { value: 'card', label: 'Card' },
          ],
          value: (row: PaymentReportRow) => row.method,
        },
      ]}
    />
  );
}
