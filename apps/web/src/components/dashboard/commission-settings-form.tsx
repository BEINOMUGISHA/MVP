'use client';

import { Save } from 'lucide-react';
import * as React from 'react';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { saveCommissionSettings } from '@/lib/data/agency-client';
import type { CommissionSettings } from '@/lib/data/types';
import { formatPercent } from '@/lib/dashboard';

/**
 * The agency's commission rules.
 *
 * The agency rate is what the agency charges. The agent rate is the share of
 * that which goes to the agent. Keeping them as two numbers rather than one
 * split means an agency can raise its own rate without renegotiating every
 * agent's cut, and an agent's cut is always legible as a plain percentage.
 */
export interface CommissionSettingsFormProps {
  /** The rules as they stand. */
  settings: CommissionSettings;
}

export function CommissionSettingsForm({ settings }: CommissionSettingsFormProps) {
  const [agencyRate, setAgencyRate] = React.useState(String(settings.agencyRate));
  const [agentRate, setAgentRate] = React.useState(String(settings.agentRate));
  const [payoutDays, setPayoutDays] = React.useState(String(settings.payoutDays));
  const [appliesToSale, setAppliesToSale] = React.useState(settings.appliesToSale);
  const [appliesToRent, setAppliesToRent] = React.useState(settings.appliesToRent);
  const [appliesToLease, setAppliesToLease] = React.useState(settings.appliesToLease);
  const [referralEnabled, setReferralEnabled] = React.useState(settings.referralEnabled);
  const [referralRate, setReferralRate] = React.useState(String(settings.referralRate));

  const [state, setState] = React.useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [message, setMessage] = React.useState('');

  const agency = Number(agencyRate);
  const agent = Number(agentRate);

  /**
   * Whether the numbers as typed make sense.
   *
   * The agent's share can never be larger than the agency's own rate, and the
   * referral rate is only allowed to be set when a referral is switched on.
   */
  const valid =
    Number.isFinite(agency) &&
    agency >= 0 &&
    agency <= 100 &&
    Number.isFinite(agent) &&
    agent >= 0 &&
    agent <= agency &&
    Number.isFinite(Number(payoutDays)) &&
    Number(payoutDays) >= 0 &&
    Number(payoutDays) <= 365 &&
    (!referralEnabled || (Number.isFinite(Number(referralRate)) && Number(referralRate) > 0));

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!valid) return;

    setState('saving');
    setMessage('');

    try {
      const result = await saveCommissionSettings(settings.agencyId, {
        agencyRate: agency,
        agentRate: agent,
        payoutDays: Number(payoutDays),
        appliesToSale,
        appliesToRent,
        appliesToLease,
        referralEnabled,
        referralRate: referralEnabled ? Number(referralRate) : 0,
      });

      if (!result.ok) {
        setState('error');
        setMessage(result.error ?? 'We could not save your commission rules. Please try again.');

        return;
      }

      setState('saved');
      setMessage('Your commission rules have been saved.');
    } catch {
      setState('error');
      setMessage('We could not save your commission rules. Please try again.');
    }
  }

  return (
    <Card>
      <CardContent className="p-6">
        <form className="flex flex-col gap-6" onSubmit={handleSubmit}>
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <label htmlFor="agency-rate" className="text-[13px] font-semibold text-ink-900">
                Agency rate
              </label>
              <Input
                id="agency-rate"
                type="number"
                min={0}
                max={100}
                step={0.5}
                value={agencyRate}
                onChange={(event) => setAgencyRate(event.target.value)}
                suffix={<span className="text-ink-500">%</span>}
                invalid={!Number.isFinite(agency) || agency < 0 || agency > 100}
              />
              <p className="text-[12px] text-ink-500">
                What your agency charges on a completed deal.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="agent-rate" className="text-[13px] font-semibold text-ink-900">
                Agent rate
              </label>
              <Input
                id="agent-rate"
                type="number"
                min={0}
                max={100}
                step={0.5}
                value={agentRate}
                onChange={(event) => setAgentRate(event.target.value)}
                suffix={<span className="text-ink-500">%</span>}
                invalid={!Number.isFinite(agent) || agent < 0 || agent > agency}
              />
              <p className="text-[12px] text-ink-500">
                The share of the deal that goes to the agent.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-semibold text-ink-900">The rule applies to</span>
            <div className="flex flex-wrap gap-4">
              {[
                { label: 'Sales', value: appliesToSale, set: setAppliesToSale },
                { label: 'Rent', value: appliesToRent, set: setAppliesToRent },
                { label: 'Leases', value: appliesToLease, set: setAppliesToLease },
              ].map((option) => (
                <label
                  key={option.label}
                  className="flex items-center gap-2 text-[13px] text-ink-700"
                >
                  <input
                    type="checkbox"
                    checked={option.value}
                    onChange={(event) => option.set(event.target.checked)}
                    className="size-4 rounded border-ink-300 text-emerald-700 focus:ring-emerald-600/30"
                  />
                  {option.label}
                </label>
              ))}
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <label htmlFor="payout-days" className="text-[13px] font-semibold text-ink-900">
                Payout period
              </label>
              <Input
                id="payout-days"
                type="number"
                min={0}
                max={365}
                value={payoutDays}
                onChange={(event) => setPayoutDays(event.target.value)}
                suffix={<span className="text-ink-500">days</span>}
                invalid={
                  !Number.isFinite(Number(payoutDays)) ||
                  Number(payoutDays) < 0 ||
                  Number(payoutDays) > 365
                }
              />
              <p className="text-[12px] text-ink-500">
                How long a commission stays payable after it is approved.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="referral-rate" className="text-[13px] font-semibold text-ink-900">
                Referral rate
              </label>
              <Input
                id="referral-rate"
                type="number"
                min={0}
                max={100}
                step={0.5}
                value={referralRate}
                onChange={(event) => setReferralRate(event.target.value)}
                suffix={<span className="text-ink-500">%</span>}
                disabled={!referralEnabled}
                invalid={referralEnabled && !(Number(referralRate) > 0)}
              />
              <label className="flex items-center gap-2 text-[12px] text-ink-600">
                <input
                  type="checkbox"
                  checked={referralEnabled}
                  onChange={(event) => setReferralEnabled(event.target.checked)}
                  className="size-4 rounded border-ink-300 text-emerald-700 focus:ring-emerald-600/30"
                />
                Pay a referral cut on deals
              </label>
            </div>
          </div>

          {/* The rule, in words, so nobody has to do the arithmetic. */}
          <div className="rounded-xl bg-emerald-50 p-4">
            <p className="text-[13px] text-ink-700">
              On a deal worth <span className="font-semibold">UGX 10,000,000</span>, your agency
              earns{' '}
              <span className="font-semibold text-ink-900">
                UGX {Math.round((10_000_000 * agency) / 100).toLocaleString('en-UG')}
              </span>{' '}
              and the agent earns{' '}
              <span className="font-semibold text-ink-900">
                UGX {Math.round((10_000_000 * agent) / 100).toLocaleString('en-UG')}
              </span>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="primary" loading={state === 'saving'} disabled={!valid}>
              <Save aria-hidden />
              Save commission rules
            </Button>

            {message ? (
              <p
                className={
                  state === 'error'
                    ? 'text-[13px] font-medium text-danger'
                    : 'text-[13px] font-medium text-emerald-700'
                }
                role="status"
              >
                {message}
              </p>
            ) : null}

            {state === 'saved' ? (
              <span className="text-[12px] text-ink-400">
                Agent rate is {formatPercent(agent, 1)} of every deal.
              </span>
            ) : null}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
