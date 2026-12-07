import { NextResponse } from 'next/server';
import { z } from 'zod';

import { readJsonBody } from '@/lib/api/body';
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

/**
 * What the caller may ask for.
 *
 * The four actions are the whole vocabulary. An action outside it is refused
 * here rather than reaching the dispatch below, where anything that is not a
 * submit, an approval or a rejection is a reversal.
 */
const commissionActionSchema = z
  .object({
    agencyId: z.string().trim().min(1, 'An agency is required.'),
    commissionId: z.string().trim().min(1, 'A commission is required.'),
    action: z.enum(['submit', 'approve', 'reject', 'reverse'], {
      message: 'Choose what to do with the commission.',
    }),
    notes: z.string().trim().max(2000).optional(),
  })
  .strict();

export async function POST(request: Request) {
  const body = await readJsonBody(request, commissionActionSchema);

  if (!body.ok) return body.response;

  const { agencyId, commissionId, action, notes } = body.data;

  const functions = {
    submit: 'commissions:submitForApproval',
    approve: 'commissions:decideApproval',
    reject: 'commissions:decideApproval',
    reverse: 'commissions:reverseCommission',
  } as const;

  const name = functions[action];

  try {
    if (action === 'submit') {
      await mutateDeal(name, {
        agencyId,
        commissionId,
        note: notes,
      });
    } else if (action === 'approve' || action === 'reject') {
      await mutateDeal(name, {
        agencyId,
        commissionId,
        decision: action === 'approve' ? 'approved' : 'rejected',
        notes,
      });
    } else {
      await mutateDeal(name, {
        agencyId,
        commissionId,
        reason: notes ?? 'Reversed from the ledger.',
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
