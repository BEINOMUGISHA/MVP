import { NextResponse } from 'next/server';
import { z } from 'zod';

import {
  authorizeSettlementSchema,
  createSettlementSchema,
  idSchema,
  recordCommissionPaymentSchema,
} from '@webinfo-net/validation';

import { readJsonBody } from '@/lib/api/body';
import { DealWriteError, mutateDeal } from '@/lib/server/deal-mutations';

/**
 * Settlement statements.
 *
 * A statement is built, then authorised, then paid. The three steps are
 * separate because they are separate facts: a statement that has been built
 * says what is owed, an authorised statement says the money may go, and a
 * paid statement says it went.
 *
 * The backend refuses to pay against a statement that has not been
 * authorised, and refuses to settle a commission that no authorised statement
 * covers.
 *
 * The body is checked against the action it names, so a payment cannot be
 * recorded without an amount and a statement cannot be paid against before
 * it has been built.
 */
const settlementBodySchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('create'),
    ...createSettlementSchema.shape,
  }),
  z.object({
    action: z.literal('authorize'),
    agencyId: idSchema,
    ...authorizeSettlementSchema.shape,
  }),
  z.object({
    action: z.literal('pay'),
    agencyId: idSchema,
    ...recordCommissionPaymentSchema.extend({
      /** Whether the money was actually received. */
      received: z.boolean().optional(),
    }).shape,
  }),
  z.object({
    action: z.literal('void'),
    agencyId: idSchema,
    settlementId: idSchema,
    /** Why the statement is being voided. */
    reason: z.string().trim().max(1000).optional(),
  }),
]);

export async function POST(request: Request) {
  const body = await readJsonBody(request, settlementBodySchema);

  if (!body.ok) return body.response;

  const { agencyId, action } = body.data;

  try {
    switch (action) {
      case 'create':
        await mutateDeal('commissions:createSettlement', {
          agencyId,
          periodStart: body.data.periodStart,
          periodEnd: body.data.periodEnd,
          beneficiaryType: body.data.beneficiaryType,
          agentId: body.data.agentId,
          partnerId: body.data.partnerId,
          label: body.data.label,
          notes: body.data.notes,
        });
        break;

      case 'authorize':
        await mutateDeal('commissions:authorizeSettlement', {
          agencyId,
          settlementId: body.data.settlementId,
          reference: body.data.reference,
        });
        break;

      case 'pay':
        await mutateDeal('commissions:recordSettlementPayment', {
          agencyId,
          settlementId: body.data.settlementId,
          amount: body.data.amount,
          method: body.data.method,
          reference: body.data.reference,
          received: body.data.received,
          paidAt: body.data.paidAt,
        });
        break;

      case 'void':
        await mutateDeal('commissions:voidSettlement', {
          agencyId,
          settlementId: body.data.settlementId,
          reason: body.data.reason ?? 'Voided from the ledger.',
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
