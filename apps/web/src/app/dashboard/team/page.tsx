import { ShieldCheck, UserPlus, Users } from 'lucide-react';
import type { Metadata } from 'next';

import { AgencyGate } from '@/components/dashboard/agency-gate';
import { TeamPanel } from '@/components/dashboard/agency-panels';
import { DashboardCard, StatCard } from '@/components/dashboard/stat-card';
import { AppShell } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/states';
import { getTeamMembers } from '@/lib/data/agency-repository';
import { getDashboardContext } from '@/lib/data/dashboard-context';
import { formatCount, presentRole } from '@/lib/dashboard';

export const metadata: Metadata = {
  title: 'Team — WEB INFO-NET',
  description: 'The people who work in your agency, and what each of them may do.',
};

/**
 * Employee management.
 *
 * The team's membership, their roles and what each role can reach. Changing
 * a role is done from the team screen in the platform, and every change is
 * written to the audit log.
 */
export default async function TeamPage() {
  const context = await getDashboardContext();

  return (
    <AgencyGate
      context={context}
      title="Team"
      subtitle={context.agency?.name}
      requirePermission="team:manage"
      subscriptionRestricted
    >
      <TeamBody context={context} />
    </AgencyGate>
  );
}

/** The team body. */
async function TeamBody({ context }: { context: Awaited<ReturnType<typeof getDashboardContext>> }) {
  const agency = context.agency;

  if (!agency) return null;

  const agencyId = agency.id;

  const members = await getTeamMembers(agencyId);

  const active = members.filter((member) => member.isActive);
  const managers = members.filter(
    (member) =>
      member.agencyRole === 'agency-owner' ||
      member.agencyRole === 'agency-admin' ||
      member.agencyRole === 'agency-manager',
  );

  const byRole = new Map<string, number>();

  for (const member of members) {
    byRole.set(member.agencyRole, (byRole.get(member.agencyRole) ?? 0) + 1);
  }

  return (
    <AppShell
      title="Team"
      subtitle={`${agency.name} · ${members.length} people`}
      userName={context.userName}
      userAvatarUrl={context.userAvatarUrl}
      agencyName={agency.name}
      permissions={context.permissions}
    >
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Team members"
            value={formatCount(members.length)}
            icon={Users}
            tone="emerald"
            footnote={`${active.length} active`}
          />

          <StatCard
            label="Managers"
            value={formatCount(managers.length)}
            icon={ShieldCheck}
            tone="gold"
            footnote="Owners, administrators and managers"
          />

          <StatCard
            label="Can publish listings"
            value={formatCount(members.filter((member) => member.canManageListings).length)}
            tone="green"
            footnote="Members with listing permissions"
          />

          <StatCard
            label="Can manage the team"
            value={formatCount(members.filter((member) => member.canManageTeam).length)}
            tone="ink"
            footnote="Members who can change roles"
          />
        </div>

        <DashboardCard
          title="Your team"
          eyebrow="Everyone"
          description="Search, sort, filter and export the list."
        >
          {members.length === 0 ? (
            <EmptyState
              icon={UserPlus}
              title="Nobody on the team yet"
              description="Invite your first agent so they can create listings and handle enquiries."
            />
          ) : (
            <TeamPanel members={members} />
          )}
        </DashboardCard>

        {byRole.size > 0 ? (
          <DashboardCard
            title="Roles in use"
            eyebrow="Structure"
            description="Who holds which role."
          >
            <ul className="flex flex-col divide-y divide-ink-100">
              {[...byRole.entries()]
                .sort((a, b) => b[1] - a[1])
                .map(([role, count]) => (
                  <li key={role} className="flex items-center justify-between py-2.5">
                    <Badge variant="neutral" size="sm">
                      {presentRole(role)}
                    </Badge>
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
