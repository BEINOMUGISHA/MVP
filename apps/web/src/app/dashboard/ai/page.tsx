import { Sparkles } from 'lucide-react';
import type { Metadata } from 'next';

import { AgencyConsole } from '@/components/ai/agency-console';
import { AgencyGate } from '@/components/dashboard/agency-gate';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { getCustomers, getInventory } from '@/lib/data/agency-repository';
import { getDashboardContext } from '@/lib/data/dashboard-context';

export const metadata: Metadata = {
  title: 'Assistant — WEB INFO-NET',
  description:
    'Write listings, qualify leads, find what needs following up and answer questions about your agency’s numbers — from your own records.',
};

/**
 * The agency assistant.
 *
 * Every answer this screen shows is composed from the agency's own records.
 * The screen is behind the gate every dashboard page uses, so a member of
 * another agency cannot reach it.
 */
export default async function AgencyAssistantPage() {
  const context = await getDashboardContext();

  return (
    <AgencyGate
      context={context}
      title="Assistant"
      subtitle={context.agency?.name}
      requirePermission="ai:use"
      subscriptionRestricted
    >
      <AgencyAssistant context={context} />
    </AgencyGate>
  );
}

/** The console body, once the gate has let somebody through. */
async function AgencyAssistant({
  context,
}: {
  context: Awaited<ReturnType<typeof getDashboardContext>>;
}) {
  const agency = context.agency;

  if (!agency) return null;

  const [inventory, customers] = await Promise.all([
    getInventory(agency.id).catch(() => []),
    getCustomers(agency.id).catch(() => []),
  ]);

  const listings = inventory.map((property) => ({ id: property.id, title: property.title }));
  const people = customers.map((customer) => ({
    id: customer.id,
    fullName: customer.fullName,
  }));

  return (
    <AppShell
      title="Assistant"
      subtitle={agency.name}
      userName={context.userName}
      userAvatarUrl={context.userAvatarUrl}
      agencyName={agency.name}
      permissions={context.permissions}
    >
      <div className="space-y-6">
        <div className="max-w-3xl">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-900">
            Your agency&rsquo;s records, put to work
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-600">
            The assistant reads the records your agency already keeps. It will not invent a figure,
            and anything that would move money or speak to a customer is put in front of a person
            rather than done on its own.
          </p>
        </div>

        {listings.length === 0 && people.length === 0 ? (
          <Card>
            <CardContent className="py-4">
              <EmptyState
                layout="page"
                icon={Sparkles}
                title="There is nothing to work with yet"
                description="Add a listing or a customer and the assistant will have something to read. It never answers from anything other than your records."
              />
            </CardContent>
          </Card>
        ) : (
          <AgencyConsole agencyId={agency.id} listings={listings} customers={people} />
        )}
      </div>
    </AppShell>
  );
}

/** Shown when the records could not be read. */
export function AssistantError() {
  return (
    <Card>
      <CardContent className="py-4">
        <ErrorState
          layout="page"
          title="The assistant could not be loaded"
          description="We could not read your agency's records. This is usually a temporary problem — try again in a moment."
        />
      </CardContent>
    </Card>
  );
}
