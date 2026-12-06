import { NextResponse } from 'next/server';

import { DealWriteError, mutateDeal } from '@/lib/server/deal-mutations';

/**
 * The commission rules.
 *
 * Writing a rule is one action with two shapes: giving a rule id changes the
 * rule that already exists, and leaving it out makes a new one. A rule is
 * never deleted — switching it off keeps the figures that were calculated
 * under it explainable.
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
    input?: Record<string, unknown>;
    ruleId?: string;
    action?: 'archive';
  };

  try {
    if (body.action === 'archive') {
      if (!body.ruleId) {
        return NextResponse.json({ error: 'Name the rule to switch off.' }, { status: 400 });
      }

      await mutateDeal('commissions:archiveRule', { ruleId: body.ruleId });

      return NextResponse.json({ ok: true });
    }

    if (!body.agencyId || !body.input) {
      return NextResponse.json(
        { error: 'An agency and a set of rules are required.' },
        { status: 400 },
      );
    }

    const args = { agencyId: body.agencyId, ...body.input };

    if (body.ruleId) {
      await mutateDeal('commissions:updateRule', { ruleId: body.ruleId, ...args });
    } else {
      await mutateDeal('commissions:createRule', args);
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
