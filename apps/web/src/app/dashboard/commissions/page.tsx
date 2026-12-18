import { HandCoins, Percent, ReceiptText, ShieldCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { AgencyGate } from '@/components/dashboard/agency-gate';
import {
  BeneficiaryStatementPanel,
  CommissionLedgerPanel,
  CommissionTotalsGrid,
  SettlementPanel,
} from '@/components/dashboard/commission-panels';
import { DashboardCard, StatCard } from '@/components/dashboard/stat-card';
import { AppShell } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/states';
import {
  getBeneficiaryStatement,
  getCommissionDashboard,
  getCommissionLedger,
  getSettlements,
} from '@/lib/data/commission-repository';
import { getDashboardContext } from '@/lib/data/dashboard-context';

export const metadata: Metadata = {
  title: 'Commissions — WEB INFO-NET',
  description: 'The commission ledger, the approvals waiting and the settlements that pay them.',
};

/**
 * Commissions.
 *
 * This is the financial side of an agency's money: what has been earned, what
 * is still owed and what has been paid. It is a ledger rather than a report
 * because every figure on it is worked out from the records themselves — the
 * totals are read off the same rows the table below shows, so the two can
 * never disagree.
 *
 * The settlements sit at the bottom because they are the last step: a
 * commission becomes money only when an authorised statement says it was
 * paid.
 */
export default async function CommissionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const context = await getDashboardContext();
  const params = await searchParams;

  return (
    <AgencyGate
      context={context}
      title="Commissions"
      subtitle={context.agency?.name}
      requirePermission="commission:manage"
    >
      <CommissionsBody context={context} params={params} />
    </AgencyGate>
  );
}

/** Read one search parameter as a string. */
function param(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** The commissions body. */
async function CommissionsBody({
  context,
  params,
}: {
  context: Awaited<ReturnType<typeof getDashboardContext>>;
  params: Record<string, string | string[] | undefined>;
}) {
  const agency = context.agency;

  if (!agency) return null;

  const agencyId = agency.id;

  const [dashboard, ledger, settlements] = await Promise.all([
    getCommissionDashboard(agencyId),
    getCommissionLedger(agencyId),
    getSettlements(agencyId),
  ]);

  const totals = dashboard?.totals;

  // The beneficiaries are whoever the ledger already names — an agent, a
  // co-agent or a referral partner — so the picker cannot offer somebody
  // who has never earned anything.
  const beneficiaries = new Map<string, { key: string; type: string; id: string; label: string }>();

  for (const record of ledger) {
    const id = record.agentId ?? record.partnerId;

    if (!id) continue;

    const key = `${record.beneficiaryType}:${id}`;

    if (beneficiaries.has(key)) continue;

    beneficiaries.set(key, {
      key,
      type: record.beneficiaryType,
      id,
      label: record.agentName ?? record.partnerName ?? record.beneficiaryLabel ?? id,
    });
  }

  const chosenType = param(params.beneficiary);
  const chosenId = param(params.beneficiaryId);
  const chosen = [...beneficiaries.values()].find(
    (beneficiary) => beneficiary.type === chosenType && beneficiary.id === chosenId,
  );

  const statement = chosen
    ? await getBeneficiaryStatement(agencyId, {
        beneficiaryType: chosen.type,
        agentId: chosen.type === 'referral-partner' ? undefined : chosen.id,
        partnerId: chosen.type === 'referral-partner' ? chosen.id : undefined,
      })
    : null;

  return (
    <AppShell
      title="Commissions"
      subtitle={`${agency.name} · ${totals?.count ?? ledger.length} on the ledger`}
      userName={context.userName}
      userAvatarUrl={context.userAvatarUrl}
      agencyName={agency.name}
      permissions={context.permissions}
    >
      <div className="flex flex-col gap-6">
        {totals ? (
          <CommissionTotalsGrid totals={totals} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Earned" value="—" icon={Percent} tone="ink" />
            <StatCard label="Outstanding" value="—" icon={HandCoins} tone="ink" />
            <StatCard label="Settled" value="—" icon={ShieldCheck} tone="ink" />
            <StatCard label="Reversed" value="—" icon={ReceiptText} tone="ink" />
          </div>
        )}

        {dashboard && dashboard.awaitingApproval.count > 0 ? (
          <DashboardCard
            title="Waiting for a decision"
            eyebrow="Approvals"
            description="A calculated commission is not owed money until somebody approves it."
            flush
          >
            <div className="px-5 pb-5">
              <p className="text-[13px] text-ink-600">
                {dashboard.awaitingApproval.count} commission
                {dashboard.awaitingApproval.count === 1 ? '' : 's'} worth{' '}
                <span className="font-semibold tabular-nums text-ink-900">
                  {dashboard.awaitingApproval.amount.toLocaleString('en-UG')} UGX
                </span>{' '}
                {dashboard.awaitingApproval.count === 1 ? 'is' : 'are'} waiting to be approved.
              </p>
            </div>
          </DashboardCard>
        ) : null}

        <DashboardCard
          title="Commission ledger"
          eyebrow="Every deal"
          description="Search, sort, filter and export the ledger. A commission is worked out when a deal is completed."
          action={
            <Button asChild variant="outline" size="sm">
              <Link href="/dashboard/commissions/rules">Commission rules</Link>
            </Button>
          }
          flush
        >
          {ledger.length === 0 ? (
            <EmptyState
              icon={Percent}
              title="No commissions yet"
              description="When a deal is completed, the commission is worked out and appears here awaiting approval."
            />
          ) : (
            <CommissionLedgerPanel agencyId={agencyId} records={ledger} />
          )}
        </DashboardCard>

        <DashboardCard
          title="A beneficiary's statement"
          eyebrow="What each one is owed"
          description="The view an agent, a co-agent or a referral partner sees: what they have earned, what is waiting for approval and what has been settled."
          flush
        >
          <div className="flex flex-col gap-5 px-5 pb-5">
            {beneficiaries.size === 0 ? (
              <EmptyState
                icon={Percent}
                title="No beneficiaries yet"
                description="Agents, co-agents and referral partners appear here once they have earned a commission."
              />
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  {[...beneficiaries.values()].map((beneficiary) => {
                    const active = beneficiary.type === chosenType && beneficiary.id === chosenId;

                    return (
                      <Button
                        key={beneficiary.key}
                        asChild
                        size="sm"
                        variant={active ? 'primary' : 'outline'}
                      >
                        <Link
                          href={`/dashboard/commissions?beneficiary=${encodeURIComponent(
                            beneficiary.type,
                          )}&beneficiaryId=${encodeURIComponent(beneficiary.id)}`}
                        >
                          {beneficiary.label}
                        </Link>
                      </Button>
                    );
                  })}
                </div>

                {statement ? (
                  <BeneficiaryStatementPanel statement={statement} />
                ) : (
                  <p className="text-[13px] text-ink-500">
                    Choose a beneficiary to see what they are owed.
                  </p>
                )}
              </>
            )}
          </div>
        </DashboardCard>

        <DashboardCard
          title="Settlement statements"
          eyebrow="Paying out"
          description="A commission is settled only when an authorised statement says the money was paid."
          flush
        >
          <div className="px-5 pb-5">
            <SettlementPanel agencyId={agencyId} settlements={settlements} />
          </div>
        </DashboardCard>
      </div>
    </AppShell>
  );
}
