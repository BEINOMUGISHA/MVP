import type { Metadata } from 'next';

import { AdminFrame } from '@/components/admin/admin-shell';
import { PlanEditor } from '@/components/admin/plan-editor';
import { getPlatformContext } from '@/lib/data/platform-context';
import { listAllPlans } from '@/lib/data/subscription-repository';

export const metadata: Metadata = {
  title: 'Plans — Platform administration',
  description: 'The plans the platform sells: their price, their allowances and what they unlock.',
};

/**
 * The plan catalogue.
 *
 * A plan is configuration, so the administrator's job here is configuration:
 * change the price, raise an allowance, turn a capability on or off. The
 * enforcement, the pricing page and every agency's subscription all read the
 * same row, so there is nothing else to keep in step.
 */
export default async function AdminPlansPage() {
  const context = await getPlatformContext();
  const plans = await listAllPlans();

  return (
    <AdminFrame
      context={context}
      title="Plans"
      subtitle="What the platform sells, and what each plan allows."
    >
      <PlanEditor plans={plans} />
    </AdminFrame>
  );
}
