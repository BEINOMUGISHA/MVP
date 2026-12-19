import { printAsync } from 'expo-print';

import type { MobilePaymentReceipt } from './payments';

/** Open the platform print sheet with the same branded receipt as the website. */
export async function printPaymentReceipt(
  receipt: MobilePaymentReceipt,
  itemLabel?: string,
  sandbox = false,
): Promise<void> {
  const rows: Array<{ label: string; value: string }> = [
    {
      label: 'Amount paid',
      value: `${receipt.currency} ${receipt.amount.toLocaleString('en-UG')}`,
    },
    { label: 'Payment purpose', value: itemLabel || receipt.purpose },
    { label: 'Paid by', value: receipt.payerName || 'Customer' },
    { label: 'Payment method', value: receipt.provider },
    { label: 'Payment reference', value: receipt.reference },
    { label: 'Date paid', value: new Date(receipt.paidAt).toLocaleString('en-UG') },
    {
      label: 'Issued on',
      value: new Date(receipt.issuedAt ?? receipt.paidAt).toLocaleString('en-UG'),
    },
  ];
  if (receipt.payerPhone)
    rows.splice(3, 0, { label: 'Mobile money number', value: receipt.payerPhone });

  const appUrl = (process.env.EXPO_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  const verifyUrl = `${appUrl}/api/admin/payments/verify-receipt?receiptNumber=${encodeURIComponent(receipt.receiptNumber)}`;
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=176x176&margin=4&data=${encodeURIComponent(verifyUrl)}`;
  const html = `<!doctype html>
    <html><head><meta name="viewport" content="width=device-width,initial-scale=1" />
    <style>
      @page { margin: 16mm; }
      * { box-sizing: border-box; }
      body { color: #15253a; font-family: Arial, sans-serif; margin: 0; }
      .receipt { border: 1px solid #d6e4f2; border-radius: 18px; overflow: hidden; position: relative; }
      header { background: linear-gradient(130deg,#073b78,#0755a4,#1686d9); color: white; padding: 26px 28px; }
      .eyebrow { color: #d7efff; font-size: 10px; font-weight: 700; letter-spacing: .18em; text-transform: uppercase; }
      h1 { font-size: 25px; letter-spacing: -.03em; margin: 9px 0 3px; }
      .subtitle { color: #d7efff; font-size: 12px; margin: 0; }
      main { padding: 24px 28px; position: relative; }
      .watermark { color: rgba(7,85,164,.045); font-size: 54px; font-weight: 900; left: 20%; letter-spacing: .12em; position: absolute; top: 42%; transform: rotate(-23deg); white-space: nowrap; }
      .content { position: relative; }
      .label { color: #607087; font-size: 10px; font-weight: 700; letter-spacing: .13em; text-transform: uppercase; }
      .number { color: #073b78; font-family: monospace; font-size: 19px; font-weight: 800; margin: 5px 0 18px; overflow-wrap: anywhere; }
      .amount { background: #eff7ff; border: 1px solid #d8ebfb; border-radius: 12px; margin: 0 0 16px; padding: 15px 17px; }
      .amount strong { color: #15253a; display: block; font-size: 29px; margin-top: 5px; }
      table { border-collapse: collapse; width: 100%; }
      th, td { border-bottom: 1px solid #e7edf4; padding: 10px 3px; text-align: left; vertical-align: top; }
      th { color: #607087; font-size: 11px; font-weight: 500; width: 36%; }
      td { font-size: 12px; font-weight: 600; overflow-wrap: anywhere; }
      .verify { align-items: center; border: 1px solid #dce6ef; border-radius: 12px; display: flex; gap: 14px; margin-top: 20px; padding: 12px; }
      .verify img { height: 112px; width: 112px; }
      .verify strong { color: #0755a4; display: block; font-size: 11px; letter-spacing: .08em; text-transform: uppercase; }
      .verify p { color: #607087; font-size: 10px; line-height: 1.5; margin: 5px 0 0; }
      footer { background: #f7f9fc; border-top: 1px solid #e7edf4; color: #607087; font-size: 10px; padding: 14px 28px; }
    </style></head><body>
    <article class="receipt">
      <header><div class="eyebrow">${sandbox ? 'Sandbox test receipt' : 'Payment confirmed'}</div><h1>WEB INFO-NET</h1><p class="subtitle">Official payment receipt</p></header>
      <main><div aria-hidden="true" class="watermark">WEB INFO-NET</div><div class="content">
        <div class="label">Receipt number</div><div class="number">${escapeHtml(receipt.receiptNumber)}</div>
        <div class="amount"><div class="label">${sandbox ? 'Test amount' : 'Total paid'}</div><strong>${escapeHtml(receipt.currency)} ${receipt.amount.toLocaleString('en-UG')}</strong></div>
        <table><tbody>${rows.map(({ label, value }) => `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`).join('')}</tbody></table>
        <div class="verify"><img src="${escapeHtml(qrUrl)}" alt="Admin receipt verification QR code"/><div><strong>Admin verification</strong><p>Scan while signed in with payment audit access.</p></div></div>
      </div></main>
      <footer>${sandbox ? 'Sandbox transaction. No real money was charged.' : 'Issued after confirmation from the payment provider.'} Keep this receipt for your records.</footer>
    </article></body></html>`;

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
