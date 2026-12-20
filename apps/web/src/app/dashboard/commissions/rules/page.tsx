import { Plus, SlidersHorizontal } from 'lucide-react';
import type { Metadata } from 'next';

import { AgencyGate } from '@/components/dashboard/agency-gate';
import { CommissionRuleForm } from '@/components/dashboard/commission-rule-form';
import { DashboardCard } from '@/components/dashboard/stat-card';
import { AppShell } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/states';
import { getCommissionRules, getReferralPartners } from '@/lib/data/commission-repository';
import { getTeamMembers } from '@/lib/data/agency-repository';
import { getDashboardContext } from '@/lib/data/dashboard-context';

export const metadata: Metadata = {
  title: 'Commission rules — WEB INFO-NET',
  description: 'What a deal is worth, and who gets it.',
};

/**
 * Commission rules.
 *
 * This is the administrator's screen: the rules the agency works to, and the
 * editor that changes them.
 *
 * A rule answers two questions — how much a kind of deal is worth, and who
 * gets it — and the second is the one with sharp edges. The shares are
 * shares of one pot, so they cannot add up to more than a hundred, and a
 * share given to an agent or a partner has to name somebody. The editor
 * checks both as the reader types; the backend checks them again, because the
 * backend is what the rule depends on.
 *
 * A rule is never deleted. Switching one off keeps the figures that were
 * calculated under it explainable, which is the whole point of keeping the
 * rule beside the ledger.
 */
export default async function CommissionRulesPage() {
  const context = await getDashboardContext();

  return (
    <AgencyGate
      context={context}
      title="Commission rules"
      subtitle={context.agency?.name}
      requirePermission="commission:manage"
      subscriptionRestricted
    >
      <CommissionRulesBody context={context} />
    </AgencyGate>
  );
}

/** The commission rules body. */
async function CommissionRulesBody({
  context,
}: {
  context: Awaited<ReturnType<typeof getDashboardContext>>;
}) {
  const agency = context.agency;

  if (!agency) return null;

  const agencyId = agency.id;

  const [rules, partners, team] = await Promise.all([
    getCommissionRules(agencyId),
    getReferralPartners(agencyId),
    getTeamMembers(agencyId),
  ]);

  const agents = team.map((member) => ({ id: member.userId, name: member.fullName }));
  const partnerOptions = partners.map((partner) => ({ id: partner.id, name: partner.name }));

  return (
    <AppShell
      title="Commission rules"
      subtitle={agency.name}
      userName={context.userName}
      userAvatarUrl={context.userAvatarUrl}
      agencyName={agency.name}
      permissions={context.permissions}
    >
      <div className="flex flex-col gap-6">
        <DashboardCard
          title="Your rules"
          eyebrow="The agency's own"
          description="These apply to your agency. They override the platform's defaults."
          flush
        >
          {rules.agencyRules.length === 0 ? (
            <EmptyState
              icon={SlidersHorizontal}
              title="No rules of your own yet"
              description="Write one below, or work to the platform's default until you do."
            />
          ) : (
            <div className="flex flex-col divide-y divide-ink-100">
              {rules.agencyRules.map((rule) => (
                <div key={rule.id} className="flex flex-col gap-2 px-5 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-col gap-1">
                      <h3 className="font-display text-h5 font-bold text-ink-900">{rule.name}</h3>
                      <p className="text-[12px] text-ink-500">
                        {rule.transactionKind === 'purchase' ? 'Purchases' : 'Rentals'} ·{' '}
                        {rule.basis === 'fixed'
                          ? `${rule.fixedAmount?.toLocaleString('en-UG')} UGX fixed`
                          : `${rule.rate}% of the ${
                              rule.basis === 'percentage-of-rent' ? 'rent' : 'deal'
                            }`}
                      </p>
                    </div>

                    <Badge
                      size="sm"
                      variant={rule.isActive ? 'action' : 'neutral'}
                      dot={rule.isActive}
                    >
                      {rule.isActive ? 'In force' : 'Switched off'}
                    </Badge>
                  </div>

                  {rule.beneficiaries.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {rule.beneficiaries.map((beneficiary, index) => (
                        <Badge
                          key={`${beneficiary.beneficiaryType}-${index}`}
                          size="sm"
                          variant="neutral"
                        >
                          {beneficiary.beneficiaryType} ·{' '}
                          {beneficiary.shareType === 'fixed'
                            ? `${beneficiary.share.toLocaleString('en-UG')} UGX`
                            : `${beneficiary.share}%`}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </DashboardCard>

        <DashboardCard
          title="The platform's defaults"
          eyebrow="Applied when you have none"
          description="These apply to any kind of deal your agency has no rule of its own for."
          flush
        >
          {rules.platformRules.length === 0 ? (
            <EmptyState
              icon={SlidersHorizontal}
              title="No platform defaults"
              description="The platform has not set a default commission rule."
            />
          ) : (
            <div className="flex flex-col divide-y divide-ink-100">
              {rules.platformRules.map((rule) => (
                <div key={rule.id} className="flex flex-col gap-2 px-5 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-col gap-1">
                      <h3 className="font-display text-h5 font-bold text-ink-900">{rule.name}</h3>
                      <p className="text-[12px] text-ink-500">
                        {rule.transactionKind === 'purchase' ? 'Purchases' : 'Rentals'} ·{' '}
                        {rule.basis === 'fixed'
                          ? `${rule.fixedAmount?.toLocaleString('en-UG')} UGX fixed`
                          : `${rule.rate}% of the ${
                              rule.basis === 'percentage-of-rent' ? 'rent' : 'deal'
                            }`}
                      </p>
                    </div>

                    <Badge
                      size="sm"
                      variant={rule.isActive ? 'action' : 'neutral'}
                      dot={rule.isActive}
                    >
                      {rule.isActive ? 'In force' : 'Switched off'}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </DashboardCard>

        <DashboardCard
          title="Write a rule"
          eyebrow="New"
          description="Say what a deal is worth, then say who gets it."
        >
          <CommissionRuleForm agencyId={agencyId} agents={agents} partners={partnerOptions} />
        </DashboardCard>

        <DashboardCard
          title="Referral partners"
          eyebrow="Who brings the deals"
          description="A share can only be given to a partner who exists."
          flush
        >
          {partners.length === 0 ? (
            <EmptyState
              icon={Plus}
              title="No referral partners yet"
              description="Add the partners your agency works with so a share can be given to them."
            />
          ) : (
            <div className="flex flex-col divide-y divide-ink-100">
              {partners.map((partner) => (
                <div key={partner.id} className="flex items-center justify-between gap-3 px-5 py-4">
                  <div className="flex flex-col gap-0.5">
                    <span className="font-semibold text-ink-900">{partner.name}</span>
                    <span className="text-[12px] text-ink-500">
                      {partner.contactName ?? partner.email ?? 'No contact on file'}
                    </span>
                  </div>

                  <Badge size="sm" variant={partner.status === 'active' ? 'action' : 'neutral'}>
                    {partner.status}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </DashboardCard>
      </div>
    </AppShell>
  );
}
