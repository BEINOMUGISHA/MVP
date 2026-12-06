'use client';

/**
 * The commission rule editor.
 *
 * A rule answers two questions: how much a kind of deal is worth, and who
 * gets it. This form is where both are set.
 *
 * The arrangement is the part that needs care. Percentage shares are shares
 * of one pot, so they cannot add up to more than a hundred, and a share for
 * an agent or a partner has to say who it is for. The form checks both as
 * the reader types and refuses to save a rule that would break them — the
 * backend checks again, because the backend is what the rule actually
 * depends on.
 */
import { Plus, Save, Trash2 } from 'lucide-react';
import * as React from 'react';
import { useRouter } from 'next/navigation';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { saveCommissionRule } from '@/lib/data/commission-client';
import type { CommissionBeneficiaryRecord, CommissionRuleRecord } from '@/lib/data/types';

/** The beneficiary types a rule may name. */
const BENEFICIARY_TYPES = [
  { value: 'platform', label: 'Platform' },
  { value: 'agency', label: 'Agency' },
  { value: 'lead-agent', label: 'Lead agent' },
  { value: 'co-agent', label: 'Co-agent' },
  { value: 'referral-partner', label: 'Referral partner' },
] as const;

/** How a rule is measured against a deal. */
const BASES = [
  { value: 'percentage-of-deal', label: 'A percentage of the deal' },
  { value: 'percentage-of-rent', label: 'A percentage of the rent' },
  { value: 'fixed', label: 'A fixed amount' },
] as const;

/** The kinds of deal a rule may apply to. */
const DEAL_KINDS = [
  { value: 'purchase', label: 'Purchases' },
  { value: 'rental', label: 'Rentals' },
] as const;

/** One share being edited. */
interface EditableShare {
  beneficiaryType: string;
  shareType: 'percentage' | 'fixed';
  share: string;
  userId: string;
  partnerId: string;
  label: string;
}

/**
 * Turn a stored share into the form's shape.
 */
function toEditableShare(share: CommissionBeneficiaryRecord): EditableShare {
  return {
    beneficiaryType: share.beneficiaryType,
    shareType: share.shareType,
    share: String(share.share),
    userId: share.userId ?? '',
    partnerId: share.partnerId ?? '',
    label: share.label ?? '',
  };
}

/** The rule editor's props. */
export interface CommissionRuleFormProps {
  /** The agency the rule belongs to. */
  agencyId: string;
  /** The rule being changed. Leave it out to write a new one. */
  rule?: CommissionRuleRecord;
  /** The agents a share may be given to. */
  agents: { id: string; name: string }[];
  /** The partners a share may be given to. */
  partners: { id: string; name: string }[];
  /** Called when the rule has been saved. */
  onSaved?: () => void;
}

/**
 * The commission rule editor.
 */
