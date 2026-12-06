import { NextResponse } from 'next/server';

import { DealWriteError, mutateDeal } from '@/lib/server/deal-mutations';

/**
 * The actions on one deal.
 *
 * Everything that happens once a deal exists comes through here: completing
 * it, cancelling it, taking a payment, and the paperwork that goes with it.
 * The id in the URL is the deal, so the caller never has to name the deal in
 * the body as well — it cannot, by accident, name a different one.
 *
 * The backend decides which moves are allowed. This route only decides which
 * function to call — the rules about what a deal may do live in one place,
 * and that place is the backend.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;

  let raw: unknown;

  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const body = raw as {
    action?: string;
    agencyId?: string;
    paymentId?: string;
    agreementId?: string;
    offerId?: string;
    customerId?: string;
    documentId?: string;
    signatureId?: string;
    finalPaymentId?: string;
    party?: string;
    signerName?: string;
    signerEmail?: string;
    signerRole?: string;
    method?: string;
    type?: string;
    title?: string;
    amount?: number;
    currency?: string;
    dueDate?: number;
    receivedAt?: number;
    reference?: string;
    reason?: string;
    note?: string;
    notes?: string;
    propertyAmount?: number;
    expiresAt?: number;
  };

  if (!body.action || !body.agencyId) {
    return NextResponse.json({ error: 'An agency and an action are required.' }, { status: 400 });
  }

  try {
    switch (body.action) {
      case 'complete-deal':
        await mutateDeal('transactions:completeTransaction', {
          agencyId: body.agencyId,
          transactionId: id,
          finalPaymentId: body.finalPaymentId,
          note: body.note,
        });
        break;

      case 'cancel-deal':
        await mutateDeal('transactions:cancelTransaction', {
          agencyId: body.agencyId,
          transactionId: id,
          reason: body.reason ?? 'Cancelled from the deal screen.',
        });
        break;

      case 'record-payment':
        await mutateDeal('transactions:recordPayment', {
          agencyId: body.agencyId,
          paymentId: body.paymentId,
          amount: body.amount,
          method: body.method,
          reference: body.reference,
          receivedAt: body.receivedAt,
        });
        break;

      case 'generate-agreement':
        await mutateDeal('agreements:generateAgreement', {
          agencyId: body.agencyId,
          offerId: body.offerId,
          type: body.type,
          title: body.title,
          customerId: body.customerId,
          propertyAmount: body.propertyAmount,
          currency: body.currency,
          expiresAt: body.expiresAt,
        });
        break;

      case 'send-agreement':
        await mutateDeal('agreements:sendAgreement', {
          agencyId: body.agencyId,
          agreementId: body.agreementId,
          documentId: body.documentId,
        });
        break;

      case 'request-signature':
        await mutateDeal('agreements:requestSignature', {
          agencyId: body.agencyId,
          agreementId: body.agreementId,
          documentId: body.documentId,
          party: body.party,
          signerName: body.signerName,
          signerEmail: body.signerEmail,
          signerRole: body.signerRole,
          method: body.method,
        });
        break;

      case 'sign-agreement':
        await mutateDeal('agreements:signAgreement', {
          agencyId: body.agencyId,
          agreementId: body.agreementId,
          signatureId: body.signatureId,
          signerName: body.signerName,
          method: body.method,
        });
        break;

      case 'decline-signature':
        await mutateDeal('agreements:declineSignature', {
          agencyId: body.agencyId,
          agreementId: body.agreementId,
          signatureId: body.signatureId,
          reason: body.reason,
        });
        break;

      default:
        return NextResponse.json({ error: 'That action is not supported.' }, { status: 400 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    const status = error instanceof DealWriteError ? error.status : 400;

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'The change could not be saved. Please try again.',
      },
      { status },
    );
  }
}
