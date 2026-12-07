'use client';

import { ArrowDown, ArrowUp, ArrowUpDown, Download, Inbox, Search, X } from 'lucide-react';
import * as React from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableCellNumber,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { exportFileName, exportRows, type CsvColumn } from '@/lib/export';
import { cn } from '@/lib/utils';

/**
 * The dashboard table.
 *
 * One table serves the inventory, the customers, the landlords, the leads, the
 * commissions and the payment report. They differ in their columns, not in
 * how they behave, so the behaviour lives here once:
 *
 *  - **Search** matches across the columns that opt in, so searching for a
 *    phone number finds a landlord and searching for a title finds a listing.
 *  - **Filters** narrow by one field each. A filter with a single option is
 *    left out, because a filter that cannot narrow anything is just noise.
 *  - **Sorting** is on the column heading, and the direction toggles.
 *  - **Export** writes out exactly the rows on screen.
 *
 * Everything runs in the browser over the rows the server already sent. The
 * rows an agency has are bounded by the agency, so sending the whole set once
 * and filtering it here is both simpler and faster than a round trip per
 * keystroke.
 */

/** One column of the table. */
export interface DataTableColumn<T> {
  /** A stable key for the column. */
  key: string;
  /** The heading shown in the table and in the CSV export. */
  header: string;
  /** The cell contents. */
  render: (row: T) => React.ReactNode;
  /**
   * The value the column sorts by.
   *
   * Leave this out for a column that cannot be sorted, such as one holding
   * buttons.
   */
  sortValue?: (row: T) => string | number;
  /**
   * The value the search looks in.
   *
   * Leave this out to keep the column out of the search.
   */
  searchValue?: (row: T) => string;
  /** The value written into the CSV export. Falls back to the search value. */
  exportValue?: (row: T) => string | number | null | undefined;
  /** Right-align the column and use tabular figures. */
  numeric?: boolean;
  /** Extra classes on the cell. */
  className?: string;
}

/** A filter above the table. */
export interface DataTableFilter<T> {
  /** A stable key for the filter. */
  key: string;
  /** The label shown on the control. */
  label: string;
  /** The choices. */
  options: readonly { value: string; label: string }[];
  /**
   * The value of a row for this filter.
   *
   * Return `undefined` for a row the filter does not apply to, so it is left
   * out of the "All" count rather than counted under a blank option.
   */
  value: (row: T) => string | undefined;
}

/** The table's own props. */
export interface DataTableProps<T> {
  /** The rows to show. */
  data: readonly T[];
  /** The columns to show. */
  columns: readonly DataTableColumn<T>[];
  /** A stable key for each row. */
  rowKey: (row: T) => string;
  /** What to say when there is nothing to show. */
  emptyTitle?: string;
  /** Why there is nothing to show. */
  emptyDescription?: string;
  /** The filters to offer. */
  filters?: readonly DataTableFilter<T>[];
  /**
   * The name of the export.
   *
   * Leave it out to hide the export button — which is what a table of records
   * a reader is not allowed to take away should do.
   */
  exportName?: string;
  /** The placeholder on the search box. */
  searchPlaceholder?: string;
  /** Extra controls shown on the right of the toolbar. */
  toolbar?: React.ReactNode;
  /** How many rows a page holds. */
  pageSize?: number;
  /** A caption printed under the table. */
  caption?: string;
  className?: string;
}

/** How the table is currently sorted. */
interface SortState {
  key: string | null;
  direction: 'asc' | 'desc';
}

/**
 * Compare two values for sorting.
 *
 * Numbers compare as numbers; everything else compares as text, with numbers
 * inside text compared numerically so that "Listing 9" sorts before "Listing
 * 10".
 */
function compareValues(a: string | number, b: string | number): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;

  const left = String(a);
  const right = String(b);

  const leftNumber = Number(left.replace(/[^0-9.-]/g, ''));
  const rightNumber = Number(right.replace(/[^0-9.-]/g, ''));

  if (!Number.isNaN(leftNumber) && !Number.isNaN(rightNumber) && leftNumber !== rightNumber) {
    return leftNumber - rightNumber;
  }

  return left.localeCompare(right, undefined, { numeric: true, sensitivity: 'base' });
}

