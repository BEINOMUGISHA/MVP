import { NextResponse } from 'next/server';
import { z } from 'zod';

import {
  cancelTransactionSchema,
  completeTransactionSchema,
  declineSignatureSchema,
  generateAgreementSchema,
  idSchema,
  recordTransactionPaymentSchema,
  requestSignatureSchema,
  signAgreementSchema,
} from '@webinfo-net/validation';

import { readJsonBody } from '@/lib/api/body';
import { DealWriteError, mutateDeal } from '@/lib/server/deal-mutations';

/**
 * The actions on one deal.
 *
 * Everything that happens once a deal exists comes through here: completing
 * it, cancelling it, taking a payment, and the paperwork that goes with it.
 * The id in the URL is the deal, so the caller never has to name the deal in
 * the body as well — it cannot, by accident, name a different one.
 *
 * The body is checked against the action it names, and the deal is taken from
 * the URL rather than from the body, so the two can never disagree.
 *
 * The backend decides which moves are allowed. This route only decides which
 * function to call — the rules about what a deal may do live in one place,
 * and that place is the backend.
 */
const dealBodySchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('complete-deal'),
    agencyId: idSchema,
    ...completeTransactionSchema.omit({ transactionId: true }).shape,
  }),
  z.object({
    action: z.literal('cancel-deal'),
    agencyId: idSchema,
    ...cancelTransactionSchema
      .omit({ transactionId: true })
      .extend({ reason: z.string().trim().max(1000).optional() }).shape,
  }),
  z.object({
    action: z.literal('record-payment'),
    agencyId: idSchema,
    ...recordTransactionPaymentSchema.shape,
  }),
  z.object({
    action: z.literal('generate-agreement'),
    agencyId: idSchema,
    ...generateAgreementSchema.shape,
  }),
  z.object({
    action: z.literal('send-agreement'),
    agencyId: idSchema,
    agreementId: idSchema,
    documentId: idSchema.optional(),
  }),
  z.object({
    action: z.literal('request-signature'),
    agencyId: idSchema,
    ...requestSignatureSchema.shape,
  }),
  z.object({
    action: z.literal('sign-agreement'),
    agencyId: idSchema,
    ...signAgreementSchema.shape,
  }),
  z.object({
    action: z.literal('decline-signature'),
    agencyId: idSchema,
    ...declineSignatureSchema.shape,
  }),
]);

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;

  const body = await readJsonBody(request, dealBodySchema);

  if (!body.ok) return body.response;

  const { agencyId, action } = body.data;

  try {
    switch (action) {
      case 'complete-deal':
        await mutateDeal('transactions:completeTransaction', {
          agencyId,
          transactionId: id,
          finalPaymentId: body.data.finalPaymentId,
          note: body.data.note,
        });
        break;

      case 'cancel-deal':
        await mutateDeal('transactions:cancelTransaction', {
          agencyId,
          transactionId: id,
          reason: body.data.reason ?? 'Cancelled from the deal screen.',
        });
        break;

      case 'record-payment':
        await mutateDeal('transactions:recordPayment', {
          agencyId,
          paymentId: body.data.paymentId,
          amount: body.data.amount,
          method: body.data.method,
          paymentReference: body.data.paymentReference,
          reference: body.data.reference,
          receivedAt: body.data.receivedAt,
        });
        break;

      case 'generate-agreement':
        await mutateDeal('agreements:generateAgreement', {
          agencyId,
          offerId: body.data.offerId,
          type: body.data.type,
          title: body.data.title,
          landlordId: body.data.landlordId,
          tenantId: body.data.tenantId,
          customerId: body.data.customerId,
          propertyAmount: body.data.propertyAmount,
          currency: body.data.currency,
          expiresAt: body.data.expiresAt,
        });
        break;

      case 'send-agreement':
        await mutateDeal('agreements:sendAgreement', {
          agencyId,
          agreementId: body.data.agreementId,
          documentId: body.data.documentId,
        });
        break;

      case 'request-signature':
        await mutateDeal('agreements:requestSignature', {
          agencyId,
          agreementId: body.data.agreementId,
          documentId: body.data.documentId,
          party: body.data.party,
          signerName: body.data.signerName,
          signerEmail: body.data.signerEmail,
          signerUserId: body.data.signerUserId,
          signerRole: body.data.signerRole,
          method: body.data.method,
        });
        break;

      case 'sign-agreement':
        await mutateDeal('agreements:signAgreement', {
          agencyId,
          agreementId: body.data.agreementId,
          signatureId: body.data.signatureId,
          signerName: body.data.signerName,
          method: body.data.method,
        });
        break;

      case 'decline-signature':
        await mutateDeal('agreements:declineSignature', {
          agencyId,
          agreementId: body.data.agreementId,
          signatureId: body.data.signatureId,
          reason: body.data.reason,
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
