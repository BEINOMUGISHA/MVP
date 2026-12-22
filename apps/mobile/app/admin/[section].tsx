import { Link, Redirect, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Screen } from '@/components/ui/screen';
import { ErrorState, LoadingState } from '@/components/ui/state';
import { Caption, SectionTitle, Text } from '@/components/ui/text';
import { useAsync } from '@/hooks/use-async';
import {
  applyMobilePlatformAdminAction,
  loadMobilePlatformAdminSection,
  type MobileAdminGroup,
  type MobileAdminRecord,
  type MobilePlatformAdminSection,
} from '@/lib/platform-admin';
import { useSession } from '@/providers/session-provider';

const SECTIONS: Record<MobilePlatformAdminSection, { title: string; subtitle: string }> = {
  agencies: { title: 'Agencies', subtitle: 'Review agency status, membership and activity.' },
  approvals: {
    title: 'Agency approvals',
    subtitle: 'Review the documents and decide on new agencies.',
  },
  analytics: {
    title: 'Platform analytics',
    subtitle: 'Track marketplace activity across the platform.',
  },
  agents: { title: 'Agent verification', subtitle: 'Review agent identity and agency membership.' },
  audit: { title: 'Audit log', subtitle: 'Review actions taken by platform staff.' },
  billing: { title: 'Billing', subtitle: 'Review platform invoices and subscription payments.' },
  commissions: {
    title: 'Commissions',
    subtitle: 'Review commission approvals, earnings and settlements.',
  },
  disputes: { title: 'Disputes', subtitle: 'Review cases and record the platform decision.' },
  fraud: { title: 'Fraud monitoring', subtitle: 'Triage activity that needs a human review.' },
  landlords: {
    title: 'Landlord verification',
    subtitle: 'Review landlord identity and ownership checks.',
  },
  listings: {
    title: 'Listing moderation',
    subtitle: 'Review listings before they appear in search.',
  },
  payments: { title: 'Payments', subtitle: 'Review marketplace payments and reconciliation.' },
  plans: { title: 'Plans', subtitle: 'Review the plans and allowances offered to agencies.' },
  refunds: { title: 'Refunds', subtitle: 'Review refund requests and record a decision.' },
  revenue: { title: 'Revenue', subtitle: 'Review verified platform revenue and payment totals.' },
  security: { title: 'Security posture', subtitle: 'Review live platform controls and findings.' },
  settings: {
    title: 'Platform settings',
    subtitle: 'Change platform behaviour with an audit note.',
  },
  subscriptions: {
    title: 'Subscriptions',
    subtitle: 'Review agency plans, billing cycles and renewals.',
  },
  trust: {
    title: 'Trust and verification',
    subtitle: 'Review reports, public reviews and duplicate listings.',
  },
  users: {
    title: 'Users and roles',
    subtitle: 'Review platform accounts, access and verification.',
  },
  'viewing-passes': {
    title: 'Viewing passes',
    subtitle: 'Review packages and sold viewing passes.',
  },
};

const SUPPORT_SECTIONS = new Set<MobilePlatformAdminSection>([
  'agencies',
  'agents',
  'audit',
  'landlords',
  'listings',
  'payments',
  'viewing-passes',
]);

const FILTERS: Partial<Record<MobilePlatformAdminSection, string[]>> = {
  agencies: ['all', 'active', 'inactive'],
  approvals: ['all', 'pending', 'approved', 'rejected'],
  agents: ['all', 'pending', 'verified', 'rejected'],
  disputes: ['all', 'open', 'under-review', 'resolved', 'rejected'],
  fraud: ['all', 'open', 'investigating', 'confirmed', 'dismissed'],
  landlords: ['all', 'pending', 'verified'],
  listings: ['all', 'pending', 'published', 'rejected'],
  payments: ['all', 'pending', 'verified', 'failed', 'refunded'],
  refunds: ['all', 'pending', 'completed', 'declined'],
  subscriptions: ['all', 'active', 'trialing', 'past-due', 'cancelled'],
  trust: ['all', 'open', 'investigating', 'resolved', 'dismissed'],
  users: ['all', 'active', 'suspended'],
};