/**
 * The rows the reader can see.
 *
 * The order matters: the search is the broadest filter, the narrow filters
 * come after it, and the sort is applied last.
 */
function selectVisibleRows<T>({
  data,
  columns,
  searchColumns,
  filters,
  filterValues,
  sort,
  search,
}: {
  data: readonly T[];
  columns: readonly DataTableColumn<T>[];
  searchColumns: readonly DataTableColumn<T>[];
  filters?: readonly DataTableFilter<T>[];
  filterValues: Record<string, string>;
  sort: SortState;
  search: string;
}): readonly T[] {
  const needle = search.trim().toLowerCase();

  let rows = data;

  if (needle) {
    rows = rows.filter((row) =>
      searchColumns.some((column) =>
        (column.searchValue?.(row) ?? '').toLowerCase().includes(needle),
      ),
    );
  }

  for (const filter of filters ?? []) {
    const chosen = filterValues[filter.key];
    if (!chosen) continue;

    rows = rows.filter((row) => filter.value(row) === chosen);
  }

  const sortColumn = sort.key ? columns.find((column) => column.key === sort.key) : undefined;

  if (sortColumn?.sortValue) {
    const direction = sort.direction === 'asc' ? 1 : -1;

    rows = [...rows].sort((a, b) => {
      const left = sortColumn.sortValue?.(a) ?? '';
      const right = sortColumn.sortValue?.(b) ?? '';

      return compareValues(left, right) * direction;
    });
  }

  return rows;
}

