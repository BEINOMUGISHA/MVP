'use client';

import { formatDate, formatDateTime, formatRelativeTime } from '@webinfo-net/shared';

import { DataTable, type DataTableColumn } from '@/components/dashboard/data-table';
import { Badge } from '@/components/ui/badge';
import type {
  AgentCommission,
  AgentCustomer,
  AgentEnquiry,
  AgentFollowUp,
  AgentOffer,
  AgentProperty,
  AgentViewing,
} from '@/lib/data/types';
import {
  formatCount,
  formatPercent,
  presentCustomerType,
  presentStatus,
  statusBadgeVariant,
} from '@/lib/dashboard';

/**
 * The agent's tables.
 *
 * Each panel is a client component because the table it wraps is interactive —
 * searchable, sortable, filterable and exportable. The data arrives from the
 * server already filtered to the agent, so nothing here can widen what they
 * see.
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

/** The agent's listings. */
export function AgentPropertiesPanel({ properties }: { properties: AgentProperty[] }) {
  const columns: DataTableColumn<AgentProperty>[] = [
    {
      key: 'title',
      header: 'Property',
      sortValue: (row) => row.title,
      searchValue: (row) => `${row.title} ${row.district} ${row.area ?? ''} ${row.transactionType}`,
      render: (row) => (
        <span className="min-w-0">
          <span className="block truncate font-semibold text-ink-900">{row.title}</span>
          <span className="block truncate text-[12px] text-ink-500">
            {row.area ? `${row.area}, ` : ''}
            {row.district} · {row.transactionType === 'sale' ? 'For sale' : 'To rent'}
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
      key: 'price',
      header: 'Price',
      numeric: true,
      sortValue: (row) => row.rentAmount ?? row.price ?? 0,
      exportValue: (row) => row.rentAmount ?? row.price ?? 0,
      render: (row) => (
        <span className="font-semibold text-ink-900">
          {row.rentAmount
            ? `${formatCount(row.rentAmount)} ${row.currency}/mo`
            : row.price
              ? `${formatCount(row.price)} ${row.currency}`
              : '—'}
        </span>
      ),
    },
    {
      key: 'enquiries',
      header: 'Enquiries',
      numeric: true,
      sortValue: (row) => row.inquiryCount,
      exportValue: (row) => row.inquiryCount,
      render: (row) => formatCount(row.inquiryCount),
    },
    {
      key: 'views',
      header: 'Views',
      numeric: true,
      sortValue: (row) => row.viewCount,
      exportValue: (row) => row.viewCount,
      render: (row) => formatCount(row.viewCount),
    },
    {
      key: 'listed',
      header: 'Listed',
      sortValue: (row) => row.publishedAt ?? row.createdAt,
      exportValue: (row) => formatDate(row.publishedAt ?? row.createdAt),
      render: (row) => (
        <span className="text-[12px] text-ink-500">
          {formatRelativeTime(row.publishedAt ?? row.createdAt)}
        </span>
      ),
    },
  ];

  return (
    <DataTable
      data={properties}
      columns={columns}
      rowKey={(row) => row.id}
      exportName="my-properties"
      searchPlaceholder="Search your listings…"
      emptyTitle="No listings assigned yet"
      emptyDescription="Listings you create, or that are assigned to you, will appear here."
      filters={[
        {
          key: 'status',
          label: 'Status',
          options: [
            { value: 'published', label: 'Published' },
            { value: 'draft', label: 'Draft' },
          ],
          value: (row: AgentProperty) => row.status,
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
          value: (row: AgentProperty) => row.availabilityStatus,
        },
      ]}
    />
  );
}

/** The agent's customers. */
export function AgentCustomersPanel({ customers }: { customers: AgentCustomer[] }) {
  const columns: DataTableColumn<AgentCustomer>[] = [
    {
      key: 'name',
      header: 'Customer',
      sortValue: (row) => row.fullName,
      searchValue: (row) => `${row.fullName} ${row.email ?? ''} ${row.phone}`,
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
      header: 'Activity',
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
      exportName="my-customers"
      searchPlaceholder="Search your customers…"
      emptyTitle="No customers yet"
      emptyDescription="Customers whose enquiries you have handled will appear here."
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
          value: (row: AgentCustomer) => row.type,
        },
        {
          key: 'kyc',
          label: 'KYC',
          options: [
            { value: 'verified', label: 'Verified' },
            { value: 'pending', label: 'Pending' },
            { value: 'unverified', label: 'Unverified' },
          ],
          value: (row: AgentCustomer) => row.kycStatus,
        },
      ]}
    />
  );
}

