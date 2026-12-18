import type { Metadata } from 'next';

import { ApprovalQueue, type ApprovalRequest } from '@/components/ai/approval-queue';
import { AgencyGate } from '@/components/dashboard/agency-gate';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardContent } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/states';
import { getDashboardContext } from '@/lib/data/dashboard-context';
import { convexQuery, isConvexConfigured } from '@/lib/data/convex-client';
import { getSessionToken } from '@/lib/auth/session';

export const metadata: Metadata = {
  title: 'Approvals — WEB INFO-NET',
  description:
    'The decisions the assistant and the automation have raised and nobody has decided on yet.',
};

/**
 * The approval queue.
 *
 * Nothing here moves on its own. A price change waits for a person, a lease
 * change waits for a person, and a message to a customer waits for a person.
 */
export default async function ApprovalsPage() {
  const context = await getDashboardContext();

  return (
    <AgencyGate
      context={context}
      title="Approvals"
      subtitle={context.agency?.name}
      requirePermission="ai:approve"
    >
      <Approvals context={context} />
    </AgencyGate>
  );
}

/** The queue body, once the gate has let somebody through. */
async function Approvals({
  context,
}: {
  context: Awaited<ReturnType<typeof getDashboardContext>>;
}) {
  const agency = context.agency;

  if (!agency) return null;

  const token = await getSessionToken();

  const approvals =
    isConvexConfigured() && token
      ? await convexQuery<ApprovalRequest[]>(
          'ai/approvals:listApprovals',
          { agencyId: agency.id, status: 'pending' },
          token,
        ).catch(() => [] as ApprovalRequest[])
      : [];

  return (
    <AppShell
      title="Approvals"
      subtitle={agency.name}
      userName={context.userName}
      userAvatarUrl={context.userAvatarUrl}
      agencyName={agency.name}
      permissions={context.permissions}
    >
      <div className="space-y-6">
        <div className="max-w-3xl">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-900">
            Waiting for a decision
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-600">
            The assistant may draft anything. It may not commit anything that moves money, says
            something binding or speaks to a customer. Those proposals land here.
          </p>
        </div>

        {approvals.length === 0 && !isConvexConfigured() ? (
          <Card>
            <CardContent className="py-4">
              <ErrorState
                layout="page"
                title="The queue could not be loaded"
                description="The platform database is not connected on this deployment, so there is nothing to show."
              />
            </CardContent>
          </Card>
        ) : (
          <ApprovalQueue approvals={approvals} />
        )}
      </div>
    </AppShell>
  );
}
