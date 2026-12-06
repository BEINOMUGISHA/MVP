import { NextResponse } from 'next/server';

import { DealWriteError, mutateDeal } from '@/lib/server/deal-mutations';

/**
 * The commission ledger's actions.
 *
 * Everything that moves a commission through its lifecycle comes through
 * here: submitting it for approval, deciding on it, and reversing it.
 *
 * The backend decides which moves are allowed. This route only decides which
 * function to call — the rules about what a commission may do live in one
 * place, and that place is the backend.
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
    commissionId?: string;
    action?: 'submit' | 'approve' | 'reject' | 'reverse';
    notes?: string;
  };

  if (!body.agencyId || !body.commissionId || !body.action) {
    return NextResponse.json(
      { error: 'An agency, a commission and an action are required.' },
      { status: 400 },
    );
  }

  const functions = {
    submit: 'commissions:submitForApproval',
    approve: 'commissions:decideApproval',
    reject: 'commissions:decideApproval',
    reverse: 'commissions:reverseCommission',
  } as const;

  const name = functions[body.action];

  try {
    if (body.action === 'submit') {
      await mutateDeal(name, {
        agencyId: body.agencyId,
        commissionId: body.commissionId,
        note: body.notes,
      });
    } else if (body.action === 'approve' || body.action === 'reject') {
      await mutateDeal(name, {
        agencyId: body.agencyId,
        commissionId: body.commissionId,
        decision: body.action === 'approve' ? 'approved' : 'rejected',
        notes: body.notes,
      });
    } else {
      await mutateDeal(name, {
        agencyId: body.agencyId,
        commissionId: body.commissionId,
        reason: body.notes ?? 'Reversed from the ledger.',
      });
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