/** The agent's enquiries. */
export function AgentEnquiriesPanel({ enquiries }: { enquiries: AgentEnquiry[] }) {
  const columns: DataTableColumn<AgentEnquiry>[] = [
    {
      key: 'guest',
      header: 'From',
      sortValue: (row) => row.guestName,
      searchValue: (row) => `${row.guestName} ${row.guestPhone} ${row.guestEmail ?? ''}`,
      render: (row) => (
        <span className="min-w-0">
          <span className="block truncate font-semibold text-ink-900">{row.guestName}</span>
          <span className="block truncate text-[12px] text-ink-500">{row.guestPhone}</span>
        </span>
      ),
    },
    {
      key: 'property',
      header: 'Property',
      sortValue: (row) => row.propertyTitle,
      searchValue: (row) => row.propertyTitle,
      render: (row) => <span className="text-ink-700">{row.propertyTitle}</span>,
    },
    {
      key: 'message',
      header: 'Message',
      searchValue: (row) => row.message,
      render: (row) => (
        <span className="block max-w-xs truncate text-[12px] text-ink-500">{row.message}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (row) => (row.isResolved ? 'resolved' : row.isRead ? 'read' : 'new'),
      searchValue: (row) => (row.isResolved ? 'resolved' : row.isRead ? 'read' : 'new'),
      render: (row) => (
        <StatusBadge status={row.isResolved ? 'resolved' : row.isRead ? 'read' : 'new'} />
      ),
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
      data={enquiries}
      columns={columns}
      rowKey={(row) => row.id}
      exportName="my-enquiries"
      searchPlaceholder="Search enquiries…"
      emptyTitle="No enquiries yet"
      emptyDescription="Enquiries about your listings will arrive here."
      filters={[
        {
          key: 'status',
          label: 'Status',
          options: [
            { value: 'new', label: 'New' },
            { value: 'read', label: 'Read' },
            { value: 'resolved', label: 'Resolved' },
          ],
          value: (row: AgentEnquiry) => (row.isResolved ? 'resolved' : row.isRead ? 'read' : 'new'),
        },
      ]}
    />
  );
}

/**
 * The agent's diary.
 *
 * The viewings are grouped by the day they fall on, because an agent does not
 * think of their week as a flat list — they think "Tuesday, three viewings".
 */
export function AgentDiaryPanel({ viewings }: { viewings: AgentViewing[] }) {
  const columns: DataTableColumn<AgentViewing>[] = [
    {
      key: 'when',
      header: 'When',
      sortValue: (row) => row.scheduledFor,
      searchValue: (row) => `${formatDate(row.scheduledFor)} ${row.slot}`,
      exportValue: (row) => formatDateTime(row.scheduledFor),
      render: (row) => (
        <span className="min-w-0">
          <span className="block font-semibold text-ink-900">{formatDate(row.scheduledFor)}</span>
          <span className="block text-[12px] text-ink-500">{row.slot}</span>
        </span>
      ),
    },
    {
      key: 'property',
      header: 'Property',
      sortValue: (row) => row.propertyTitle,
      searchValue: (row) => row.propertyTitle,
      render: (row) => <span className="text-ink-700">{row.propertyTitle}</span>,
    },
    {
      key: 'guest',
      header: 'Guest',
      sortValue: (row) => row.guestName,
      searchValue: (row) => `${row.guestName} ${row.guestPhone}`,
      render: (row) => (
        <span className="min-w-0">
          <span className="block truncate font-semibold text-ink-900">{row.guestName}</span>
          <span className="block truncate text-[12px] text-ink-500">{row.guestPhone}</span>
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
  ];

  return (
    <DataTable
      data={viewings}
      columns={columns}
      rowKey={(row) => row.id}
      exportName="my-diary"
      searchPlaceholder="Search your diary…"
      emptyTitle="Nothing in your diary"
      emptyDescription="Viewings you have been scheduled to host will appear here."
      filters={[
        {
          key: 'status',
          label: 'Status',
          options: [
            { value: 'scheduled', label: 'Scheduled' },
            { value: 'confirmed', label: 'Confirmed' },
            { value: 'completed', label: 'Completed' },
            { value: 'cancelled', label: 'Cancelled' },
            { value: 'no-show', label: 'No show' },
          ],
          value: (row: AgentViewing) => row.status,
        },
      ]}
    />
  );
}

/** The agent's follow-up tasks. */
export function AgentFollowUpsPanel({ followUps }: { followUps: AgentFollowUp[] }) {
  const columns: DataTableColumn<AgentFollowUp>[] = [
    {
      key: 'guest',
      header: 'Guest',
      sortValue: (row) => row.guestName,
      searchValue: (row) => `${row.guestName} ${row.propertyTitle}`,
      render: (row) => (
        <span className="min-w-0">
          <span className="block truncate font-semibold text-ink-900">{row.guestName}</span>
          <span className="block truncate text-[12px] text-ink-500">{row.propertyTitle}</span>
        </span>
      ),
    },
    {
      key: 'note',
      header: 'Note',
      searchValue: (row) => `${row.note} ${row.outcome ?? ''}`,
      render: (row) => (
        <span className="block max-w-sm">
          <span className="block truncate text-[13px] text-ink-700">{row.note}</span>
          {row.outcome ? (
            <span className="block truncate text-[12px] text-ink-500">Outcome: {row.outcome}</span>
          ) : null}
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
      key: 'due',
      header: 'Due',
      sortValue: (row) => row.dueAt ?? 0,
      exportValue: (row) => (row.dueAt ? formatDate(row.dueAt) : ''),
      render: (row) =>
        row.dueAt ? (
          <span className="text-[12px] text-ink-500">{formatRelativeTime(row.dueAt)}</span>
        ) : (
          '—'
        ),
    },
  ];

  return (
    <DataTable
      data={followUps}
      columns={columns}
      rowKey={(row) => row.id}
      exportName="my-follow-ups"
      searchPlaceholder="Search follow-ups…"
      emptyTitle="Nothing to follow up"
      emptyDescription="Tasks you add after a viewing will appear here."
    />
  );
}

/** The agent's offers. */
export function AgentOffersPanel({ offers }: { offers: AgentOffer[] }) {
  const columns: DataTableColumn<AgentOffer>[] = [
    {
      key: 'property',
      header: 'Property',
      sortValue: (row) => row.propertyTitle,
      searchValue: (row) => `${row.propertyTitle} ${row.customerName ?? ''}`,
      render: (row) => (
        <span className="min-w-0">
          <span className="block truncate font-semibold text-ink-900">{row.propertyTitle}</span>
          <span className="block truncate text-[12px] text-ink-500">
            {row.customerName ?? 'No customer on file'}
          </span>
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
        <span className="font-semibold text-ink-900">
          {formatCount(row.amount)} {row.currency}
        </span>
      ),
    },
    {
      key: 'offeredBy',
      header: 'Offered by',
      sortValue: (row) => row.offeredBy,
      searchValue: (row) => row.offeredBy,
      render: (row) => (
        <Badge variant="neutral" size="sm">
          {row.offeredBy}
        </Badge>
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
      key: 'expires',
      header: 'Expires',
      sortValue: (row) => row.expiresAt ?? 0,
      exportValue: (row) => (row.expiresAt ? formatDate(row.expiresAt) : ''),
      render: (row) =>
        row.expiresAt ? (
          <span className="text-[12px] text-ink-500">{formatDate(row.expiresAt)}</span>
        ) : (
          '—'
        ),
    },
  ];

  return (
    <DataTable
      data={offers}
      columns={columns}
      rowKey={(row) => row.id}
      exportName="my-offers"
      searchPlaceholder="Search offers…"
      emptyTitle="No offers yet"
      emptyDescription="Offers on your listings will appear here."
      filters={[
        {
          key: 'status',
          label: 'Status',
          options: [
            { value: 'submitted', label: 'Submitted' },
            { value: 'countered', label: 'Countered' },
            { value: 'accepted', label: 'Accepted' },
            { value: 'rejected', label: 'Rejected' },
            { value: 'withdrawn', label: 'Withdrawn' },
          ],
          value: (row: AgentOffer) => row.status,
        },
      ]}
    />
  );
}

/** The agent's commission record. */
export function AgentCommissionsPanel({ commissions }: { commissions: AgentCommission[] }) {
  const columns: DataTableColumn<AgentCommission>[] = [
    {
      key: 'property',
      header: 'Property',
      sortValue: (row) => row.propertyTitle ?? '',
      searchValue: (row) => row.propertyTitle ?? '',
      render: (row) => <span className="text-ink-700">{row.propertyTitle ?? '—'}</span>,
    },
    {
      key: 'basis',
      header: 'Basis',
      sortValue: (row) => row.basis,
      searchValue: (row) => row.basis,
      render: (row) => (
        <Badge variant="neutral" size="sm">
          {row.basis}
        </Badge>
      ),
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
      render: (row) => <StatusBadge status={row.status} />,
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
      exportName="my-commissions"
      searchPlaceholder="Search your commission record…"
      emptyTitle="No commission yet"
      emptyDescription="Commission you have earned will appear here."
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
          value: (row: AgentCommission) => row.status,
        },
        {
          key: 'basis',
          label: 'Basis',
          options: [
            { value: 'sale', label: 'Sale' },
            { value: 'rent', label: 'Rent' },
            { value: 'lease', label: 'Lease' },
            { value: 'service', label: 'Service' },
          ],
          value: (row: AgentCommission) => row.basis,
        },
      ]}
    />
  );
}
