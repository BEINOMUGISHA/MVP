import { localeTag, localeTranslationStatus } from '../i18n.js';
import type { AppLocale } from '../i18n.js';

function formattingTag(locale: AppLocale): string {
  return localeTranslationStatus(locale) === 'fallback-pending' ? 'en-UG' : localeTag(locale);
}

/** Format a number with the selected locale's separators. */
export function formatLocaleNumber(
  value: number,
  locale: AppLocale,
  options?: Intl.NumberFormatOptions,
): string {
  return new Intl.NumberFormat(formattingTag(locale), options).format(value);
}

/** Format a date without changing the underlying timestamp. */
export function formatLocaleDate(
  value: Date | number,
  locale: AppLocale,
  options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' },
): string {
  return new Intl.DateTimeFormat(formattingTag(locale), options).format(value);
}

/** Format a time without changing the underlying timestamp. */
export function formatLocaleTime(
  value: Date | number,
  locale: AppLocale,
  options: Intl.DateTimeFormatOptions = { timeStyle: 'short' },
): string {
  return new Intl.DateTimeFormat(formattingTag(locale), options).format(value);
}

/** Format the given currency and amount; this never performs currency conversion. */
export function formatLocaleCurrency(
  amount: number,
  currency: string,
  locale: AppLocale,
  options: Omit<Intl.NumberFormatOptions, 'style' | 'currency'> = {},
): string {
  return new Intl.NumberFormat(formattingTag(locale), {
    ...options,
    style: 'currency',
    currency,
    currencyDisplay: 'code',
  }).format(amount);
}

/** Localize a relative amount of time. */
export function formatLocaleRelativeTime(
  amount: number,
  unit: Intl.RelativeTimeFormatUnit,
  locale: AppLocale,
  options?: Intl.RelativeTimeFormatOptions,
): string {
  return new Intl.RelativeTimeFormat(formattingTag(locale), options).format(amount, unit);
}