export function DataTable<T>({
  data,
  columns,
  rowKey,
  emptyTitle = 'Nothing to show yet',
  emptyDescription,
  filters,
  exportName,
  searchPlaceholder = 'Search…',
  toolbar,
  pageSize = 25,
  caption,
  className,
}: DataTableProps<T>) {
  const [search, setSearch] = React.useState('');
  const [sort, setSort] = React.useState<SortState>({ key: null, direction: 'asc' });
  const [filterValues, setFilterValues] = React.useState<Record<string, string>>({});
  const [page, setPage] = React.useState(1);

  /**
   * The columns that can be searched.
   *
   * Not memoised, and neither is the row selection below. Every caller
   * builds its column list inside the component, so `columns` is a new array
   * on every render — a memo keyed on it would compare, find a change, and
   * recompute, every single time. It cost a dependency comparison and saved
   * nothing. The work itself is a pass over the columns and a pass over the
   * rows, both bounded by the agency's own records.
   */
  const searchColumns = columns.filter((column) => column.searchValue);

  const visibleRows = selectVisibleRows({
    data,
    columns,
    searchColumns,
    filters,
    filterValues,
    sort,
    search,
  });

  const pageCount = Math.max(1, Math.ceil(visibleRows.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const pagedRows = visibleRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const hasFilters = Boolean(search.trim()) || Object.values(filterValues).some(Boolean);

  function resetFilters() {
    setSearch('');
    setFilterValues({});
    setPage(1);
  }

  function toggleSort(key: string) {
    setPage(1);
    setSort((current) => {
      if (current.key !== key) return { key, direction: 'asc' };
      if (current.direction === 'asc') return { key, direction: 'desc' };

      return { key: null, direction: 'asc' };
    });
  }

  function handleExport() {
    if (!exportName) return;

    const csvColumns: CsvColumn<T>[] = columns
      .filter((column) => column.exportValue || column.searchValue)
      .map((column) => ({
        header: column.header,
        value: (row) => column.exportValue?.(row) ?? column.searchValue?.(row) ?? '',
      }));

    exportRows(exportFileName(exportName), visibleRows, csvColumns);
  }

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      {/* The toolbar: search, filters and the export. */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:max-w-xs">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-400"
              aria-hidden
            />
            <Input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="h-10 pl-9"
            />
          </div>

          {(filters ?? []).map((filter) => (
            <select
              key={filter.key}
              value={filterValues[filter.key] ?? ''}
              onChange={(event) => {
                setFilterValues((current) => ({
                  ...current,
                  [filter.key]: event.target.value,
                }));
                setPage(1);
              }}
              aria-label={filter.label}
              className="h-10 rounded-lg border border-ink-200 bg-white px-3 text-[13px] text-ink-900 focus:outline-none focus:ring-[3px] focus:border-emerald-600 focus:ring-emerald-600/25"
            >
              <option value="">{filter.label}: all</option>
              {filter.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          ))}

          {hasFilters ? (
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              <X aria-hidden />
              Clear
            </Button>
          ) : null}
        </div>

        <div className="flex items-center gap-3">
          {toolbar}

          {exportName ? (
            <Button variant="outline" size="sm" onClick={handleExport}>
              <Download aria-hidden />
              Export CSV
            </Button>
          ) : null}
        </div>
      </div>

      {/* The table itself. */}
      <div className="overflow-hidden rounded-xl border border-ink-200 bg-white shadow-xs">
        {visibleRows.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
            <span className="flex size-11 items-center justify-center rounded-2xl bg-ink-50 text-ink-400">
              <Inbox className="size-5" aria-hidden />
            </span>
            <div className="flex flex-col gap-1">
              <h3 className="font-display text-h5 font-bold tracking-[-0.014em] text-ink-900">
                {hasFilters ? 'No rows match' : emptyTitle}
              </h3>
              <p className="max-w-md text-body-sm text-ink-500">
                {hasFilters
                  ? 'Try a different search, or clear the filters to see everything.'
                  : emptyDescription}
              </p>
            </div>
            {hasFilters ? (
              <Button variant="outline" size="sm" onClick={resetFilters}>
                Clear filters
              </Button>
            ) : null}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                {columns.map((column) => {
                  const sortable = Boolean(column.sortValue);
                  const active = sort.key === column.key;

                  return (
                    <TableHead
                      key={column.key}
                      className={column.numeric ? 'text-right' : undefined}
                    >
                      {sortable ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(column.key)}
                          className={cn(
                            'inline-flex items-center gap-1.5 uppercase tracking-[0.1em] transition-colors',
                            active ? 'text-ink-900' : 'hover:text-ink-700',
                            column.numeric && 'flex-row-reverse',
                          )}
                          aria-label={`Sort by ${column.header}`}
                        >
                          {column.header}
                          {active ? (
                            sort.direction === 'asc' ? (
                              <ArrowUp className="size-3.5" aria-hidden />
                            ) : (
                              <ArrowDown className="size-3.5" aria-hidden />
                            )
                          ) : (
                            <ArrowUpDown className="size-3.5 opacity-40" aria-hidden />
                          )}
                        </button>
                      ) : (
                        column.header
                      )}
                    </TableHead>
                  );
                })}
              </TableRow>
            </TableHeader>

            <TableBody>
              {pagedRows.map((row) => (
                <TableRow key={rowKey(row)}>
                  {columns.map((column) => {
                    const Cell = column.numeric ? TableCellNumber : TableCell;

                    return (
                      <Cell key={column.key} className={column.className}>
                        {column.render(row)}
                      </Cell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      {/* The footer: how much is on screen, and the pages. */}
      {visibleRows.length > 0 ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[13px] text-ink-500">
            Showing{' '}
            <span className="font-semibold tabular-nums text-ink-700">
              {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, visibleRows.length)}
            </span>{' '}
            of <span className="font-semibold tabular-nums text-ink-700">{visibleRows.length}</span>{' '}
            {visibleRows.length === 1 ? 'row' : 'rows'}
            {hasFilters ? ' matching your filters' : ''}
          </p>

          {pageCount > 1 ? (
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={safePage === 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                Previous
              </Button>
              <Badge variant="neutral" size="sm">
                Page {safePage} of {pageCount}
              </Badge>
              <Button
                variant="outline"
                size="sm"
                disabled={safePage === pageCount}
                onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
              >
                Next
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      {caption ? <p className="text-[12px] text-ink-400">{caption}</p> : null}
    </div>
  );
}
