/**
 * Currency helpers for the Ugandan shilling (UGX).
 */
import { CURRENCY } from '../constants/uganda.js';

/**
 * Format a shilling amount, e.g. `formatCurrency(1_500_000)` → "UGX 1,500,000".
 *
 * UGX has no minor unit, so amounts are never shown with decimals.
 */
export function formatCurrency(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return `${CURRENCY.symbol} —`;
  }
  const rounded = Math.round(amount);
  return `${CURRENCY.symbol} ${rounded.toLocaleString(CURRENCY.locale)}`;
}

/**
 * Format a compact amount for dense cards, e.g. "UGX 1.5M".
 */
export function formatCompactCurrency(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return `${CURRENCY.symbol} —`;
  }
  const rounded = Math.round(amount);
  const absolute = Math.abs(rounded);

  if (absolute >= 1_000_000_000) {
    return `${CURRENCY.symbol} ${trimZero(rounded / 1_000_000_000)}B`;
  }
  if (absolute >= 1_000_000) {
    return `${CURRENCY.symbol} ${trimZero(rounded / 1_000_000)}M`;
  }
  if (absolute >= 1_000) {
    return `${CURRENCY.symbol} ${trimZero(rounded / 1_000)}K`;
  }
  return formatCurrency(rounded);
}

/** Remove a trailing `.0` so "1.0M" renders as "1M". */
function trimZero(value: number): string {
  const fixed = value.toFixed(1);
  return fixed.endsWith('.0') ? fixed.slice(0, -2) : fixed;
}

/**
 * Format a price with its transaction type, e.g. "UGX 1.5M/month".
 */
export function formatPrice(
  amount: number | null | undefined,
  options: { period?: string; compact?: boolean } = {},
): string {
  const formatted = options.compact ? formatCompactCurrency(amount) : formatCurrency(amount);
  return options.period ? `${formatted}/${options.period}` : formatted;
}
