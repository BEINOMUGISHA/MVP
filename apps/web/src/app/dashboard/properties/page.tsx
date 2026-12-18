import { Building2 } from 'lucide-react';
import Link from 'next/link';
import type { Metadata } from 'next';

import { AgencyGate } from '@/components/dashboard/agency-gate';
import { InventoryPanel } from '@/components/dashboard/agency-panels';
import { DashboardCard, StatCard } from '@/components/dashboard/stat-card';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/states';
import { getInventory } from '@/lib/data/agency-repository';
import { getDashboardContext } from '@/lib/data/dashboard-context';
import { formatCount, formatPercent } from '@/lib/dashboard';

export const metadata: Metadata = {
  title: 'Properties — WEB INFO-NET',
  description: 'Every listing your agency holds, with its status, price and agent.',
};

/**
 * The property inventory.
 *
 * This is the agency's whole portfolio — published, in draft and everything
 * between — and it is the list an agency works from rather than the list the
 * public sees.
 */
export default async function PropertiesPage() {
  const context = await getDashboardContext();

  return (
    <AgencyGate
      context={context}
      title="Properties"
      subtitle={context.agency?.name}
      requirePermission="property:update"
    >
      <PropertiesBody context={context} />
    </AgencyGate>
  );
}

/** The inventory body. */
async function PropertiesBody({
  context,
}: {
  context: Awaited<ReturnType<typeof getDashboardContext>>;
}) {
  const agency = context.agency;

  if (!agency) return null;

  const agencyId = agency.id;

  const properties = await getInventory(agencyId);

  const published = properties.filter((property) => property.status === 'published');
  const drafts = properties.filter((property) => property.status === 'draft');
  const available = properties.filter(
    (property) =>
      property.availabilityStatus === 'available-now' ||
      property.availabilityStatus === 'available-from',
  );

  const byAgent = new Map<string, number>();

  for (const property of properties) {
    const name = property.agentName ?? 'Unassigned';
    byAgent.set(name, (byAgent.get(name) ?? 0) + 1);
  }

  const topAgents = [...byAgent.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);

  return (
    <AppShell
      title="Properties"
      subtitle={`${agency.name} · ${properties.length} listings`}
      userName={context.userName}
      userAvatarUrl={context.userAvatarUrl}
      agencyName={agency.name}
      permissions={context.permissions}
      actions={
        context.permissions.includes('property:create') ? (
          <Button asChild size="sm">
            <Link href="/dashboard/properties/new">Post a property</Link>
          </Button>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-6">
        {properties.length === 0 ? (
          <Card>
            <CardContent className="py-4">
              <ErrorState
                layout="page"
                title="No properties to show"
                description="Once your agency creates a listing it will appear here, together with everything else it holds."
              />
            </CardContent>
          </Card>
        ) : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Total listings"
            value={formatCount(properties.length)}
            icon={Building2}
            tone="emerald"
            footnote={`${published.length} published · ${drafts.length} in draft`}
          />

          <StatCard
            label="Available"
            value={formatCount(available.length)}
            tone="green"
            footnote={`${formatPercent(
              properties.length ? (available.length / properties.length) * 100 : 0,
            )} of the inventory`}
          />

          <StatCard
            label="Published"
            value={formatCount(published.length)}
            tone="gold"
            footnote={`${drafts.length} still in draft`}
          />

          <StatCard
            label="Agents with listings"
            value={formatCount(byAgent.size)}
            tone="ink"
            footnote={
              topAgents[0]
                ? `${topAgents[0][0]} holds the most (${topAgents[0][1]})`
                : 'Nothing assigned yet'
            }
          />
        </div>

        <DashboardCard
          title="Inventory"
          eyebrow="All listings"
          description="Search, sort and export the portfolio."
        >
          <InventoryPanel properties={properties} />
        </DashboardCard>

        {topAgents.length > 0 ? (
          <DashboardCard
            title="Listings by agent"
            eyebrow="Distribution"
            description="How the portfolio is spread across the team."
          >
            <ul className="flex flex-col divide-y divide-ink-100">
              {topAgents.map(([name, count]) => (
                <li key={name} className="flex items-center justify-between py-2.5">
                  <span className="text-[13px] text-ink-600">{name}</span>
                  <span className="text-[13px] font-semibold tabular-nums text-ink-900">
                    {count}
                  </span>
                </li>
              ))}
            </ul>
          </DashboardCard>
        ) : null}
      </div>
    </AppShell>
  );
}
