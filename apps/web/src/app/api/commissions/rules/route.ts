import { NextResponse } from 'next/server';
import { z } from 'zod';

import { commissionRuleSchema, idSchema } from '@webinfo-net/validation';

import { readJsonBody } from '@/lib/api/body';
import { DealWriteError, mutateDeal } from '@/lib/server/deal-mutations';

/**
 * The commission rules.
 *
 * Writing a rule is one action with two shapes: giving a rule id changes the
 * rule that already exists, and leaving it out makes a new one. A rule is
 * never deleted — switching it off keeps the figures that were calculated
 * under it explainable.
 *
 * The rule itself is checked against the platform's rule schema, so a
 * percentage rule with no rate, a fixed rule with no amount, a window that
 * ends before it starts, and an agent's share larger than the agency's are
 * all refused before they are written.
 */
const commissionRuleBodySchema = z
  .object({
    /** Present only when the rule is being switched off. */
    action: z.literal('archive').optional(),
    agencyId: idSchema.optional(),
    input: commissionRuleSchema.optional(),
    ruleId: idSchema.optional(),
  })
  .superRefine((value, ctx) => {
    if (value.action === 'archive') {
      if (!value.ruleId) {
        ctx.addIssue({
          code: 'custom',
          message: 'Name the rule to switch off.',
          path: ['ruleId'],
        });
      }

      return;
    }

    if (!value.agencyId || !value.input) {
      ctx.addIssue({
        code: 'custom',
        message: 'An agency and a set of rules are required.',
        path: ['agencyId'],
      });
    }
  });

export async function POST(request: Request) {
  const body = await readJsonBody(request, commissionRuleBodySchema);

  if (!body.ok) return body.response;

  try {
    if (body.data.action === 'archive') {
      await mutateDeal('commissions:archiveRule', { ruleId: body.data.ruleId });

      return NextResponse.json({ ok: true });
    }

    const { agencyId, input, ruleId } = body.data;

    const args = { agencyId, ...input };

    if (ruleId) {
      await mutateDeal('commissions:updateRule', { ruleId, ...args });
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
