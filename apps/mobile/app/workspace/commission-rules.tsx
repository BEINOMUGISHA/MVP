import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import type {
  CommissionBeneficiaryRecord,
  CommissionRuleRecord,
} from '@webinfo-net/shared/catalogue';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Caption, SectionTitle, Text } from '@/components/ui/text';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { formatCurrency } from '@/lib/format';
import {
  archiveAgencyCommissionRule,
  getCommissionBeneficiaries,
  getCommissionRules,
  saveAgencyCommissionRule,
} from '@/lib/workspace';

import { WorkspaceScreen } from '@/features/workspace/workspace-screen';
import { useAgencyData } from '@/features/workspace/use-agency-data';

type BeneficiaryType = CommissionBeneficiaryRecord['beneficiaryType'];
type ShareType = CommissionBeneficiaryRecord['shareType'];
type RuleBasis = CommissionRuleRecord['basis'];
type DealKind = CommissionRuleRecord['transactionKind'];

interface DraftShare {
  beneficiaryType: BeneficiaryType;
  shareType: ShareType;
  share: string;
  userId: string;
  partnerId: string;
}

const BENEFICIARY_TYPES: Array<{ value: BeneficiaryType; label: string }> = [
  { value: 'agency', label: 'Agency' },
  { value: 'platform', label: 'Platform' },
  { value: 'lead-agent', label: 'Lead agent' },
  { value: 'co-agent', label: 'Co-agent' },
  { value: 'referral-partner', label: 'Partner' },
];

