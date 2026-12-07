import { formatDate } from '@webinfo-net/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';

import { Badge } from '@/components/ui/badge';
import { SectionHeading as SectionHeadingBase } from '@/components/ui/section-heading';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

import { cn } from '@/lib/utils';

/**
 * The building blocks every platform administration screen is built from.
 *
 * They live together because the screens have to look and behave the same
 * way: a table that paginates on one page and not on the next is a table
 * nobody trusts, and a status colour that means "approved" on one screen and
 * "pending" on another is worse than no colour at all.
 */

/* -------------------------------------------------------------------------- */
/* Figures                                                                     */
/* -------------------------------------------------------------------------- */

/** One number, with the label that says what it is. */
export function MetricTile({
  label,
  value,
  hint,
  tone = 'neutral',
}: {
  label: string;
  value: React.ReactNode;
  /** A second line, under the number. */
  hint?: React.ReactNode;
  /** How urgent the figure is. */
  tone?: 'neutral' | 'positive' | 'warning' | 'danger';
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border bg-white px-4 py-4',
        tone === 'neutral' && 'border-ink-200/80',
        tone === 'positive' && 'border-emerald-200',
        tone === 'warning' && 'border-warning/40',
        tone === 'danger' && 'border-danger/40',
      )}
    >
      <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">{label}</p>
      <p
        className={cn(
          'mt-1.5 font-display text-h3 font-bold tabular-nums text-ink-900',
          tone === 'danger' && 'text-danger',
        )}
      >
        {value}
      </p>
      {hint ? <p className="mt-1 text-[12px] text-ink-500">{hint}</p> : null}
    </div>
  );
}

