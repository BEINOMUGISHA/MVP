import { NextResponse } from 'next/server';

import { DealWriteError, mutateDeal } from '@/lib/server/deal-mutations';

/**
 * The negotiation's actions.
 *
 * Everything that happens to an offer before a deal exists comes through here:
 * making one, countering it, accepting it, refusing it and writing a note on
 * it. Scheduling a payment and attaching a document live here too, because
 * they name the deal in their own arguments rather than the other way round.
 *
 * The backend decides which moves are allowed. This route only decides which
 * function to call — the rules about what an offer may do live in one place,
 * and that place is the backend.
 */
export async function POST(request: Request) {
  let raw: unknown;

  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const body = raw as {
    action?: string;
    agencyId?: string;
    offerId?: string;
    propertyId?: string;
    threadId?: string;
    customerId?: string;
    transactionId?: string;
    agreementId?: string;
    kind?: string;
    offeredBy?: string;
    amount?: number;
    currency?: string;
    paymentPeriod?: string;
    termMonths?: number;
    depositAmount?: number;
    conditions?: string;
    expiresAt?: number;
    notes?: string;
    note?: string;
    response?: string;
    reason?: string;
    dueDate?: number;
    name?: string;
    fileName?: string;
    mimeType?: string;
    sizeBytes?: number;
    documentUrl?: string;
    storageId?: string;
    content?: string;
  };

  if (!body.action || !body.agencyId) {
    return NextResponse.json({ error: 'An agency and an action are required.' }, { status: 400 });
  }

  try {
    switch (body.action) {
      case 'create-offer':
        await mutateDeal('transactions:createOffer', {
          agencyId: body.agencyId,
          propertyId: body.propertyId,
          customerId: body.customerId,
          threadId: body.threadId,
          kind: body.kind,
          offeredBy: body.offeredBy,
          amount: body.amount,
          currency: body.currency,
          paymentPeriod: body.paymentPeriod,
          termMonths: body.termMonths,
          depositAmount: body.depositAmount,
          conditions: body.conditions,
          expiresAt: body.expiresAt,
          notes: body.notes,
        });
        break;

      case 'counter-offer':
        await mutateDeal('transactions:counterOffer', {
          agencyId: body.agencyId,
          offerId: body.offerId,
          amount: body.amount,
          currency: body.currency,
          paymentPeriod: body.paymentPeriod,
          termMonths: body.termMonths,
          depositAmount: body.depositAmount,
          conditions: body.conditions,
          expiresAt: body.expiresAt,
          offeredBy: body.offeredBy,
          notes: body.notes,
        });
        break;

      case 'accept-offer':
        await mutateDeal('transactions:acceptOffer', {
          agencyId: body.agencyId,
          offerId: body.offerId,
          note: body.note,
        });
        break;

      case 'respond-to-offer':
        await mutateDeal('transactions:respondToOffer', {
          agencyId: body.agencyId,
          offerId: body.offerId,
          response: body.response === 'withdrawn' ? 'withdrawn' : 'rejected',
          reason: body.reason,
        });
        break;

      case 'comment-on-offer':
        await mutateDeal('transactions:commentOnOffer', {
          agencyId: body.agencyId,
          offerId: body.offerId,
          note: body.note,
        });
        break;

      case 'schedule-payment':
        await mutateDeal('transactions:schedulePayment', {
          agencyId: body.agencyId,
          transactionId: body.transactionId,
          kind: body.kind,
          amount: body.amount,
          currency: body.currency,
          dueDate: body.dueDate,
          notes: body.notes,
        });
        break;

      case 'add-document':
        await mutateDeal('agreements:addDocument', {
          agencyId: body.agencyId,
          agreementId: body.agreementId,
          name: body.name,
          kind: body.kind,
          fileName: body.fileName,
          mimeType: body.mimeType,
          sizeBytes: body.sizeBytes,
          documentUrl: body.documentUrl,
          storageId: body.storageId,
          content: body.content,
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
