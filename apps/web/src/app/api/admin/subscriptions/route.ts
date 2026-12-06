import { NextResponse } from 'next/server';

import { AdminWriteError, mutateAsPlatform } from '@/lib/server/admin-mutations';

/**
 * A platform administrator's write.
 *
 * One route serves every administrator action — sweeping the subscriptions,
 * provisioning the agencies that have no plan, installing the starting
 * catalogue, editing a plan, archiving a plan, confirming a payment — because
 * they all share the same authorisation and the same failure handling.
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
    planId?: string;
    input?: Record<string, unknown>;
    archive?: boolean;
    payment?: {
      provider: string;
      providerReference: string;
      digest: string;
      signatureValid: boolean;
    };
  };

  try {
    switch (body.action) {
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
        const id = await mutateAsPlatform<string>('plans:createPlan', { input: body.input });
        return NextResponse.json({ ok: true, id });
      }

      case 'update-plan': {
        if (!body.planId) {
          return NextResponse.json({ error: 'A plan is required.' }, { status: 400 });
        }

        const id = await mutateAsPlatform<string>('plans:updatePlan', {
          planId: body.planId,
          input: body.input,
        });
        return NextResponse.json({ ok: true, id });
      }

      case 'archive-plan': {
        if (!body.planId) {
          return NextResponse.json({ error: 'A plan is required.' }, { status: 400 });
        }

        const id = await mutateAsPlatform<string>(
          body.archive ? 'plans:archivePlan' : 'plans:reinstatePlan',
          { planId: body.planId },
        );
        return NextResponse.json({ ok: true, id });
      }

      case 'verify-payment': {
        if (!body.payment) {
          return NextResponse.json({ error: 'A payment is required.' }, { status: 400 });
        }

        const result = await mutateAsPlatform<{
          paymentId: string;
          status: string;
          alreadySettled: boolean;
        }>('subscriptions:verifyPayment', { input: body.payment });

        return NextResponse.json({ ok: true, result });
      }

      default:
        return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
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
