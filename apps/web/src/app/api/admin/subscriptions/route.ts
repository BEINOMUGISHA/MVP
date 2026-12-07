import { NextResponse } from 'next/server';
import { z } from 'zod';

import {
  createPlanSchema,
  idSchema,
  updatePlanSchema,
  verifySubscriptionPaymentSchema,
} from '@webinfo-net/validation';

import { readJsonBody } from '@/lib/api/body';
import { AdminWriteError, mutateAsPlatform } from '@/lib/server/admin-mutations';

/**
 * A platform administrator's write.
 *
 * One route serves every administrator action — sweeping the subscriptions,
 * provisioning the agencies that have no plan, installing the starting
 * catalogue, editing a plan, archiving a plan, confirming a payment — because
 * they all share the same authorisation and the same failure handling.
 *
 * The body is checked against the action it names. A plan that is written is
 * checked against the plan schema, and a payment that is confirmed is checked
 * against the payment schema, so an action cannot be reached with the wrong
 * arguments — and an action that is not one of these is refused outright
 * rather than falling through to the default.
 */
const adminSubscriptionBodySchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('sweep') }),
  z.object({ action: z.literal('provision') }),
  z.object({ action: z.literal('seed-plans') }),
  z.object({ action: z.literal('create-plan'), input: createPlanSchema }),
  z.object({ action: z.literal('update-plan'), planId: idSchema, input: updatePlanSchema }),
  z.object({
    action: z.literal('archive-plan'),
    planId: idSchema,
    /** Whether the plan is archived or put back into service. */
    archive: z.boolean().optional(),
  }),
  z.object({ action: z.literal('verify-payment'), payment: verifySubscriptionPaymentSchema }),
]);

export async function POST(request: Request) {
  const body = await readJsonBody(request, adminSubscriptionBodySchema);

  if (!body.ok) return body.response;

  const { action } = body.data;

  try {
    switch (action) {
      case 'sweep': {
        const result = await mutateAsPlatform<{
          expired: number;
          applied: number;
          invoiced: number;
        }>('subscriptions:sweep');
        return NextResponse.json({ ok: true, result });
      }

      case 'provision': {
        const result = await mutateAsPlatform<{ provisioned: string[] }>('saas:provisionMissing');
        return NextResponse.json({ ok: true, result });
      }

      case 'seed-plans': {
        const result = await mutateAsPlatform<{ written: string[] }>('plans:seedDefaultPlans');
        return NextResponse.json({ ok: true, result });
      }

      case 'create-plan': {
        const id = await mutateAsPlatform<string>('plans:createPlan', {
          input: body.data.input,
        });
        return NextResponse.json({ ok: true, id });
      }

      case 'update-plan': {
        const id = await mutateAsPlatform<string>('plans:updatePlan', {
          planId: body.data.planId,
          input: body.data.input,
        });
        return NextResponse.json({ ok: true, id });
      }

      case 'archive-plan': {
        const id = await mutateAsPlatform<string>(
          body.data.archive ? 'plans:archivePlan' : 'plans:reinstatePlan',
          { planId: body.data.planId },
        );
        return NextResponse.json({ ok: true, id });
      }

      case 'verify-payment': {
        const result = await mutateAsPlatform<{
          paymentId: string;
          status: string;
          alreadySettled: boolean;
        }>('subscriptions:verifyPayment', { input: body.data.payment });

        return NextResponse.json({ ok: true, result });
      }
    }
  } catch (error) {
    const status = error instanceof AdminWriteError ? error.status : 400;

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
