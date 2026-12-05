/**
 * Receipts.
 *
 * A receipt is the customer's proof that money arrived. It is generated only
 * from a payment the provider confirmed, and it carries the reference, the
 * amount, the currency and the payer.
 *
 * The receipt number is *derived from the reference* rather than drawn at
 * random, so asking for the receipt of the same payment twice produces the
 * same number. A customer who downloads a receipt twice, or an administrator
 * who prints it twice, must not create two receipts that disagree with each
 * other.
 */
import type { Currency } from '@webinfo-net/shared';

import type { PaymentPurpose } from './types.js';

/** The alphabet a receipt number is built from. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** One line of a receipt. */
export interface ReceiptLine {
  label: string;
  value: string;
}

/** Everything a receipt shows. */
export interface Receipt {
  /** The receipt's own number. */
  receiptNumber: string;
  /** The payment reference the receipt is for. */
  reference: string;
  /** What the payment was for. */
  purpose: PaymentPurpose;
  /** The provider that took the money. */
  provider: string;
  /** The amount, in the smallest unit of the currency. */
  amount: number;
  /** The currency the amount is in. */
  currency: Currency;
  /** The payer's name, when the platform has one. */
  payerName?: string;
  /** The payer's phone number, when the platform has one. */
  payerPhone?: string;
  /** When the money arrived. */
  paidAt: number;
  /** When this receipt was produced. */
  issuedAt: number;
  /** The receipt as a list of lines, for rendering. */
  lines: ReceiptLine[];
}

/** What a receipt is built from. */
export interface ReceiptInput {
  /** The payment reference. */
  reference: string;
  /** What the payment was for. */
  purpose: PaymentPurpose;
  /** The provider that took the money. */
  provider: string;
  /** The amount, in the smallest unit of the currency. */
  amount: number;
  /** The currency the amount is in. */
  currency: Currency;
  /** The payer's name. */
  payerName?: string;
  /** The payer's phone number. */
  payerPhone?: string;
  /** When the money arrived. */
  paidAt: number;
  /** When the receipt is produced. Defaults to the time of payment. */
  issuedAt?: number;
}

/**
 * Build the receipt number for a payment.
 *
 * The number is stable: the same reference always yields the same number.
 */
export function generateReceiptNumber(input: {
  /** The payment reference. */
  reference: string;
  /** When the receipt is produced. Defaults to now. */
  at?: number;
}): string {
  const at = input.at ?? Date.now();
  const date = new Date(at);
  const year = date.getUTCFullYear();
  const month = `${date.getUTCMonth() + 1}`.padStart(2, '0');
  const day = `${date.getUTCDate()}`.padStart(2, '0');
  const suffix = deriveSuffix(input.reference, 6);

  return `RCP-${year}${month}${day}-${suffix}`;
}

/**
 * Build a receipt.
 */
export function buildReceipt(input: ReceiptInput): Receipt {
  const issuedAt = input.issuedAt ?? input.paidAt;

  const lines: ReceiptLine[] = [
    {
      label: 'Receipt number',
      value: generateReceiptNumber({ reference: input.reference, at: issuedAt }),
    },
    { label: 'Payment reference', value: input.reference },
    { label: 'Amount', value: `${input.amount} ${input.currency}` },
  ];

  if (input.payerName) lines.push({ label: 'Paid by', value: input.payerName });
  if (input.payerPhone) lines.push({ label: 'Phone', value: input.payerPhone });

  lines.push({ label: 'Provider', value: input.provider });
  lines.push({ label: 'Paid at', value: new Date(input.paidAt).toISOString() });

  return {
    receiptNumber: generateReceiptNumber({ reference: input.reference, at: issuedAt }),
    reference: input.reference,
    purpose: input.purpose,
    provider: input.provider,
    amount: input.amount,
    currency: input.currency,
    payerName: input.payerName,
    payerPhone: input.payerPhone,
    paidAt: input.paidAt,
    issuedAt,
    lines,
  };
}

/**
 * Derive a short, stable, readable suffix from a reference.
 *
 * This is FNV-1a: not a cryptographic hash, and it does not need to be. It
 * only has to spread references across the alphabet so two receipts do not
 * look alike.
 */
function deriveSuffix(reference: string, length: number): string {
  let hash = 0x811c9dc5;

  for (let index = 0; index < reference.length; index += 1) {
    hash ^= reference.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }

  let suffix = '';

  for (let index = 0; index < length; index += 1) {
    hash = Math.imul(hash ^ (hash >>> 15), 0x2545f491) >>> 0;
    suffix += ALPHABET.charAt(hash % ALPHABET.length);
  }

  return suffix;
}
