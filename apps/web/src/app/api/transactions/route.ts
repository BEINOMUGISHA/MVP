import { NextResponse } from 'next/server';
import { z } from 'zod';

import {
  acceptOfferSchema,
  addAgreementDocumentSchema,
  commentOnOfferSchema,
  counterOfferSchema,
  createOfferSchema,
  idSchema,
  respondToOfferSchema,
  scheduleTransactionPaymentSchema,
} from '@webinfo-net/validation';

import { readJsonBody } from '@/lib/api/body';
import { DealWriteError, mutateDeal } from '@/lib/server/deal-mutations';

/**
 * The negotiation's actions.
 *
 * Everything that happens to an offer before a deal exists comes through here:
 * making one, countering it, accepting it, refusing it and writing a note on
 * it. Scheduling a payment and attaching a document live here too, because
 * they name the deal in their own arguments rather than the other way round.
 *
 * The body is checked against the action it names. Each action has its own
 * schema, so an offer cannot be created without a property and an amount, a
 * payment cannot be scheduled without one either, and an action that is not
 * one of these is refused outright rather than falling through to the default.
 *
 * The backend decides which moves are allowed. This route only decides which
 * function to call — the rules about what an offer may do live in one place,
 * and that place is the backend.
 */
const negotiationBodySchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('create-offer'),
    agencyId: idSchema,
    ...createOfferSchema.shape,
  }),
  z.object({
    action: z.literal('counter-offer'),
    agencyId: idSchema,
    ...counterOfferSchema.shape,
  }),
  z.object({
    action: z.literal('accept-offer'),
    agencyId: idSchema,
    ...acceptOfferSchema.shape,
  }),
  z.object({
    action: z.literal('respond-to-offer'),
    agencyId: idSchema,
    ...respondToOfferSchema.shape,
  }),
  z.object({
    action: z.literal('comment-on-offer'),
    agencyId: idSchema,
    ...commentOnOfferSchema.shape,
  }),
  z.object({
    action: z.literal('schedule-payment'),
    agencyId: idSchema,
    ...scheduleTransactionPaymentSchema.shape,
  }),
  z.object({
    action: z.literal('add-document'),
    agencyId: idSchema,
    ...addAgreementDocumentSchema.shape,
  }),
]);

export async function POST(request: Request) {
  const body = await readJsonBody(request, negotiationBodySchema);

  if (!body.ok) return body.response;

  const { agencyId, action } = body.data;

  try {
    switch (action) {
      case 'create-offer':
        await mutateDeal('transactions:createOffer', {
          agencyId,
          propertyId: body.data.propertyId,
          customerId: body.data.customerId,
          threadId: body.data.threadId,
          kind: body.data.kind,
          offeredBy: body.data.offeredBy,
          amount: body.data.amount,
          currency: body.data.currency,
          paymentPeriod: body.data.paymentPeriod,
          termMonths: body.data.termMonths,
          depositAmount: body.data.depositAmount,
          conditions: body.data.conditions,
          expiresAt: body.data.expiresAt,
          notes: body.data.notes,
        });
        break;

      case 'counter-offer':
        await mutateDeal('transactions:counterOffer', {
          agencyId,
          offerId: body.data.offerId,
          amount: body.data.amount,
          currency: body.data.currency,
          paymentPeriod: body.data.paymentPeriod,
          termMonths: body.data.termMonths,
          depositAmount: body.data.depositAmount,
          conditions: body.data.conditions,
          expiresAt: body.data.expiresAt,
          offeredBy: body.data.offeredBy,
          notes: body.data.notes,
        });
        break;

      case 'accept-offer':
        await mutateDeal('transactions:acceptOffer', {
          agencyId,
          offerId: body.data.offerId,
          note: body.data.note,
        });
        break;

      case 'respond-to-offer':
        await mutateDeal('transactions:respondToOffer', {
          agencyId,
          offerId: body.data.offerId,
          response: body.data.response,
          reason: body.data.reason,
        });
        break;

      case 'comment-on-offer':
        await mutateDeal('transactions:commentOnOffer', {
          agencyId,
          offerId: body.data.offerId,
          note: body.data.note,
        });
        break;

      case 'schedule-payment':
        await mutateDeal('transactions:schedulePayment', {
          agencyId,
          transactionId: body.data.transactionId,
          kind: body.data.kind,
          amount: body.data.amount,
          currency: body.data.currency,
          dueDate: body.data.dueDate,
          notes: body.data.notes,
        });
        break;

      case 'add-document':
        await mutateDeal('agreements:addDocument', {
          agencyId,
          agreementId: body.data.agreementId,
          name: body.data.name,
          kind: body.data.kind,
          fileName: body.data.fileName,
          mimeType: body.data.mimeType,
          sizeBytes: body.data.sizeBytes,
          documentUrl: body.data.documentUrl,
          storageId: body.data.storageId,
          content: body.data.content,
        });
        break;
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
