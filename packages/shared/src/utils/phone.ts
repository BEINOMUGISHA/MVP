/**
 * Ugandan phone number helpers.
 *
 * Uganda uses a 9-digit national subscriber number, normally dialled with a
 * leading 0 locally and +256 internationally.
 */
import { PHONE } from '../constants/uganda.js';

/**
 * Normalise a Ugandan phone number to the international form `+256XXXXXXXXX`.
 *
 * Accepts the shapes people actually type:
 *   `0772 123 456`, `+256772123456`, `256772123456`, `772123456`.
 */
export function normalizeUgandanPhone(input: string): string | null {
  const trimmed = input.trim();
  if (trimmed.length === 0) return null;

  const digits = trimmed.replace(/[^\d]/g, '');
  if (digits.length === 0) return null;

  let national = digits;

  if (national.startsWith('256')) {
    national = national.slice(3);
  } else if (national.startsWith('0')) {
    national = national.slice(1);
  }

  if (national.length !== PHONE.nationalNumberLength) {
    return null;
  }

  return `${PHONE.countryCode}${national}`;
}

/** Format a normalised number for display, e.g. "+256 772 123 456". */
export function formatUgandanPhone(normalized: string): string {
  const national = normalized.startsWith(PHONE.countryCode)
    ? normalized.slice(PHONE.countryCode.length)
    : normalized;
  if (national.length !== PHONE.nationalNumberLength) return normalized;
  return `${PHONE.countryCode} ${national.slice(0, 3)} ${national.slice(3, 6)} ${national.slice(6)}`;
}

/** True when the number looks like a Ugandan mobile number. */
export function isUgandanMobile(normalized: string): boolean {
  const national = normalized.startsWith(PHONE.countryCode)
    ? normalized.slice(PHONE.countryCode.length)
    : normalized;
  return (PHONE.mobilePrefixes as readonly string[]).includes(national.slice(0, 2));
}