/** A row of figures. */
export function MetricGrid({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Status                                                                      */
/* -------------------------------------------------------------------------- */

/** The tone a status is shown in. */
export type StatusTone = 'neutral' | 'positive' | 'warning' | 'danger' | 'info';

/** A status, shown as a badge. */
export function StatusPill({
  label,
  tone = 'neutral',
  className,
}: {
  label: string;
  tone?: StatusTone;
  className?: string;
}) {
  const variant =
    tone === 'positive'
      ? 'action'
      : tone === 'warning'
        ? 'warning'
        : tone === 'danger'
          ? 'danger'
          : tone === 'info'
            ? 'info'
            : 'neutral';

  return (
    <Badge variant={variant} className={className}>
      {label}
    </Badge>
  );
}

/**
 * The tone for a status word.
 *
 * The mapping is written once here so that "pending" is the same colour
 * wherever it appears.
 */
export function toneForStatus(status: string): StatusTone {
  const normalised = status.toLowerCase();

  if (
    [
      'approved',
      'verified',
      'published',
      'active',
      'succeeded',
      'paid',
      'resolved',
      'confirmed',
      'good',
      'pass',
    ].includes(normalised)
  ) {
    return 'positive';
  }

  if (
    [
      'rejected',
      'failed',
      'suspended',
      'void',
      'cancelled',
      'critical',
      'overdue',
      'expired',
      'cancelled',
    ].includes(normalised)
  ) {
    return 'danger';
  }

  if (
    [
      'pending',
      'pending-review',
      'under-review',
      'awaiting-respondent',
      'open',
      'investigating',
      'warn',
      'trial',
      'trialing',
    ].includes(normalised)
  ) {
    return 'warning';
  }

  if (['info', 'processing', 'requested', 'draft', 'scheduled'].includes(normalised)) {
    return 'info';
  }

  return 'neutral';
}

/* -------------------------------------------------------------------------- */
/* Tables                                                                      */
/* -------------------------------------------------------------------------- */

/** A column of the admin table. */
export interface AdminColumn<T> {
  key: string;
  header: string;
  /** Whether the column holds a number, and should be right-aligned. */
  numeric?: boolean;
  render: (row: T) => React.ReactNode;
}

/**
 * The platform's table.
 *
 * It handles the two things every one of these tables needs: the empty
 * state, which says what is missing rather than showing an empty grid, and
 * the pager, which says how much there is in total.
 */
export function AdminTable<T>({
  columns,
  rows,
  rowKey,
  emptyMessage = 'Nothing here yet.',
  emptyHint,
}: {
  columns: AdminColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  emptyMessage?: string;
  emptyHint?: string;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-ink-200/80 bg-white">
      <Table>
        <TableHeader>
          <TableRow>
            {columns.map((column) => (
              <TableHead key={column.key} className={cn(column.numeric && 'text-right')}>
                {column.header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>

        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="py-12 text-center">
                <p className="font-semibold text-ink-700">{emptyMessage}</p>
                {emptyHint ? <p className="mt-1 text-[13px] text-ink-500">{emptyHint}</p> : null}
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row) => (
              <TableRow key={rowKey(row)}>
                {columns.map((column) => (
                  <TableCell
                    key={column.key}
                    className={cn(column.numeric && 'text-right tabular-nums')}
                  >
                    {column.render(row)}
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Filters                                                                     */
/* -------------------------------------------------------------------------- */

/** One filter the toolbar offers. */
export interface AdminFilterOption {
  value: string;
  label: string;
}

/**
 * The filter bar.
 *
 * It is a plain form that submits to the same page, so a filtered view can
 * be linked to, bookmarked and shared. The filters that are not in use are
 * left out of the query string, which keeps the links readable.
 */
export function AdminFilterBar({
  filters,
  search,
  searchPlaceholder = 'Search…',
  children,
}: {
  filters?: { name: string; label: string; options: AdminFilterOption[] }[];
  /** The current search term, so that the box shows what is applied. */
  search?: string;
  searchPlaceholder?: string;
  children?: React.ReactNode;
}) {
  return (
    <form method="GET" className="flex flex-wrap items-end gap-3">
      <label className="flex min-w-[200px] flex-1 flex-col gap-1">
        <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
          Search
        </span>
        <input
          type="search"
          name="search"
          defaultValue={search ?? ''}
          placeholder={searchPlaceholder}
          className="h-9 rounded-lg border border-ink-200 bg-white px-3 text-[13px] text-ink-800 outline-none focus:border-emerald-600"
        />
      </label>

      {filters?.map((filter) => (
        <label key={filter.name} className="flex flex-col gap-1">
          <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
            {filter.label}
          </span>
          <select
            name={filter.name}
            defaultValue="all"
            className="h-9 rounded-lg border border-ink-200 bg-white px-3 text-[13px] text-ink-800 outline-none focus:border-emerald-600"
          >
            {filter.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      ))}

      <button
        type="submit"
        className="h-9 rounded-lg bg-emerald-900 px-4 text-[13px] font-semibold text-white transition-colors hover:bg-emerald-800"
      >
        Apply
      </button>

      {children}
    </form>
  );
}

/* -------------------------------------------------------------------------- */
/* Paging                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * The pager.
 *
 * It states the total before the links, because "showing 1–25" without the
 * total tells the reader nothing about how much they are not looking at.
 */
export function AdminPager({
  page,
  pageCount,
  total,
  pageSize,
  basePath,
  query = {},
}: {
  page: number;
  pageCount: number;
  total: number;
  pageSize: number;
  basePath: string;
  query?: Record<string, string | undefined>;
}) {
  if (total === 0) return null;

  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);

  const linkTo = (target: number) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value && value !== 'all') params.set(key, value);
    }
    if (target > 1) params.set('page', String(target));
    const search = params.toString();
    return search ? `${basePath}?${search}` : basePath;
  };

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-[12px] text-ink-500">
        Showing {first.toLocaleString('en-UG')}–{last.toLocaleString('en-UG')} of{' '}
        {total.toLocaleString('en-UG')}
      </p>

      <div className="flex items-center gap-2">
        <PageLink href={linkTo(page - 1)} disabled={page <= 1}>
          <ChevronLeft className="size-4" aria-hidden />
          Previous
        </PageLink>
        <span className="text-[12px] font-semibold text-ink-600">
          Page {page} of {pageCount}
        </span>
        <PageLink href={linkTo(page + 1)} disabled={page >= pageCount}>
          Next
          <ChevronRight className="size-4" aria-hidden />
        </PageLink>
      </div>
    </div>
  );
}

/** One page link. */
function PageLink({
  href,
  disabled,
  children,
}: {
  href: string;
  disabled: boolean;
  children: React.ReactNode;
}) {
  if (disabled) {
    return (
      <span className="inline-flex items-center gap-1 rounded-lg border border-ink-200 px-3 py-1.5 text-[12px] font-semibold text-ink-300">
        {children}
      </span>
    );
  }

  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1 rounded-lg border border-ink-200 bg-white px-3 py-1.5 text-[12px] font-semibold text-ink-700 transition-colors hover:border-emerald-600 hover:text-emerald-900"
    >
      {children}
    </Link>
  );
}

/* -------------------------------------------------------------------------- */
/* Small parts                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * The notice a server action leaves behind.
 *
 * A decision that the platform refuses has to say so, or the administrator
 * will press the button again and think the platform is broken.
 */
export function AdminNotice({ notice, message }: { notice?: string; message?: string }) {
  if (!notice || !message) return null;

  const ok = notice === 'ok';

  return (
    <div
      role="status"
      className={cn(
        'rounded-2xl border px-4 py-3',
        ok ? 'border-emerald-200 bg-emerald-50/60' : 'border-danger/40 bg-danger/5',
      )}
    >
      <p className={cn('text-[13px] font-semibold', ok ? 'text-emerald-900' : 'text-danger')}>
        {message}
      </p>
    </div>
  );
}

/**
 * The message shown when the platform backend cannot be reached, or the
 * viewer is not allowed to read the screen.
 */
export function AdminUnreachable({ what }: { what: string }) {
  return (
    <div className="rounded-2xl border border-ink-200/80 bg-white px-5 py-6">
      <p className="text-[13px] text-ink-600">
        {what} is not available right now. Either the platform backend is not reachable, or this
        account does not hold the authority to read it.
      </p>
    </div>
  );
}

/**
 * A simple bar chart of a daily series.
 *
 * It is drawn with plain elements rather than a chart library: the platform
 * does not need a charting dependency to show somebody that revenue went up
 * in March, and a dependency in the bundle is a dependency to keep patched.
 */
export function SeriesChart({
  points,
  label,
  format = (value: number) => value.toLocaleString('en-UG'),
}: {
  points: { period: number; value: number }[];
  label: string;
  format?: (value: number) => string;
}) {
  if (points.length === 0) {
    return (
      <p className="text-[13px] text-ink-500">
        Nothing to draw yet — there has been no activity in this window.
      </p>
    );
  }

  const max = Math.max(...points.map((point) => point.value), 1);
  const total = points.reduce((sum, point) => sum + point.value, 0);
  const first = points[0];
  const last = points[points.length - 1];

  return (
    <figure>
      <div className="flex h-40 items-end gap-[2px]" role="img" aria-label={label}>
        {points.map((point) => (
          <div
            key={point.period}
            className="flex-1 rounded-t bg-emerald-600/70"
            style={{ height: `${Math.max((point.value / max) * 100, point.value > 0 ? 2 : 0)}%` }}
            title={`${format(point.value)}`}
          />
        ))}
      </div>
      <figcaption className="mt-2 flex justify-between text-[11px] text-ink-500">
        <span>{first ? new Date(first.period * 86_400_000).toLocaleDateString('en-UG') : ''}</span>
        <span>{format(total)} in total</span>
        <span>{last ? new Date(last.period * 86_400_000).toLocaleDateString('en-UG') : ''}</span>
      </figcaption>
    </figure>
  );
}

/** A labelled pair of facts, one under the other. */
export function DetailList({ items }: { items: { label: string; value: React.ReactNode }[] }) {
  return (
    <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((item) => (
        <div key={item.label}>
          <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
            {item.label}
          </dt>
          <dd className="mt-1 text-[13px] text-ink-800">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A date, or a dash when there is none. */
export function DateCell({ value }: { value?: number }) {
  if (!value) return <span className="text-ink-400">—</span>;
  return <span className="whitespace-nowrap">{formatDate(value)}</span>;
}

/**
 * A heading inside an administrator's screen.
 *
 * The heading itself is defined once, in `@/components/ui/section-heading`.
 * This is the smaller of its two scales — the one that sits above a table
 * rather than above a page of copy — and it keeps the `actions` prop the
 * administrator's screens have always used.
 */
export function SectionHeading({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <SectionHeadingBase title={title} description={description} action={actions} size="panel" />
  );
}
