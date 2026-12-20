import type { Metadata } from 'next';

import { AutomationPanel, type AutomationWorkflow } from '@/components/ai/automation-panel';
import { AgencyGate } from '@/components/dashboard/agency-gate';
import { RetryableLoadError } from '@/components/dashboard/retryable-load-error';
import { AppShell } from '@/components/layout/app-shell';
import { getDashboardContext } from '@/lib/data/dashboard-context';
import { convexQuery, isConvexConfigured } from '@/lib/data/convex-client';
import { getSessionToken } from '@/lib/auth/session';

export const metadata: Metadata = {
  title: 'Automation — WEB INFO-NET',
  description:
    'Switch on the workflows that tell your team about new enquiries, viewings, rent, leases and renewals.',
};

/**
 * The automation screen.
 *
 * Seven triggers, each one under the agency's control. The screen is behind
 * the gate every dashboard page uses.
 */
export default async function AutomationPage() {
  const context = await getDashboardContext();

  return (
    <AgencyGate
      context={context}
      title="Automation"
      subtitle={context.agency?.name}
      requirePermission="automation:manage"
      subscriptionRestricted
    >
      <Automation context={context} />
    </AgencyGate>
  );
}

/** The screen body, once the gate has let somebody through. */
async function Automation({
  context,
}: {
  context: Awaited<ReturnType<typeof getDashboardContext>>;
}) {
  const agency = context.agency;

  if (!agency) return null;

  const token = await getSessionToken();

  let workflows: AutomationWorkflow[] = [];
  let loadError: string | null = null;

  if (!isConvexConfigured() || !token) {
    loadError = 'We could not connect to the automation records. Check your connection and retry.';
  } else {
    try {
      workflows = await convexQuery<AutomationWorkflow[]>(
        'automation:listWorkflows',
        { agencyId: agency.id },
        token,
      );
    } catch {
      loadError = 'We could not load your automation settings. Your workflows have not been changed.';
    }
  }

  return (
    <AppShell
      title="Automation"
      subtitle={agency.name}
      userName={context.userName}
      userAvatarUrl={context.userAvatarUrl}
      agencyName={agency.name}
      permissions={context.permissions}
    >
      <div className="space-y-6">
        <div className="max-w-3xl">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-900">
            Let the platform keep track
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-600">
            The workflows read your agency&rsquo;s records and put what needs doing in front of the
            right person. None of them speaks to a customer on its own.
          </p>
        </div>

        {loadError ? (
          <RetryableLoadError
            title="Automation settings could not be loaded"
            description={loadError}
          />
        ) : (
          <AutomationPanel agencyId={agency.id} workflows={workflows} />
        )}
      </div>
    </AppShell>
  );
}
