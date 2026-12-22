import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import type {
  GatewayPayment,
  PassPackage,
  PassPackageScope,
  PassPackageType,
} from '@webinfo-net/shared/catalogue';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Caption, SectionTitle, Text } from '@/components/ui/text';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { formatCurrency, formatDate } from '@/lib/format';
import {
  getAgencyPassManagement,
  saveAgencyPassPackage,
  setAgencyPassPackageState,
} from '@/lib/workspace';

import { WorkspaceScreen } from '@/features/workspace/workspace-screen';
import { useAgencyData } from '@/features/workspace/use-agency-data';

interface PassPackageDraft {
  name: string;
  packageType: PassPackageType;
  scope: PassPackageScope;
  description: string;
  price: string;
  credits: string;
  validityDays: string;
  participatingAgencyIds: string[];
  eligiblePropertyIds: string[];
  cancellationPolicy: string;
  reschedulingPolicy: string;
  refundPolicy: string;
  promoLabel: string;
  isActive: boolean;
  isPublished: boolean;
}

const EMPTY_DRAFT: PassPackageDraft = {
  name: '',
  packageType: 'three-property',
  scope: 'agency',
  description: '',
  price: '',
  credits: '3',
  validityDays: '60',
  participatingAgencyIds: [],
  eligiblePropertyIds: [],
  cancellationPolicy: '',
  reschedulingPolicy: '',
  refundPolicy: '',
  promoLabel: '',
  isActive: true,
  isPublished: false,
};

const PACKAGE_TYPES: Array<[PassPackageType, string]> = [
  ['three-property', '3 properties'],
  ['five-property', '5 properties'],
  ['ten-property', '10 properties'],
  ['custom', 'Custom'],
  ['promotional', 'Promotion'],
  ['agency', 'Agency'],
  ['platform-wide', 'Platform-wide'],
];
const PACKAGE_SCOPES: Array<[PassPackageScope, string]> = [
  ['agency', 'This agency'],
  ['participating', 'Selected agencies'],
  ['platform-wide', 'Platform-wide'],
];