const ACTION_LABELS: Record<string, string> = {
  approve: 'Approve',
  reject: 'Reject',
  activate: 'Turn on',
  deactivate: 'Turn off',
  verify: 'Verify',
  publish: 'Publish',
  suspend: 'Suspend',
  restore: 'Restore access',
  'change-role': 'Change role',
  complete: 'Complete refund',
  decline: 'Decline refund',
  investigate: 'Start review',
  resolve: 'Resolve case',
  dismiss: 'Dismiss',
  confirm: 'Confirm duplicate',
  update: 'Update setting',
};

type PendingAction = {
  group: MobileAdminGroup;
  row: MobileAdminRecord;
  key: string;
};

/** Mobile card based platform console, using the same guarded data and mutations as web. */
export function PlatformAdminSectionScreen({
  sectionOverride,
}: {
  sectionOverride?: MobilePlatformAdminSection;
} = {}) {
  const params = useLocalSearchParams<{ section?: string }>();
  const section = sectionOverride ?? (params.section as MobilePlatformAdminSection | undefined);
  const { user } = useSession();
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [note, setNote] = useState('');
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [messageIsError, setMessageIsError] = useState(false);

  const validSection = section && Object.hasOwn(SECTIONS, section) ? section : undefined;
  const isSupport = user?.role === 'platform-support-admin' || user?.role === 'platform-admin';
  const filtersKey = `${page}:${status}:${search}`;
  const query = useAsync(
    () =>
      validSection
        ? loadMobilePlatformAdminSection(validSection, {
            page,
            pageSize: 20,
            search: search || undefined,
            status: status === 'all' ? undefined : status,
            active: status === 'active' ? 'true' : status === 'inactive' ? 'false' : undefined,
          })
        : Promise.resolve([]),
    [validSection, filtersKey],
  );

  const groups = query.data ?? [];
  const total = groups.reduce(
    (largest, group) => Math.max(largest, group.total ?? group.rows.length),
    0,
  );
  const pageCount = groups.reduce((largest, group) => Math.max(largest, group.pageCount ?? 1), 1);

  const filters = useMemo(
    () => (validSection ? (FILTERS[validSection] ?? []) : []),
    [validSection],
  );
  if (!validSection) return <Redirect href="/admin" />;
  if (isSupport && !SUPPORT_SECTIONS.has(validSection)) return <Redirect href="/admin" />;

  const startAction = (group: MobileAdminGroup, row: MobileAdminRecord, key: string) => {
    setPending({ group, row, key });
    setNote('');
    setValue(
      key === 'change-role'
        ? String(row.role ?? '')
        : typeof row.value === 'boolean'
          ? ''
          : String(row.value ?? ''),
    );
    setMessage(null);
  };

  const confirmAction = async () => {
    if (!pending) return;
    if (pending.key === 'change-role' && !value.trim()) {
      setMessage('Enter the role to assign.');
      setMessageIsError(true);
      return;
    }
    if (pending.key === 'reject' && validSection === 'listings' && !note.trim()) {
      setMessage('Add a reason before rejecting the listing.');
      setMessageIsError(true);
      return;
    }
    if (pending.key === 'decline' && !note.trim()) {
      setMessage('Add a reason before declining the refund.');
      setMessageIsError(true);
      return;
    }

    setBusy(true);
    try {
      await applyMobilePlatformAdminAction({
        section: validSection,
        group: pending.group.key,
        row: pending.row,
        action: pending.key,
        note: note.trim() || undefined,
        value: value.trim() || undefined,
      });
      setPending(null);
      setMessage(`${ACTION_LABELS[pending.key] ?? 'Action'} saved.`);
      setMessageIsError(false);
      query.reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The change could not be saved.');
      setMessageIsError(true);
    } finally {
      setBusy(false);
    }
  };

  const info = SECTIONS[validSection];
  return (
    <Screen>
      <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4 pb-10">
        <View className="flex-row items-center justify-between">
          <View className="flex-1 gap-1 pr-3">
            <Caption className="font-semibold uppercase tracking-widest text-primary">
              {isSupport ? 'Platform support' : 'Platform administration'}
            </Caption>
            <Text className="font-display text-2xl font-extrabold tracking-tight text-foreground">
              {info.title}
            </Text>
            <Caption>{info.subtitle}</Caption>
          </View>
          <Link href="/admin" asChild>
            <Button variant="outline" size="sm">
              <Text className="font-medium text-foreground">Overview</Text>
            </Button>
          </Link>
        </View>

        <View className="flex-row gap-2">
          <Input
            className="flex-1"
            value={searchDraft}
            onChangeText={setSearchDraft}
            placeholder="Search this list"
            returnKeyType="search"
            onSubmitEditing={() => {
              setPage(1);
              setSearch(searchDraft.trim());
            }}
          />
          <Button
            variant="outline"
            onPress={() => {
              setPage(1);
              setSearch(searchDraft.trim());
            }}
          >
            <Text className="font-medium text-foreground">Search</Text>
          </Button>
        </View>

        {filters.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="gap-2"
          >
            {filters.map((filter) => (
              <Pressable
                key={filter}
                accessibilityRole="button"
                accessibilityState={{ selected: status === filter }}
                onPress={() => {
                  setStatus(filter);
                  setPage(1);
                }}
                className={
                  status === filter
                    ? 'rounded-full bg-primary px-3 py-2'
                    : 'rounded-full border border-border bg-card px-3 py-2'
                }
              >
                <Text
                  className={
                    status === filter
                      ? 'text-xs font-semibold text-white'
                      : 'text-xs font-medium text-foreground'
                  }
                >
                  {filter === 'all' ? 'All' : titleCase(filter)}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        {message ? (
          <Card
            className={
              messageIsError
                ? 'border-destructive/30 bg-destructive/5'
                : 'border-primary/20 bg-accent'
            }
          >
            <CardContent>
              <Text
                accessibilityRole="alert"
                className={
                  messageIsError
                    ? 'text-sm text-destructive'
                    : 'text-sm font-medium text-foreground'
                }
              >
                {message}
              </Text>
            </CardContent>
          </Card>
        ) : null}

        {query.loading ? (
          <LoadingState label={`Loading ${info.title.toLowerCase()}…`} />
        ) : query.error ? (
          <ErrorState message={query.error} onRetry={query.reload} />
        ) : groups.every((group) => group.rows.length === 0) ? (
          <Card>
            <CardContent className="gap-1">
              <SectionTitle>No records to show</SectionTitle>
              <Caption>
                Nothing matches the current filter. Refresh or choose another status.
              </Caption>
              <Button variant="outline" onPress={query.reload}>
                <Text className="font-medium text-foreground">Refresh</Text>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            {total > 0 ? <Caption>{total.toLocaleString('en-UG')} records</Caption> : null}
            {groups.map((group) => (
              <View key={group.key} className="gap-2">
                <View className="flex-row items-center justify-between">
                  <SectionTitle>{group.title}</SectionTitle>
                  {group.total !== undefined ? (
                    <Caption>{group.total.toLocaleString('en-UG')}</Caption>
                  ) : null}
                </View>
                {group.rows.length === 0 ? (
                  <Card>
                    <CardContent>
                      <Caption>No items in this section.</Caption>
                    </CardContent>
                  </Card>
                ) : (
                  group.rows.map((row, index) => (
                    <AdminRecordCard
                      key={String(row.id ?? row._id ?? row.key ?? `${group.key}-${index}`)}
                      section={validSection}
                      group={group}
                      row={row}
                      onAction={(key) => startAction(group, row, key)}
                    />
                  ))
                )}
              </View>
            ))}
            {pageCount > 1 ? (
              <View className="flex-row items-center justify-between gap-3">
                <Button
                  variant="outline"
                  disabled={page <= 1}
                  onPress={() => setPage((current) => Math.max(1, current - 1))}
                >
                  <Text className="font-medium text-foreground">Previous</Text>
                </Button>
                <Caption>
                  Page {page} of {pageCount}
                </Caption>
                <Button
                  variant="outline"
                  disabled={page >= pageCount}
                  onPress={() => setPage((current) => Math.min(pageCount, current + 1))}
                >
                  <Text className="font-medium text-foreground">Next</Text>
                </Button>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      <Modal
        visible={pending !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!busy) setPending(null);
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          className="flex-1 justify-end bg-black/40"
        >
          <View className="gap-4 rounded-t-3xl border border-border bg-background p-5 pb-8">
            <View className="flex-row items-center justify-between gap-3">
              <View className="flex-1 gap-1">
                <Caption>Platform action</Caption>
                <Text className="font-display text-xl font-bold text-foreground">
                  {pending ? (ACTION_LABELS[pending.key] ?? 'Confirm change') : 'Confirm change'}
                </Text>
              </View>
              <Button variant="ghost" disabled={busy} onPress={() => setPending(null)}>
                <Text className="font-medium text-foreground">Cancel</Text>
              </Button>
            </View>
            <Caption>
              {pending ? rowTitle(pending.row) : ''}. This decision is checked by the platform
              service and recorded in its audit trail.
            </Caption>
            {pending?.key === 'change-role' ||
            (pending && validSection === 'settings' && typeof pending.row.value !== 'boolean') ? (
              <Input
                label={pending?.key === 'change-role' ? 'New role' : 'New value'}
                value={value}
                onChangeText={setValue}
                placeholder={
                  pending?.key === 'change-role'
                    ? 'agent, landlord, tenant…'
                    : 'Enter the new value'
                }
                autoCapitalize="none"
              />
            ) : null}
            {pending?.key !== 'change-role' ? (
              <Input
                label="Reason or note"
                value={note}
                onChangeText={setNote}
                placeholder="Add context for the audit trail"
                multiline
              />
            ) : null}
            <Button disabled={busy} onPress={() => void confirmAction()}>
              <Text className="font-semibold text-primary-foreground">
                {busy
                  ? 'Saving…'
                  : `Confirm ${ACTION_LABELS[pending?.key ?? '']?.toLowerCase() ?? 'change'}`}
              </Text>
            </Button>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </Screen>
  );
}

export default function PlatformAdminSectionRoute() {
  return <PlatformAdminSectionScreen />;
}

function AdminRecordCard({
  section,
  group,
  row,
  onAction,
}: {
  section: MobilePlatformAdminSection;
  group: MobileAdminGroup;
  row: MobileAdminRecord;
  onAction: (key: string) => void;
}) {
  const actions = recordActions(section, group.key, row);
  const status = recordStatus(row);
  const fields = Object.entries(row)
    .filter(([key]) => !HIDDEN_FIELDS.has(key) && !key.toLowerCase().endsWith('url'))
    .filter(
      ([key, value]) => key !== 'label' && key !== 'value' && value !== undefined && value !== null,
    )
    .slice(0, 7);

  return (
    <Card>
      <CardContent className="gap-3">
        <View className="flex-row items-start justify-between gap-3">
          <View className="flex-1 gap-1">
            <Text className="text-base font-bold text-foreground">{rowTitle(row)}</Text>
            {rowSubtitle(row) ? <Caption>{rowSubtitle(row)}</Caption> : null}
          </View>
          {status ? (
            <View className="rounded-full bg-accent px-2.5 py-1">
              <Text className="text-[11px] font-semibold text-accent-foreground">{status}</Text>
            </View>
          ) : null}
        </View>
        {fields.length > 0 ? (
          <View className="gap-2 border-t border-border pt-2">
            {fields.map(([key, item]) => (
              <CardRow key={key}>
                <Caption className="flex-1">{titleCase(key)}</Caption>
                <Text
                  className="flex-1 text-right text-xs font-medium text-foreground"
                  numberOfLines={3}
                >
                  {formatValue(key, item)}
                </Text>
              </CardRow>
            ))}
          </View>
        ) : null}
        {actions.length > 0 ? (
          <View className="flex-row flex-wrap gap-2 border-t border-border pt-3">
            {actions.map((action) => (
              <Button
                key={action}
                variant={
                  action === 'reject' ||
                  action === 'decline' ||
                  action === 'suspend' ||
                  action === 'dismiss'
                    ? 'outline'
                    : 'default'
                }
                size="sm"
                onPress={() => onAction(action)}
              >
                <Text className="text-xs font-semibold text-primary-foreground">
                  {ACTION_LABELS[action] ?? titleCase(action)}
                </Text>
              </Button>
            ))}
          </View>
        ) : null}
      </CardContent>
    </Card>
  );
}

const HIDDEN_FIELDS = new Set([
  'id',
  '_id',
  'agencyId',
  'userId',
  'linkedUserId',
  'profileId',
  'token',
  'key',
]);

function recordActions(
  section: MobilePlatformAdminSection,
  group: string,
  row: MobileAdminRecord,
): string[] {
  const status = String(row.status ?? row.approvalStatus ?? row.kycStatus ?? '').toLowerCase();
  if (section === 'approvals' && status === 'pending') return ['approve', 'reject'];
  if (section === 'agencies') return [row.isActive === false ? 'activate' : 'deactivate'];
  if (section === 'agents' && row.isVerified !== true) return ['verify', 'reject'];
  if (section === 'landlords' && row.isVerified !== true) return ['verify', 'reject'];
  if (section === 'listings' && status !== 'published' && status !== 'rejected')
    return ['publish', 'reject'];
  if (section === 'users') return [row.isSuspended === true ? 'restore' : 'suspend', 'change-role'];
  if (section === 'viewing-passes' && group === 'packages')
    return [row.isActive === false ? 'activate' : 'deactivate'];
  if (section === 'refunds' && !['completed', 'declined', 'refunded'].includes(status))
    return ['complete', 'decline'];
  if (section === 'disputes' && !['resolved', 'rejected'].includes(status))
    return status === 'open' ? ['investigate', 'resolve'] : ['resolve'];
  if (section === 'fraud' && !['confirmed', 'dismissed', 'resolved'].includes(status))
    return ['investigate', 'dismiss'];
  if (section === 'trust' && group === 'reports' && !['resolved', 'dismissed'].includes(status))
    return ['investigate', 'resolve', 'dismiss'];
  if (section === 'trust' && group === 'reviews' && !['approved', 'rejected'].includes(status))
    return ['approve', 'reject'];
  if (section === 'trust' && group === 'duplicates' && !['confirmed', 'dismissed'].includes(status))
    return ['confirm', 'dismiss'];
  if (section === 'settings') return ['update'];
  return [];
}

function rowTitle(row: MobileAdminRecord): string {
  for (const key of [
    'title',
    'name',
    'agencyName',
    'fullName',
    'invoiceNumber',
    'planName',
    'summary',
    'subject',
    'label',
    'key',
  ]) {
    const value = row[key];
    if (typeof value === 'string' && value.trim()) return value;
  }
  return String(row.id ?? row._id ?? 'Platform record');
}

function rowSubtitle(row: MobileAdminRecord): string {
  const value = row.email ?? row.agencyName ?? row.planName ?? row.phone ?? row.propertyTitle;
  return typeof value === 'string' && value !== rowTitle(row) ? value : '';
}

function recordStatus(row: MobileAdminRecord): string {
  const value = row.status ?? row.approvalStatus ?? row.kycStatus ?? row.subscriptionStatus;
  if (typeof value === 'string' && value) return titleCase(value);
  if (row.isSuspended === true) return 'Suspended';
  if (typeof row.isActive === 'boolean') return row.isActive ? 'Active' : 'Inactive';
  if (typeof row.isVerified === 'boolean') return row.isVerified ? 'Verified' : 'Unverified';
  return '';
}

function formatValue(key: string, value: unknown): string {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) return value.slice(0, 3).map(String).join(', ');
  if (
    typeof value === 'number' &&
    /(At|Date|Until|period|created|updated)$/i.test(key) &&
    value > 1_000_000_000_000
  ) {
    return new Date(value).toLocaleDateString('en-UG');
  }
  if (typeof value === 'object' && value !== null) return JSON.stringify(value);
  return String(value);
}

function titleCase(value: string): string {
  return value
    .replaceAll('-', ' ')
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}
