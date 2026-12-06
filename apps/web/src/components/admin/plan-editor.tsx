'use client';

import { Archive, Check, Plus, Save, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import * as React from 'react';

import { CAPABILITY_CATALOGUE } from '@webinfo-net/business-logic';
import {
  PLAN_LIMIT_KEYS,
  type PlanCapability,
  type PlanLimitKey,
  type PlanLimits,
} from '@webinfo-net/shared';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

import { presentLimit } from '@/lib/subscription';
import type { PlanSummary } from '@/lib/data/subscription-repository';

/**
 * The plan editor.
 *
 * Everything about a plan is here: what it costs, how much of it there is, and
 * what it unlocks. Nothing is written into the code — an administrator changes
 * a price or an allowance and the enforcement, the pricing page and the
 * subscription screen all follow, because they all read the same row.
 */
export function PlanEditor({ plans }: { plans: PlanSummary[] }) {
  const router = useRouter();

  const [selectedId, setSelectedId] = React.useState<string>(plans[0]?.id ?? 'new');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState(false);

  const selected = plans.find((plan) => plan.id === selectedId);

  const [draft, setDraft] = React.useState(() => toDraft(plans[0]));
  const [features, setFeatures] = React.useState<string[]>(plans[0]?.features ?? []);
  const [newFeature, setNewFeature] = React.useState('');

  const choose = (id: string) => {
    setSelectedId(id);
    const plan = plans.find((entry) => entry.id === id);
    setDraft(toDraft(plan));
    setFeatures(plan?.features ?? []);
    setError(null);
    setSaved(false);
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    setSaved(false);

    try {
      const response = await fetch('/api/admin/subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: selected ? 'update-plan' : 'create-plan',
          planId: selected?.id,
          input: {
            code: draft.code,
            name: draft.name,
            description: draft.description,
            features,
            rank: draft.rank,
            isActive: draft.isActive,
            isPublic: draft.isPublic,
            monthlyPrice: draft.monthlyPrice,
            annualPrice: draft.annualPrice,
            currency: draft.currency,
            trialDays: draft.trialDays,
            gracePeriodDays: draft.gracePeriodDays,
            limits: draft.limits,
            capabilities: draft.capabilities,
          },
        }),
      });

      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        setError(payload.error ?? 'The plan could not be saved.');
        return;
      }

      setSaved(true);
      router.refresh();
    } catch {
      setError('The plan could not be saved. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const setLimit = (key: PlanLimitKey, value: string) => {
    setDraft((current) => ({
      ...current,
      limits: {
        ...current.limits,
        [key]: value === '' ? null : Number(value),
      } as PlanLimits,
    }));
  };

  const toggleCapability = (capability: PlanCapability) => {
    setDraft((current) => ({
      ...current,
      capabilities: current.capabilities.includes(capability)
        ? current.capabilities.filter((entry) => entry !== capability)
        : [...current.capabilities, capability],
    }));
  };

  const archive = async (archivePlan: boolean) => {
    if (!selected) return;

    setBusy(true);
    setError(null);

    try {
      const response = await fetch('/api/admin/subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'archive-plan', planId: selected.id, archive: archivePlan }),
      });

      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        setError(payload.error ?? 'The plan could not be saved.');
        return;
      }

      router.refresh();
    } catch {
      setError('The plan could not be saved. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[18rem_1fr]">
      <Card className="h-fit">
        <CardHeader eyebrow="Catalogue">
          <CardTitle>Plans</CardTitle>
        </CardHeader>

        <CardContent className="flex flex-col gap-2">
          {plans.map((plan) => (
            <button
              key={plan.id}
              type="button"
              onClick={() => choose(plan.id)}
              className={[
                'flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors',
                plan.id === selectedId
                  ? 'border-emerald-600/40 bg-emerald-50'
                  : 'border-ink-200/80 bg-white hover:bg-ink-50',
              ].join(' ')}
            >
              <span>
                <span className="block text-[13px] font-semibold text-ink-900">{plan.name}</span>
                <span className="block text-[12px] text-ink-500">
                  {plan.monthlyPrice.toLocaleString('en-UG')} {plan.currency} / month
                </span>
              </span>
              {!plan.isActive ? <Badge variant="neutral">Off sale</Badge> : null}
            </button>
          ))}

          <Button
            variant="outline"
            size="sm"
            className="mt-1"
            onClick={() => {
              setSelectedId('new');
              setDraft(toDraft(undefined));
              setFeatures([]);
              setError(null);
              setSaved(false);
            }}
          >
            <Plus className="size-4" aria-hidden />
            New plan
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader eyebrow={selected ? selected.code : 'New plan'}>
          <div className="flex items-start justify-between gap-3">
            <CardTitle>{selected ? `Edit ${selected.name}` : 'Create a plan'}</CardTitle>
            {selected ? (
              <Badge variant={selected.isActive ? 'soft' : 'neutral'}>
                {selected.isActive ? 'On sale' : 'Off sale'}
              </Badge>
            ) : null}
          </div>
          <p className="text-body-sm text-ink-500">
            A change applies to new subscriptions. The agencies already on this plan keep the
            allowances they were sold.
          </p>
        </CardHeader>

        <CardContent className="flex flex-col gap-6">
          {error ? (
            <p
              role="alert"
              className="rounded-xl bg-danger/10 px-4 py-3 text-[13px] font-medium text-danger"
            >
              {error}
            </p>
          ) : null}

          {saved ? (
            <p className="rounded-xl bg-emerald-50 px-4 py-3 text-[13px] font-medium text-emerald-900">
              Saved.
            </p>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Plan code" htmlFor="plan-code" hint="Used in URLs and on invoices.">
              <Input
                id="plan-code"
                value={draft.code}
                disabled={Boolean(selected)}
                onChange={(event) => setDraft({ ...draft, code: event.target.value })}
              />
            </Field>

            <Field label="Name" htmlFor="plan-name" required>
              <Input
                id="plan-name"
                value={draft.name}
                required
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
              />
            </Field>

            <div className="sm:col-span-2">
              <Field label="Description" htmlFor="plan-description">
                <Textarea
                  id="plan-description"
                  rows={2}
                  value={draft.description}
                  onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                />
              </Field>
            </div>

            <Field label="Monthly price" htmlFor="plan-monthly" required>
              <Input
                id="plan-monthly"
                type="number"
                min={0}
                value={draft.monthlyPrice}
                required
                onChange={(event) =>
                  setDraft({ ...draft, monthlyPrice: Number(event.target.value) })
                }
              />
            </Field>

            <Field label="Annual price" htmlFor="plan-annual" required>
              <Input
                id="plan-annual"
                type="number"
                min={0}
                value={draft.annualPrice}
                required
                onChange={(event) =>
                  setDraft({ ...draft, annualPrice: Number(event.target.value) })
                }
              />
            </Field>

            <Field label="Currency" htmlFor="plan-currency">
              <Select
                id="plan-currency"
                value={draft.currency}
                onChange={(event) => setDraft({ ...draft, currency: event.target.value })}
              >
                <option value="UGX">UGX</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
                <option value="KES">KES</option>
                <option value="TZS">TZS</option>
              </Select>
            </Field>

            <Field label="Rank" htmlFor="plan-rank" hint="Higher ranks are bigger plans.">
              <Input
                id="plan-rank"
                type="number"
                value={draft.rank}
                onChange={(event) => setDraft({ ...draft, rank: Number(event.target.value) })}
              />
            </Field>

            <Field label="Trial length (days)" htmlFor="plan-trial">
              <Input
                id="plan-trial"
                type="number"
                min={0}
                value={draft.trialDays}
                onChange={(event) => setDraft({ ...draft, trialDays: Number(event.target.value) })}
              />
            </Field>

            <Field
              label="Grace period (days)"
              htmlFor="plan-grace"
              hint="How long a lapsed agency stays read-only before it expires."
            >
              <Input
                id="plan-grace"
                type="number"
                min={0}
                value={draft.gracePeriodDays}
                onChange={(event) =>
                  setDraft({ ...draft, gracePeriodDays: Number(event.target.value) })
                }
              />
            </Field>

            <label className="flex items-center gap-2 text-[13px] font-medium text-ink-700">
              <input
                type="checkbox"
                checked={draft.isActive}
                onChange={(event) => setDraft({ ...draft, isActive: event.target.checked })}
              />
              On sale
            </label>

            <label className="flex items-center gap-2 text-[13px] font-medium text-ink-700">
              <input
                type="checkbox"
                checked={draft.isPublic}
                onChange={(event) => setDraft({ ...draft, isPublic: event.target.checked })}
              />
              Show on the pricing page
            </label>
          </div>

          <div>
            <p className="text-[13px] font-semibold tracking-[-0.005em] text-ink-800">
              Feature bullets
            </p>
            <p className="mt-1 text-[13px] text-ink-500">
              The short lines shown on the pricing page.
            </p>

            <ul className="mt-3 flex flex-col gap-2">
              {features.map((feature, index) => (
                <li key={`${feature}-${index}`} className="flex items-center gap-2">
                  <Input
                    value={feature}
                    aria-label={`Feature ${index + 1}`}
                    onChange={(event) => {
                      const next = [...features];
                      next[index] = event.target.value;
                      setFeatures(next);
                    }}
                  />
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove feature ${index + 1}`}
                    onClick={() => setFeatures(features.filter((_, i) => i !== index))}
                  >
                    <X className="size-4" aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>

            <div className="mt-3 flex items-center gap-2">
              <Input
                value={newFeature}
                placeholder="Add a feature bullet"
                aria-label="New feature bullet"
                onChange={(event) => setNewFeature(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return;
                  event.preventDefault();
                  if (!newFeature.trim()) return;
                  setFeatures([...features, newFeature.trim()]);
                  setNewFeature('');
                }}
              />
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (!newFeature.trim()) return;
                  setFeatures([...features, newFeature.trim()]);
                  setNewFeature('');
                }}
              >
                <Plus className="size-4" aria-hidden />
                Add
              </Button>
            </div>
          </div>

          <div>
            <p className="text-[13px] font-semibold tracking-[-0.005em] text-ink-800">Allowances</p>
            <p className="mt-1 text-[13px] text-ink-500">
              Leave a field empty for no limit. A limit of zero means the capability is not bought
              at all.
            </p>

            <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {PLAN_LIMIT_KEYS.map((key) => (
                <Field key={key} label={LIMIT_FIELD_LABELS[key]} htmlFor={`limit-${key}`}>
                  <Input
                    id={`limit-${key}`}
                    type="number"
                    min={0}
                    value={draft.limits[key] ?? ''}
                    placeholder="Unlimited"
                    onChange={(event) => setLimit(key, event.target.value)}
                  />
                </Field>
              ))}
            </div>
          </div>

          <div>
            <p className="text-[13px] font-semibold tracking-[-0.005em] text-ink-800">
              What this plan unlocks
            </p>
            <p className="mt-1 text-[13px] text-ink-500">
              Property management, listings and basic reports are in every plan.
            </p>

            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {CAPABILITY_CATALOGUE.map((entry) => {
                const checked = draft.capabilities.includes(entry.capability);

                return (
                  <label
                    key={entry.capability}
                    className={[
                      'flex items-start gap-3 rounded-lg border px-3 py-2.5 transition-colors',
                      checked
                        ? 'border-emerald-600/40 bg-emerald-50/60'
                        : 'border-ink-200/80 bg-white',
                    ].join(' ')}
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={checked}
                      onChange={() => toggleCapability(entry.capability)}
                    />
                    <span>
                      <span className="block text-[13px] font-semibold text-ink-900">
                        {entry.label}
                      </span>
                      <span className="block text-[12px] text-ink-500">{entry.description}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-ink-100 pt-4">
            <Button onClick={save} loading={busy} loadingText="Saving…">
              <Save className="size-4" aria-hidden />
              Save plan
            </Button>

            {selected ? (
              selected.isActive ? (
                <Button
                  variant="outline"
                  onClick={() => archive(true)}
                  disabled={busy}
                  loading={busy}
                  loadingText="Saving…"
                >
                  <Archive className="size-4" aria-hidden />
                  Take off sale
                </Button>
              ) : (
                <Button variant="outline" onClick={() => archive(false)} disabled={busy}>
                  <Check className="size-4" aria-hidden />
                  Put back on sale
                </Button>
              )
            ) : null}

            {selected ? (
              <p className="text-[13px] text-ink-500">
                Currently {presentLimit(selected.limits.maxProperties)} properties,{' '}
                {presentLimit(selected.limits.maxTeamMembers)} team members.
              </p>
            ) : null}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

/** The label of each allowance in the editor. */
const LIMIT_FIELD_LABELS: Record<PlanLimitKey, string> = {
  maxProperties: 'Properties',
  maxActiveListings: 'Published listings',
  maxTeamMembers: 'Team members',
  maxBranches: 'Branches',
  maxLandlords: 'Landlord records',
  maxViewingsPerMonth: 'Viewings a month',
  maxReportExportsPerMonth: 'Report exports a month',
};

/** The shape the editor works with. */
interface PlanDraft {
  code: string;
  name: string;
  description: string;
  rank: number;
  isActive: boolean;
  isPublic: boolean;
  monthlyPrice: number;
  annualPrice: number;
  currency: string;
  trialDays: number;
  gracePeriodDays: number;
  limits: PlanLimits;
  capabilities: PlanCapability[];
}

/** Turn a plan into the shape the editor edits. */
function toDraft(plan: PlanSummary | undefined): PlanDraft {
  return {
    code: plan?.code ?? '',
    name: plan?.name ?? '',
    description: plan?.description ?? '',
    rank: plan?.rank ?? 10,
    isActive: plan?.isActive ?? true,
    isPublic: plan?.isPublic ?? true,
    monthlyPrice: plan?.monthlyPrice ?? 0,
    annualPrice: plan?.annualPrice ?? 0,
    currency: plan?.currency ?? 'UGX',
    trialDays: plan?.trialDays ?? 0,
    gracePeriodDays: plan?.gracePeriodDays ?? 0,
    limits: plan?.limits ?? {
      maxProperties: null,
      maxActiveListings: null,
      maxTeamMembers: null,
      maxBranches: null,
      maxLandlords: null,
      maxViewingsPerMonth: null,
      maxReportExportsPerMonth: null,
    },
    capabilities: (plan?.capabilities ?? []) as PlanCapability[],
  };
}