/** Agency managers configure, publish and review their viewing pass sales. */
export default function WorkspaceViewingPassesScreen() {
  const data = useAgencyData(async (agencyId) => ({
    agencyId,
    ...(await getAgencyPassManagement(agencyId)),
  }));
  const [editing, setEditing] = useState<PassPackage | null>(null);
  const [draft, setDraft] = useState<PassPackageDraft>(EMPTY_DRAFT);
  const [agencySearch, setAgencySearch] = useState('');
  const [propertySearch, setPropertySearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const participatingAgencies = useMemo(
    () =>
      (data.data?.agencies ?? []).filter((agency) =>
        agency.name.toLowerCase().includes(agencySearch.toLowerCase()),
      ),
    [data.data?.agencies, agencySearch],
  );
  const eligibleProperties = useMemo(
    () =>
      (data.data?.properties ?? []).filter((property) =>
        property.title.toLowerCase().includes(propertySearch.toLowerCase()),
      ),
    [data.data?.properties, propertySearch],
  );

  const reset = () => {
    setEditing(null);
    setDraft(EMPTY_DRAFT);
    setAgencySearch('');
    setPropertySearch('');
  };

  const edit = (pkg: PassPackage) => {
    setEditing(pkg);
    setDraft({
      name: pkg.name,
      packageType: pkg.packageType,
      scope: pkg.scope,
      description: pkg.description ?? '',
      price: String(pkg.price),
      credits: String(pkg.credits),
      validityDays: String(pkg.validityDays),
      participatingAgencyIds: [...pkg.participatingAgencyIds],
      eligiblePropertyIds: [...pkg.eligiblePropertyIds],
      cancellationPolicy: pkg.cancellationPolicy ?? '',
      reschedulingPolicy: pkg.reschedulingPolicy ?? '',
      refundPolicy: pkg.refundPolicy ?? '',
      promoLabel: pkg.promoLabel ?? '',
      isActive: pkg.isActive,
      isPublished: pkg.isPublished,
    });
    setNotice(null);
  };

  const set = <K extends keyof PassPackageDraft>(key: K, value: PassPackageDraft[K]) =>
    setDraft((current) => {
      const next = { ...current, [key]: value };
      if (key === 'isPublished' && value === true) next.isActive = true;
      if (key === 'isActive' && value === false) next.isPublished = false;
      return next;
    });
  const toggle = (key: 'participatingAgencyIds' | 'eligiblePropertyIds', id: string) =>
    setDraft((current) => ({
      ...current,
      [key]: current[key].includes(id)
        ? current[key].filter((value) => value !== id)
        : [...current[key], id],
    }));

  const save = async () => {
    if (
      !data.data ||
      !draft.name.trim() ||
      Number(draft.price) <= 0 ||
      Number(draft.credits) < 1 ||
      Number(draft.validityDays) < 1
    ) {
      setNotice('Add a name, a price, credits and a validity period greater than zero.');
      return;
    }
    if (draft.scope === 'participating' && draft.participatingAgencyIds.length === 0) {
      setNotice('Select at least one participating agency.');
      return;
    }

    const input = Object.fromEntries(
      Object.entries({
        packageType: draft.packageType,
        scope: draft.scope,
        name: draft.name.trim(),
        description: draft.description.trim() || undefined,
        price: Number(draft.price),
        currency: 'UGX',
        credits: Number(draft.credits),
        validityDays: Number(draft.validityDays),
        participatingAgencyIds:
          draft.scope === 'participating' ? draft.participatingAgencyIds : undefined,
        eligiblePropertyIds: draft.eligiblePropertyIds.length
          ? draft.eligiblePropertyIds
          : undefined,
        cancellationPolicy: draft.cancellationPolicy.trim() || undefined,
        reschedulingPolicy: draft.reschedulingPolicy.trim() || undefined,
        refundPolicy: draft.refundPolicy.trim() || undefined,
        promoLabel: draft.promoLabel.trim() || undefined,
        isActive: draft.isActive,
        isPublished: draft.isPublished,
      }).filter(([, value]) => value !== undefined),
    );

    setBusy(true);
    setNotice(null);
    try {
      await saveAgencyPassPackage(data.data.agencyId, input, editing?.id);
      reset();
      data.reload();
      setNotice(editing ? 'Viewing pass updated.' : 'Viewing pass package created.');
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : 'The viewing pass could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  const toggleSale = async (pkg: PassPackage) => {
    setBusy(true);
    setNotice(null);
    try {
      await setAgencyPassPackageState(pkg.id, !pkg.isPublished);
      data.reload();
      setNotice(
        pkg.isPublished ? 'Package taken off sale.' : 'Package published to the catalogue.',
      );
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : 'The package state could not be changed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <WorkspaceScreen
      title="Viewing passes"
      subtitle="Manage your packages, catalogue availability and sales."
    >
      {data.loading ? <LoadingState label="Loading viewing pass packages…" /> : null}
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
          <View className="flex-row gap-2">
            <SummaryCard label="Packages" value={String(data.data.packages.length)} />
            <SummaryCard
              label="On sale"
              value={String(data.data.packages.filter((pkg) => pkg.isPublished).length)}
            />
          </View>

          <Card>
            <CardContent className="gap-3">
              <View className="flex-row items-center justify-between gap-2">
                <SectionTitle>Your packages</SectionTitle>
                <Button size="sm" variant="outline" onPress={reset}>
                  <Text className="text-xs font-semibold text-foreground">New package</Text>
                </Button>
              </View>
              {data.data.packages.length === 0 ? (
                <EmptyState
                  title="No packages yet"
                  description="Create a pass to start selling viewing credits."
                />
              ) : (
                data.data.packages.map((pkg) => (
                  <View key={pkg.id} className="gap-2 border-t border-border pt-3">
                    <View className="flex-row items-center gap-2">
                      <Text className="flex-1 text-sm font-semibold text-foreground">
                        {pkg.name}
                      </Text>
                      <Badge
                        tone={pkg.isPublished ? 'success' : pkg.isActive ? 'warning' : 'neutral'}
                      >
                        {pkg.isPublished ? 'On sale' : pkg.isActive ? 'Draft' : 'Retired'}
                      </Badge>
                    </View>
                    <Caption>
                      {pkg.credits} credits · {pkg.validityDays} days · {formatCurrency(pkg.price)}
                    </Caption>
                    <Caption>
                      {pkg.soldCount ?? 0} sold · {pkg.creditsSold ?? 0} credits sold
                    </Caption>
                    <View className="flex-row gap-2">
                      <Button size="sm" variant="outline" onPress={() => edit(pkg)}>
                        <Text className="text-xs font-medium text-foreground">Edit</Text>
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onPress={() => void toggleSale(pkg)}
                        disabled={busy}
                      >
                        <Text className="text-xs font-medium text-primary">
                          {pkg.isPublished ? 'Take off sale' : 'Publish'}
                        </Text>
                      </Button>
                    </View>
                  </View>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="gap-3">
              <SectionTitle>{editing ? 'Edit package' : 'Create a package'}</SectionTitle>
              <Input
                label="Package name"
                value={draft.name}
                onChangeText={(value) => set('name', value)}
                placeholder="Three property pass"
              />
              <Input
                label="Description"
                value={draft.description}
                onChangeText={(value) => set('description', value)}
                multiline
                numberOfLines={3}
                textAlignVertical="top"
              />
              <ChoiceGroup
                label="Package type"
                choices={PACKAGE_TYPES}
                value={draft.packageType}
                onChange={(value) => set('packageType', value as PassPackageType)}
              />
              <ChoiceGroup
                label="Who can use it"
                choices={PACKAGE_SCOPES}
                value={draft.scope}
                onChange={(value) => set('scope', value as PassPackageScope)}
              />
              <View className="flex-row gap-2">
                <Input
                  className="flex-1"
                  label="Price (UGX)"
                  keyboardType="numeric"
                  value={draft.price}
                  onChangeText={(value) => set('price', value)}
                />
                <Input
                  className="flex-1"
                  label="Viewing credits"
                  keyboardType="numeric"
                  value={draft.credits}
                  onChangeText={(value) => set('credits', value)}
                />
              </View>
              <Input
                label="Validity (days)"
                keyboardType="numeric"
                value={draft.validityDays}
                onChangeText={(value) => set('validityDays', value)}
              />
              <Input
                label="Promotion label"
                value={draft.promoLabel}
                onChangeText={(value) => set('promoLabel', value)}
                placeholder="Launch offer"
              />

              {draft.scope === 'participating' ? (
                <SelectionList
                  label="Participating agencies"
                  search={agencySearch}
                  setSearch={setAgencySearch}
                  options={participatingAgencies.map((agency) => ({
                    id: agency.id,
                    label: agency.name,
                    detail: agency.district,
                  }))}
                  selected={draft.participatingAgencyIds}
                  onToggle={(id) => toggle('participatingAgencyIds', id)}
                />
              ) : null}
              <SelectionList
                label="Eligible listings (optional)"
                search={propertySearch}
                setSearch={setPropertySearch}
                options={eligibleProperties.map((property) => ({
                  id: property.id,
                  label: property.title,
                  detail: property.status,
                }))}
                selected={draft.eligiblePropertyIds}
                onToggle={(id) => toggle('eligiblePropertyIds', id)}
                emptyLabel="No listings available."
              />
              <Input
                label="Cancellation policy"
                value={draft.cancellationPolicy}
                onChangeText={(value) => set('cancellationPolicy', value)}
                multiline
                numberOfLines={2}
                textAlignVertical="top"
              />
              <Input
                label="Rescheduling policy"
                value={draft.reschedulingPolicy}
                onChangeText={(value) => set('reschedulingPolicy', value)}
                multiline
                numberOfLines={2}
                textAlignVertical="top"
              />
              <Input
                label="Refund policy"
                value={draft.refundPolicy}
                onChangeText={(value) => set('refundPolicy', value)}
                multiline
                numberOfLines={2}
                textAlignVertical="top"
              />
              <View className="flex-row flex-wrap gap-2">
                <ChoiceChip
                  label="Active"
                  selected={draft.isActive}
                  onPress={() => set('isActive', !draft.isActive)}
                />
                <ChoiceChip
                  label="Published"
                  selected={draft.isPublished}
                  onPress={() => set('isPublished', !draft.isPublished)}
                />
              </View>
              {draft.scope === 'platform-wide' ? (
                <Caption>
                  Platform-wide packages require platform configuration permission. The server
                  checks this when saved.
                </Caption>
              ) : null}
              <Button onPress={() => void save()} disabled={busy}>
                <Text className="font-semibold text-primary-foreground">
                  {busy ? 'Saving…' : editing ? 'Save package' : 'Create package'}
                </Text>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="gap-2">
              <SectionTitle>Payments</SectionTitle>
              <Caption>Confirmed provider records for viewing pass purchases.</Caption>
              {data.data.payments.length === 0 ? (
                <EmptyState
                  title="No pass payments yet"
                  description="Sales will appear here after a customer purchases a pass."
                />
              ) : (
                data.data.payments
                  .slice(0, 20)
                  .map((payment) => <PaymentCard key={payment.id} payment={payment} />)
              )}
            </CardContent>
          </Card>
        </>
      ) : null}
    </WorkspaceScreen>
  );
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <Card className="flex-1">
      <CardContent className="gap-1">
        <Text className="font-display text-xl font-bold text-foreground">{value}</Text>
        <Caption>{label}</Caption>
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

function SelectionList({
  label,
  search,
  setSearch,
  options,
  selected,
  onToggle,
  emptyLabel = 'No matching options.',
}: {
  label: string;
  search: string;
  setSearch: (value: string) => void;
  options: Array<{ id: string; label: string; detail?: string }>;
  selected: string[];
  onToggle: (id: string) => void;
  emptyLabel?: string;
}) {
  return (
    <View className="gap-2">
      <Caption className="font-medium text-foreground">{label}</Caption>
      <Input value={search} onChangeText={setSearch} placeholder="Search" />
      <View className="gap-1">
        {options.length ? (
          options.slice(0, 24).map((option) => (
            <Pressable
              key={option.id}
              onPress={() => onToggle(option.id)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: selected.includes(option.id) }}
              className={
                selected.includes(option.id)
                  ? 'rounded-xl border border-primary/30 bg-accent px-3 py-2.5'
                  : 'rounded-xl border border-border bg-card px-3 py-2.5'
              }
            >
              <Text className="text-sm font-medium text-foreground">
                {selected.includes(option.id) ? '✓ ' : ''}
                {option.label}
              </Text>
              {option.detail ? <Caption>{option.detail}</Caption> : null}
            </Pressable>
          ))
        ) : (
          <Caption>{emptyLabel}</Caption>
        )}
        {options.length > 24 ? (
          <Caption>Showing the first 24 matches. Search to narrow the list.</Caption>
        ) : null}
      </View>
    </View>
  );
}

function PaymentCard({ payment }: { payment: GatewayPayment }) {
  const amount =
    payment.currency === 'USD'
      ? `USD ${payment.amount.toLocaleString('en-US')}`
      : formatCurrency(payment.amount);
  return (
    <View className="gap-1 border-t border-border pt-3">
      <View className="flex-row items-center gap-2">
        <Text className="flex-1 text-sm font-semibold text-foreground">{payment.reference}</Text>
        <Badge
          tone={
            payment.status === 'succeeded'
              ? 'success'
              : payment.status === 'failed'
                ? 'danger'
                : 'warning'
          }
        >
          {payment.status}
        </Badge>
      </View>
      <CardRow>
        <Caption>Amount</Caption>
        <Text className="text-sm font-semibold text-foreground">{amount}</Text>
      </CardRow>
      <CardRow>
        <Caption>Customer</Caption>
        <Text className="text-sm text-foreground">
          {payment.payerName ?? payment.payerPhone ?? 'Customer'}
        </Text>
      </CardRow>
      <CardRow>
        <Caption>Received</Caption>
        <Text className="text-sm text-foreground">{formatDate(payment.createdAt)}</Text>
      </CardRow>
    </View>
  );
}