/** Agency owners can review defaults, define mobile friendly rules and retire old ones. */
export default function WorkspaceCommissionRulesScreen() {
  const data = useAgencyData(async (agencyId) => {
    const [rules, beneficiaries] = await Promise.all([
      getCommissionRules(agencyId),
      getCommissionBeneficiaries(agencyId),
    ]);
    return { agencyId, ...rules, ...beneficiaries };
  });
  const [editing, setEditing] = useState<CommissionRuleRecord | null>(null);
  const [name, setName] = useState('');
  const [dealKind, setDealKind] = useState<DealKind>('purchase');
  const [basis, setBasis] = useState<RuleBasis>('percentage-of-deal');
  const [rate, setRate] = useState('5');
  const [fixedAmount, setFixedAmount] = useState('');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [payoutDays, setPayoutDays] = useState('30');
  const [priority, setPriority] = useState('0');
  const [shares, setShares] = useState<DraftShare[]>([
    {
      beneficiaryType: 'agency',
      shareType: 'percentage',
      share: '100',
      userId: '',
      partnerId: '',
    },
  ]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const reset = () => {
    setEditing(null);
    setName('');
    setDealKind('purchase');
    setBasis('percentage-of-deal');
    setRate('5');
    setFixedAmount('');
    setMinAmount('');
    setMaxAmount('');
    setPayoutDays('30');
    setPriority('0');
    setShares([
      {
        beneficiaryType: 'agency',
        shareType: 'percentage',
        share: '100',
        userId: '',
        partnerId: '',
      },
    ]);
    setNotice(null);
  };

  const editRule = (rule: CommissionRuleRecord) => {
    setEditing(rule);
    setName(rule.name);
    setDealKind(rule.transactionKind);
    setBasis(rule.basis);
    setRate(String(rule.rate));
    setFixedAmount(String(rule.fixedAmount ?? ''));
    setMinAmount(String(rule.minAmount ?? ''));
    setMaxAmount(String(rule.maxAmount ?? ''));
    setPayoutDays(String(rule.payoutDays));
    setPriority(String(rule.priority));
    setShares(
      rule.beneficiaries.map((share) => ({
        beneficiaryType: share.beneficiaryType,
        shareType: share.shareType,
        share: String(share.share),
        userId: share.userId ?? '',
        partnerId: share.partnerId ?? '',
      })),
    );
    setNotice(null);
  };

  const totalPercentage = shares.reduce(
    (total, share) =>
      share.shareType === 'percentage' ? total + (Number(share.share) || 0) : total,
    0,
  );

  const save = async () => {
    if (!data.data || !name.trim()) {
      setNotice('Add a name for this rule.');
      return;
    }
    if (totalPercentage > 100) {
      setNotice('Percentage shares cannot add up to more than 100%.');
      return;
    }
    if (shares.some((share) => share.beneficiaryType === 'referral-partner' && !share.partnerId)) {
      setNotice('Choose a referral partner for each partner share.');
      return;
    }

    setBusy(true);
    setNotice(null);
    try {
      const input = {
        name: name.trim(),
        transactionKind: dealKind,
        basis,
        rate: basis === 'fixed' ? 0 : Number(rate) || 0,
        fixedAmount: basis === 'fixed' ? Number(fixedAmount) || 0 : undefined,
        minAmount: minAmount ? Number(minAmount) : undefined,
        maxAmount: maxAmount ? Number(maxAmount) : undefined,
        payoutDays: Number(payoutDays) || 0,
        priority: Number(priority) || 0,
        isActive: editing?.isActive ?? true,
        effectiveFrom: editing?.effectiveFrom ?? Date.now(),
        beneficiaries: shares.map((share) => ({
          beneficiaryType: share.beneficiaryType,
          shareType: share.shareType,
          share: Number(share.share) || 0,
          userId: share.userId || undefined,
          partnerId: share.partnerId || undefined,
        })),
      } satisfies Omit<
        CommissionRuleRecord,
        'id' | 'scope' | 'agencyId' | 'createdAt' | 'updatedAt'
      >;

      await saveAgencyCommissionRule(data.data.agencyId, input, editing?.id);
      reset();
      setNotice(editing ? 'Commission rule updated.' : 'Commission rule created.');
      data.reload();
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : 'The rule could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  const archive = (rule: CommissionRuleRecord) => {
    Alert.alert('Retire commission rule?', `${rule.name} will stop applying to new deals.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Retire rule',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            setBusy(true);
            try {
              await archiveAgencyCommissionRule(rule.id);
              data.reload();
              setNotice('Commission rule retired.');
            } catch (cause) {
              setNotice(cause instanceof Error ? cause.message : 'The rule could not be retired.');
            } finally {
              setBusy(false);
            }
          })();
        },
      },
    ]);
  };

  return (
    <WorkspaceScreen
      title="Commission rules"
      subtitle="Set how each deal is calculated and shared."
    >
      {data.loading ? <LoadingState label="Loading commission rules…" /> : null}
      {data.error ? <ErrorState message={data.error} onRetry={data.reload} /> : null}
      {notice ? (
        <Card className="border-primary/20 bg-accent">
          <CardContent>
            <Caption>{notice}</Caption>
          </CardContent>
        </Card>
      ) : null}

      {data.data ? (
        <>
          <Card>
            <CardContent className="gap-3">
              <View className="flex-row items-center justify-between gap-2">
                <SectionTitle>Your rules</SectionTitle>
                <Button size="sm" variant="outline" onPress={reset}>
                  <Text className="text-xs font-semibold text-foreground">New rule</Text>
                </Button>
              </View>
              {data.data.agencyRules.length === 0 ? (
                <EmptyState
                  title="No agency rules yet"
                  description="Create a rule to define how commissions are calculated and shared."
                />
              ) : (
                data.data.agencyRules.map((rule) => (
                  <View key={rule.id} className="gap-2 border-t border-border pt-3">
                    <View className="flex-row items-center gap-2">
                      <Text className="flex-1 text-sm font-semibold text-foreground">
                        {rule.name}
                      </Text>
                      <Badge tone={rule.isActive ? 'success' : 'neutral'}>
                        {rule.isActive ? 'In force' : 'Retired'}
                      </Badge>
                    </View>
                    <Caption>
                      {rule.transactionKind === 'purchase' ? 'Purchase' : 'Rental'} ·{' '}
                      {rule.basis === 'fixed'
                        ? `${formatCurrency(rule.fixedAmount ?? 0)} fixed`
                        : `${rule.rate}% ${rule.basis === 'percentage-of-rent' ? 'of rent' : 'of deal'}`}
                    </Caption>
                    <Caption>
                      {rule.beneficiaries
                        .map(
                          (share) =>
                            `${share.beneficiaryType.replace('-', ' ')} ${share.share}${share.shareType === 'percentage' ? '%' : ''}`,
                        )
                        .join(' · ')}
                    </Caption>
                    <View className="flex-row gap-2">
                      {rule.isActive ? (
                        <Button size="sm" variant="outline" onPress={() => editRule(rule)}>
                          <Text className="text-xs font-medium text-foreground">Edit</Text>
                        </Button>
                      ) : null}
                      {rule.isActive ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          onPress={() => archive(rule)}
                          disabled={busy}
                        >
                          <Text className="text-xs font-medium text-destructive">Retire</Text>
                        </Button>
                      ) : null}
                    </View>
                  </View>
                ))
              )}
            </CardContent>
          </Card>

          <RuleFormCard
            editing={editing}
            name={name}
            setName={setName}
            dealKind={dealKind}
            setDealKind={setDealKind}
            basis={basis}
            setBasis={setBasis}
            rate={rate}
            setRate={setRate}
            fixedAmount={fixedAmount}
            setFixedAmount={setFixedAmount}
            minAmount={minAmount}
            setMinAmount={setMinAmount}
            maxAmount={maxAmount}
            setMaxAmount={setMaxAmount}
            payoutDays={payoutDays}
            setPayoutDays={setPayoutDays}
            priority={priority}
            setPriority={setPriority}
            shares={shares}
            setShares={setShares}
            agents={data.data.agents}
            partners={data.data.partners.filter((partner) => partner.status === 'active')}
            totalPercentage={totalPercentage}
            busy={busy}
            onSave={() => void save()}
          />

          <Card>
            <CardContent className="gap-2">
              <SectionTitle>Platform defaults</SectionTitle>
              <Caption>These apply when your agency has no matching rule.</Caption>
              {data.data.platformRules.length === 0 ? (
                <Caption>No platform defaults are configured.</Caption>
              ) : (
                data.data.platformRules.map((rule) => (
                  <CardRow key={rule.id}>
                    <View className="flex-1 gap-0.5">
                      <Text className="text-sm font-medium text-foreground">{rule.name}</Text>
                      <Caption>
                        {rule.transactionKind} ·{' '}
                        {rule.basis === 'fixed'
                          ? formatCurrency(rule.fixedAmount ?? 0)
                          : `${rule.rate}%`}
                      </Caption>
                    </View>
                    <Badge tone={rule.isActive ? 'success' : 'neutral'}>
                      {rule.isActive ? 'Active' : 'Off'}
                    </Badge>
                  </CardRow>
                ))
              )}
            </CardContent>
          </Card>
        </>
      ) : null}
    </WorkspaceScreen>
  );
}

function RuleFormCard(props: {
  editing: CommissionRuleRecord | null;
  name: string;
  setName: (value: string) => void;
  dealKind: DealKind;
  setDealKind: (value: DealKind) => void;
  basis: RuleBasis;
  setBasis: (value: RuleBasis) => void;
  rate: string;
  setRate: (value: string) => void;
  fixedAmount: string;
  setFixedAmount: (value: string) => void;
  minAmount: string;
  setMinAmount: (value: string) => void;
  maxAmount: string;
  setMaxAmount: (value: string) => void;
  payoutDays: string;
  setPayoutDays: (value: string) => void;
  priority: string;
  setPriority: (value: string) => void;
  shares: DraftShare[];
  setShares: (value: DraftShare[] | ((current: DraftShare[]) => DraftShare[])) => void;
  agents: Array<{ id: string; name: string }>;
  partners: Array<{ id: string; name: string }>;
  totalPercentage: number;
  busy: boolean;
  onSave: () => void;
}) {
  const updateShare = (index: number, patch: Partial<DraftShare>) =>
    props.setShares((current) =>
      current.map((share, position) => (position === index ? { ...share, ...patch } : share)),
    );
  return (
    <Card>
      <CardContent className="gap-3">
        <SectionTitle>{props.editing ? 'Edit rule' : 'Create a rule'}</SectionTitle>
        <Input
          label="Rule name"
          value={props.name}
          onChangeText={props.setName}
          placeholder="Standard purchase"
        />
        <ChoiceGroup
          label="Applies to"
          choices={[
            ['purchase', 'Purchase'],
            ['rental', 'Rental'],
          ]}
          value={props.dealKind}
          onChange={(value) => props.setDealKind(value as DealKind)}
        />
        <ChoiceGroup
          label="Calculation"
          choices={[
            ['percentage-of-deal', '% of deal'],
            ['percentage-of-rent', '% of rent'],
            ['fixed', 'Fixed amount'],
          ]}
          value={props.basis}
          onChange={(value) => props.setBasis(value as RuleBasis)}
        />
        {props.basis === 'fixed' ? (
          <Input
            label="Commission amount (UGX)"
            keyboardType="numeric"
            value={props.fixedAmount}
            onChangeText={props.setFixedAmount}
          />
        ) : (
          <Input
            label="Commission rate (%)"
            keyboardType="decimal-pad"
            value={props.rate}
            onChangeText={props.setRate}
          />
        )}
        <View className="flex-row gap-2">
          <Input
            className="flex-1"
            label="Minimum (UGX)"
            keyboardType="numeric"
            value={props.minAmount}
            onChangeText={props.setMinAmount}
          />
          <Input
            className="flex-1"
            label="Maximum (UGX)"
            keyboardType="numeric"
            value={props.maxAmount}
            onChangeText={props.setMaxAmount}
          />
        </View>
        <View className="flex-row gap-2">
          <Input
            className="flex-1"
            label="Payout days"
            keyboardType="numeric"
            value={props.payoutDays}
            onChangeText={props.setPayoutDays}
          />
          <Input
            className="flex-1"
            label="Priority"
            keyboardType="numeric"
            value={props.priority}
            onChangeText={props.setPriority}
          />
        </View>
        <View className="gap-2 border-t border-border pt-3">
          <View className="flex-row items-center justify-between">
            <SectionTitle>Who gets it</SectionTitle>
            <Badge tone={props.totalPercentage > 100 ? 'danger' : 'neutral'}>
              {props.totalPercentage}%
            </Badge>
          </View>
          {props.shares.map((share, index) => (
            <View
              key={`${index}-${share.beneficiaryType}`}
              className="gap-2 rounded-xl border border-border bg-secondary/30 p-3"
            >
              <View className="flex-row flex-wrap gap-1.5">
                {BENEFICIARY_TYPES.map((type) => (
                  <ChoiceChip
                    key={type.value}
                    label={type.label}
                    selected={share.beneficiaryType === type.value}
                    onPress={() => updateShare(index, { beneficiaryType: type.value })}
                  />
                ))}
              </View>
              <View className="flex-row gap-2">
                <ChoiceChip
                  label="Percent"
                  selected={share.shareType === 'percentage'}
                  onPress={() => updateShare(index, { shareType: 'percentage' })}
                />
                <ChoiceChip
                  label="Fixed"
                  selected={share.shareType === 'fixed'}
                  onPress={() => updateShare(index, { shareType: 'fixed' })}
                />
              </View>
              <Input
                label={share.shareType === 'percentage' ? 'Share (%)' : 'Share (UGX)'}
                keyboardType="decimal-pad"
                value={share.share}
                onChangeText={(value) => updateShare(index, { share: value })}
              />
              {share.beneficiaryType === 'lead-agent' || share.beneficiaryType === 'co-agent' ? (
                <View className="flex-row flex-wrap gap-1.5">
                  {props.agents.map((agent) => (
                    <ChoiceChip
                      key={agent.id}
                      label={agent.name}
                      selected={share.userId === agent.id}
                      onPress={() =>
                        updateShare(index, { userId: share.userId === agent.id ? '' : agent.id })
                      }
                    />
                  ))}
                </View>
              ) : null}
              {share.beneficiaryType === 'referral-partner' ? (
                <View className="flex-row flex-wrap gap-1.5">
                  {props.partners.map((partner) => (
                    <ChoiceChip
                      key={partner.id}
                      label={partner.name}
                      selected={share.partnerId === partner.id}
                      onPress={() => updateShare(index, { partnerId: partner.id })}
                    />
                  ))}
                </View>
              ) : null}
              {props.shares.length > 1 ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onPress={() =>
                    props.setShares((current) =>
                      current.filter((_, position) => position !== index),
                    )
                  }
                >
                  <Text className="text-xs font-medium text-destructive">Remove share</Text>
                </Button>
              ) : null}
            </View>
          ))}
          <Button
            size="sm"
            variant="outline"
            onPress={() =>
              props.setShares((current) => [
                ...current,
                {
                  beneficiaryType: 'agency',
                  shareType: 'percentage',
                  share: '0',
                  userId: '',
                  partnerId: '',
                },
              ])
            }
          >
            <Text className="text-xs font-semibold text-foreground">Add beneficiary</Text>
          </Button>
        </View>
        <Button onPress={props.onSave} disabled={props.busy || props.totalPercentage > 100}>
          <Text className="font-semibold text-primary-foreground">
            {props.busy ? 'Saving…' : props.editing ? 'Save rule' : 'Create rule'}
          </Text>
        </Button>
      </CardContent>
    </Card>
  );
}

function ChoiceGroup({
  label,
  choices,
  value,
  onChange,
}: {
  label: string;
  choices: Array<[string, string]>;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <View className="gap-1.5">
      <Caption className="font-medium text-foreground">{label}</Caption>
      <View className="flex-row flex-wrap gap-1.5">
        {choices.map(([choice, title]) => (
          <ChoiceChip
            key={choice}
            label={title}
            selected={value === choice}
            onPress={() => onChange(choice)}
          />
        ))}
      </View>
    </View>
  );
}

function ChoiceChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      className={
        selected
          ? 'min-h-10 rounded-full bg-primary px-3 py-2'
          : 'min-h-10 rounded-full border border-input bg-card px-3 py-2'
      }
    >
      <Text
        className={
          selected
            ? 'text-xs font-semibold text-primary-foreground'
            : 'text-xs font-medium text-foreground'
        }
      >
        {label}
      </Text>
    </Pressable>
  );
}
