import { NextResponse } from 'next/server';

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
 */
export async function POST(request: Request) {
  let raw: unknown;

  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const body = raw as {
    agencyId?: string;
    action?: 'create' | 'authorize' | 'pay' | 'void';
    settlementId?: string;
    periodStart?: number;
    periodEnd?: number;
    beneficiaryType?: string;
    agentId?: string;
    partnerId?: string;
    label?: string;
    notes?: string;
    amount?: number;
    method?: string;
    reference?: string;
    reason?: string;
  };

  if (!body.agencyId || !body.action) {
    return NextResponse.json({ error: 'An agency and an action are required.' }, { status: 400 });
  }

  try {
    switch (body.action) {
      case 'create':
        await mutateDeal('commissions:createSettlement', {
          agencyId: body.agencyId,
          periodStart: body.periodStart,
          periodEnd: body.periodEnd,
          beneficiaryType: body.beneficiaryType,
          agentId: body.agentId,
          partnerId: body.partnerId,
          label: body.label,
          notes: body.notes,
        });
        break;

      case 'authorize':
        await mutateDeal('commissions:authorizeSettlement', {
          agencyId: body.agencyId,
          settlementId: body.settlementId,
          reference: body.reference,
        });
        break;

      case 'pay':
        await mutateDeal('commissions:recordSettlementPayment', {
          agencyId: body.agencyId,
          settlementId: body.settlementId,
          amount: body.amount,
          method: body.method,
          reference: body.reference,
        });
        break;

      case 'void':
        await mutateDeal('commissions:voidSettlement', {
          agencyId: body.agencyId,
          settlementId: body.settlementId,
          reason: body.reason ?? 'Voided from the ledger.',
        });
        break;

      default:
        return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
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
