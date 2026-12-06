/**
 * Exporting a table to CSV.
 *
 * A dashboard table that can be read is also a table somebody has to reconcile
 * against a spreadsheet, so every table can export what it is showing.
 *
 * Two details matter for the export to be worth having:
 *
 *  - The export is of what the reader can *see* — the rows that survived the
 *    search and the filters — not of the whole table behind them. Exporting
 *    rows somebody cannot see would make the export and the screen disagree.
 *  - A cell that begins with `=`, `+`, `-` or `@` is escaped, because a
 *    spreadsheet reads those as the start of a formula. Without the escape, a
 *    customer's name can execute in whoever opens the file.
 */

/** One column of a CSV export. */
export interface CsvColumn<T> {
  /** The heading written into the first row. */
  header: string;
  /**
   * The value for a row.
   *
   * Return `null` or `undefined` for an empty cell rather than an empty
   * string, so the two are told apart.
   */
  value: (row: T) => string | number | null | undefined;
}

/**
 * Quote a cell for CSV.
 *
 * Quotes are doubled and the whole cell is wrapped, which is what every
 * spreadsheet expects.
 */
function quoteCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

/**
 * Make a cell safe to open in a spreadsheet.
 *
 * A leading `=`, `+`, `-` or `@` is turned into a formula by Excel and
 * Sheets, so it is prefixed with a tab, which those applications read as
 * "this is text".
 */
function neutraliseFormula(value: string): string {
  if (/^[=+\-@\t\r]/.test(value)) return `\t${value}`;

  return value;
}

/**
 * Render rows as CSV.
 *
 * The result uses `\r\n` line endings, which is what both Excel and LibreOffice
 * expect, and quotes every cell so that a comma inside a name cannot move a
 * value into the wrong column.
 */
export function toCsv<T>(rows: readonly T[], columns: readonly CsvColumn<T>[]): string {
  const header = columns.map((column) => quoteCell(column.header)).join(',');

  const body = rows.map((row) =>
    columns
      .map((column) => {
        const raw = column.value(row);

        if (raw === null || raw === undefined) return '""';

        return quoteCell(neutraliseFormula(String(raw)));
      })
      .join(','),
  );

  return [header, ...body].join('\r\n');
}

/**
 * Turn a table name into a file name.
 *
 * The date is appended so that a reader who downloads the same report twice
 * keeps both copies.
 */
export function exportFileName(name: string, timestamp: number = Date.now()): string {
  const date = new Date(timestamp).toISOString().slice(0, 10);
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return `${slug || 'export'}-${date}.csv`;
}

/**
 * Hand a CSV to the browser as a download.
 *
 * The file starts with a byte order mark, so that Excel opens it as UTF-8
 * rather than guessing at the encoding and mangling the names of Ugandan
 * properties. The mark is written as an escape rather than as a literal
 * character, because an invisible character in source is impossible to spot.
 *
 * The object URL is revoked straight afterwards, because a leaked URL keeps
 * the whole file alive in memory for as long as the tab is open.
 */
export function downloadCsv(fileName: string, csv: string): void {
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';

  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  URL.revokeObjectURL(url);
}

/**
 * Export rows to a CSV file in one call.
 */
export function exportRows<T>(
  fileName: string,
  rows: readonly T[],
  columns: readonly CsvColumn<T>[],
): void {
  downloadCsv(fileName, toCsv(rows, columns));
}