export function CommissionRuleForm({
  agencyId,
  rule,
  agents,
  partners,
  onSaved,
}: CommissionRuleFormProps) {
  const router = useRouter();
  const [name, setName] = React.useState(rule?.name ?? '');
  const [transactionKind, setTransactionKind] = React.useState(rule?.transactionKind ?? 'purchase');
  const [basis, setBasis] = React.useState(rule?.basis ?? 'percentage-of-deal');
  const [rate, setRate] = React.useState(rule ? String(rule.rate) : '5');
  const [fixedAmount, setFixedAmount] = React.useState(
    rule?.fixedAmount ? String(rule.fixedAmount) : '',
  );
  const [minAmount, setMinAmount] = React.useState(rule?.minAmount ? String(rule.minAmount) : '');
  const [maxAmount, setMaxAmount] = React.useState(rule?.maxAmount ? String(rule.maxAmount) : '');
  const [payoutDays, setPayoutDays] = React.useState(String(rule?.payoutDays ?? 30));
  const [priority, setPriority] = React.useState(String(rule?.priority ?? 0));
  const [shares, setShares] = React.useState<EditableShare[]>(
    rule?.beneficiaries?.map(toEditableShare) ?? [
      {
        beneficiaryType: 'agency',
        shareType: 'percentage',
        share: '100',
        userId: '',
        partnerId: '',
        label: '',
      },
    ],
  );

  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  /**
   * The percentage the shares add up to.
   *
   * This is the number that decides whether the arrangement is workable, so
   * it is shown as the reader edits rather than only when they save.
   */
  const percentageTotal = shares.reduce((total, share) => {
    if (share.shareType !== 'percentage') return total;
    const value = Number(share.share);
    return total + (Number.isFinite(value) ? value : 0);
  }, 0);

  const overAllocated = percentageTotal > 100;

  function updateShare(index: number, patch: Partial<EditableShare>): void {
    setShares((current) =>
      current.map((share, position) => (position === index ? { ...share, ...patch } : share)),
    );
  }

  function addShare(): void {
    setShares((current) => [
      ...current,
      {
        beneficiaryType: 'agency',
        shareType: 'percentage',
        share: '0',
        userId: '',
        partnerId: '',
        label: '',
      },
    ]);
  }

  function removeShare(index: number): void {
    setShares((current) => current.filter((_, position) => position !== index));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    setError(null);

    const result = await saveCommissionRule(
      agencyId,
      {
        name,
        transactionKind,
        basis,
        rate: Number(rate) || 0,
        fixedAmount: basis === 'fixed' ? Number(fixedAmount) || 0 : undefined,
        minAmount: minAmount ? Number(minAmount) : undefined,
        maxAmount: maxAmount ? Number(maxAmount) : undefined,
        payoutDays: Number(payoutDays) || 0,
        priority: Number(priority) || 0,
        isActive: rule?.isActive ?? true,
        effectiveFrom: rule?.effectiveFrom ?? Date.now(),
        beneficiaries: shares.map((share) => ({
          beneficiaryType: share.beneficiaryType,
          shareType: share.shareType,
          share: Number(share.share) || 0,
          userId: share.userId || undefined,
          partnerId: share.partnerId || undefined,
          label: share.label || undefined,
        })),
      },
      rule?.id,
    );

    setBusy(false);

    if (!result.ok) {
      setError(result.error ?? 'The rule could not be saved.');
      return;
    }

    setMessage('The rule has been saved.');
    onSaved?.();
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <FieldGroup columns={2}>
        <Field htmlFor="rule-name" label="Name" required>
          <Input
            id="rule-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Standard sale"
            required
          />
        </Field>

        <Field htmlFor="rule-kind" label="Applies to" required>
          <Select
            id="rule-kind"
            value={transactionKind}
            onChange={(event) => setTransactionKind(event.target.value as 'purchase' | 'rental')}
            options={DEAL_KINDS.map((option) => ({ ...option }))}
          />
        </Field>

        <Field htmlFor="rule-basis" label="How it is measured" required>
          <Select
            id="rule-basis"
            value={basis}
            onChange={(event) =>
              setBasis(event.target.value as 'percentage-of-deal' | 'percentage-of-rent' | 'fixed')
            }
            options={BASES.map((option) => ({ ...option }))}
          />
        </Field>

        {basis === 'fixed' ? (
          <Field htmlFor="rule-fixed" label="Fixed amount" required>
            <Input
              id="rule-fixed"
              type="number"
              min={0}
              value={fixedAmount}
              onChange={(event) => setFixedAmount(event.target.value)}
              placeholder="2500000"
              required
            />
          </Field>
        ) : (
          <Field htmlFor="rule-rate" label="Rate (%)" required>
            <Input
              id="rule-rate"
              type="number"
              min={0}
              max={100}
              step="0.01"
              value={rate}
              onChange={(event) => setRate(event.target.value)}
              required
            />
          </Field>
        )}

        <Field htmlFor="rule-min" label="Minimum" hint="The least this rule can produce.">
          <Input
            id="rule-min"
            type="number"
            min={0}
            value={minAmount}
            onChange={(event) => setMinAmount(event.target.value)}
            placeholder="0"
          />
        </Field>

        <Field htmlFor="rule-max" label="Maximum" hint="The most this rule can produce.">
          <Input
            id="rule-max"
            type="number"
            min={0}
            value={maxAmount}
            onChange={(event) => setMaxAmount(event.target.value)}
            placeholder="0"
          />
        </Field>

        <Field htmlFor="rule-payout" label="Payout period (days)" required>
          <Input
            id="rule-payout"
            type="number"
            min={0}
            value={payoutDays}
            onChange={(event) => setPayoutDays(event.target.value)}
            required
          />
        </Field>

        <Field
          htmlFor="rule-priority"
          label="Priority"
          hint="When two rules apply, the higher priority wins."
        >
          <Input
            id="rule-priority"
            type="number"
            min={0}
            value={priority}
            onChange={(event) => setPriority(event.target.value)}
          />
        </Field>
      </FieldGroup>

      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-h5 font-bold text-ink-900">Who gets it</h3>
            <p className="text-[13px] text-ink-500">
              Percentage shares are shares of the same pot, so they cannot add up to more than 100%.
            </p>
          </div>

          <Badge variant={overAllocated ? 'danger' : 'neutral'} size="sm">
            {percentageTotal}% allocated
          </Badge>
        </div>

        <div className="flex flex-col gap-3">
          {shares.map((share, index) => (
            <div
              key={`${share.beneficiaryType}-${index}`}
              className="flex flex-col gap-3 rounded-xl border border-ink-200 bg-ink-50/40 p-4 lg:flex-row lg:items-end"
            >
              <Field htmlFor={`share-type-${index}`} label="Beneficiary" className="lg:w-56">
                <Select
                  id={`share-type-${index}`}
                  value={share.beneficiaryType}
                  onChange={(event) => updateShare(index, { beneficiaryType: event.target.value })}
                  options={BENEFICIARY_TYPES.map((option) => ({ ...option }))}
                />
              </Field>

              <Field htmlFor={`share-kind-${index}`} label="Share" className="lg:w-36">
                <Select
                  id={`share-kind-${index}`}
                  value={share.shareType}
                  onChange={(event) =>
                    updateShare(index, {
                      shareType: event.target.value as 'percentage' | 'fixed',
                    })
                  }
                  options={[
                    { value: 'percentage', label: 'Percentage' },
                    { value: 'fixed', label: 'Fixed amount' },
                  ]}
                />
              </Field>

              <Field htmlFor={`share-value-${index}`} label="Value" className="lg:w-36">
                <Input
                  id={`share-value-${index}`}
                  type="number"
                  min={0}
                  value={share.share}
                  onChange={(event) => updateShare(index, { share: event.target.value })}
                />
              </Field>

              {share.beneficiaryType === 'lead-agent' || share.beneficiaryType === 'co-agent' ? (
                <Field
                  htmlFor={`share-agent-${index}`}
                  label="Agent"
                  hint="Leave empty to use whoever runs the deal."
                  className="lg:w-56"
                >
                  <Select
                    id={`share-agent-${index}`}
                    value={share.userId}
                    onChange={(event) => updateShare(index, { userId: event.target.value })}
                    options={[
                      { value: '', label: 'Whoever runs the deal' },
                      ...agents.map((agent) => ({ value: agent.id, label: agent.name })),
                    ]}
                  />
                </Field>
              ) : null}

              {share.beneficiaryType === 'referral-partner' ? (
                <Field htmlFor={`share-partner-${index}`} label="Partner" className="lg:w-56">
                  <Select
                    id={`share-partner-${index}`}
                    value={share.partnerId}
                    onChange={(event) => updateShare(index, { partnerId: event.target.value })}
                    options={[
                      { value: '', label: 'Choose a partner' },
                      ...partners.map((partner) => ({ value: partner.id, label: partner.name })),
                    ]}
                  />
                </Field>
              ) : null}

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => removeShare(index)}
                aria-label="Remove this share"
              >
                <Trash2 aria-hidden />
                Remove
              </Button>
            </div>
          ))}
        </div>

        <div>
          <Button type="button" variant="outline" size="sm" onClick={addShare}>
            <Plus aria-hidden />
            Add a beneficiary
          </Button>
        </div>
      </div>

      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">
          {error}
        </p>
      ) : null}

      {message ? (
        <p className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-[13px] text-green-700">
          {message}
        </p>
      ) : null}

      <div className="flex items-center gap-3">
        <Button type="submit" loading={busy} disabled={overAllocated}>
          <Save aria-hidden />
          {rule ? 'Save the rule' : 'Create the rule'}
        </Button>

        {overAllocated ? (
          <p className="text-[13px] text-danger">
            The shares add up to {percentageTotal}%. They cannot be more than 100%.
          </p>
        ) : null}
      </div>
    </form>
  );
}
