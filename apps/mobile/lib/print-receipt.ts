import { printAsync } from 'expo-print';

import type { MobilePaymentReceipt } from './payments';

/** Open the platform print sheet for a provider-confirmed system receipt. */
export async function printPaymentReceipt(
  receipt: MobilePaymentReceipt,
  itemLabel?: string,
): Promise<void> {
  const rows: Array<{ label: string; value: string }> = [
    { label: 'Receipt number', value: receipt.receiptNumber },
    {
      label: 'Amount paid',
      value: `${receipt.currency} ${receipt.amount.toLocaleString('en-UG')}`,
    },
    { label: 'Payment method', value: receipt.provider },
    { label: 'Payment reference', value: receipt.reference },
    { label: 'Date paid', value: new Date(receipt.paidAt).toLocaleString('en-UG') },
  ];

  if (itemLabel) rows.splice(1, 0, { label: 'For', value: itemLabel });
  if (receipt.payerName) rows.push({ label: 'Paid by', value: receipt.payerName });
  if (receipt.payerPhone) rows.push({ label: 'Mobile money number', value: receipt.payerPhone });

  const html = `<!doctype html>
    <html><head><meta name="viewport" content="width=device-width,initial-scale=1" />
    <style>
      @page { margin: 18mm; }
      body { color: #17241e; font-family: Arial, sans-serif; margin: 0; }
      h1 { font-size: 22px; margin: 6px 0 4px; }
      .eyebrow { color: #176b4b; font-size: 11px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; }
      .number { border-bottom: 1px solid #d9e4dd; font-family: monospace; font-size: 18px; font-weight: 700; padding: 14px 0; }
      table { border-collapse: collapse; margin-top: 16px; width: 100%; }
      th, td { border-bottom: 1px solid #e5ebe7; padding: 10px 4px; text-align: left; vertical-align: top; }
      th { color: #68756e; font-size: 12px; font-weight: 400; width: 38%; }
      td { font-size: 13px; font-weight: 600; overflow-wrap: anywhere; }
      footer { border-top: 1px solid #d9e4dd; color: #68756e; font-size: 11px; margin-top: 20px; padding-top: 12px; }
    </style></head><body>
    <p class="eyebrow">Official payment receipt</p><h1>WEB INFO-NET</h1>
    <p class="number">${escapeHtml(receipt.receiptNumber)}</p>
    <table><tbody>${rows
      .map(
        ({ label, value }) => `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`,
      )
      .join('')}</tbody></table>
    <footer>Issued by WEB INFO-NET after payment confirmation from the provider.</footer>
    </body></html>`;

  await printAsync({ html });
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character] ?? character;
  });
}
