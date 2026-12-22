import { Link } from 'expo-router';
import { Image } from 'expo-image';
import { Linking, ScrollView, View } from 'react-native';
import { useState } from 'react';

import kampalaPortfolio from '../../assets/kampala-portfolio.jpg';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { ErrorState, LoadingState } from '@/components/ui/state';
import { Caption, SectionTitle, Text } from '@/components/ui/text';
import { Stat, StatRow } from '@/components/ui/layout';
import { useAsync } from '@/hooks/use-async';
import { formatCurrency } from '@/lib/format';
import { getMobilePlatformOverview, platformAdminWebUrl } from '@/lib/platform-admin';
import { useSession } from '@/providers/session-provider';

const SUPPORT_TOOLS = [
  { label: 'Agencies', path: '/admin/agencies' },
  { label: 'Listings', path: '/admin/listings' },
  { label: 'Agents', path: '/admin/agents' },
  { label: 'Landlords', path: '/admin/landlords' },
  { label: 'Viewing passes', path: '/admin/viewing-passes' },
  { label: 'Audit log', path: '/admin/audit' },
];

const SUPER_ADMIN_TOOLS = [
  { label: 'Agency approvals', path: '/admin/approvals' },
  { label: 'Subscriptions', path: '/admin/subscriptions' },
  { label: 'Plans', path: '/admin/plans' },
  { label: 'Billing', path: '/admin/billing' },
  { label: 'Refunds', path: '/admin/refunds' },
  { label: 'Disputes', path: '/admin/disputes' },
  { label: 'Users and roles', path: '/admin/users' },
  { label: 'Trust and verification', path: '/admin/trust' },
  { label: 'Fraud', path: '/admin/fraud' },
  { label: 'Security', path: '/admin/security' },
  { label: 'Platform settings', path: '/admin/settings' },
];

/** Platform overview for administrators using the native app. */
export default function AdminOverviewScreen() {
  const { user } = useSession();
  const data = useAsync(() => getMobilePlatformOverview(), []);
  const [openError, setOpenError] = useState<string | null>(null);
  const isSuperAdmin = user?.role === 'platform-super-admin';
  const tools = isSuperAdmin ? [...SUPPORT_TOOLS, ...SUPER_ADMIN_TOOLS] : SUPPORT_TOOLS;

  const openWebAdmin = async (path: string) => {
    setOpenError(null);
    try {
      await Linking.openURL(platformAdminWebUrl(path));
    } catch {
      setOpenError('Could not open the web console. Check your connection and try again.');
    }
  };

  if (data.loading) {
    return (
      <Screen>
        <LoadingState label="Loading platform overview…" />
      </Screen>
    );
  }

  if (data.error || !data.data) {
    return (
      <Screen>
        <ErrorState
          message={data.error ?? 'The platform overview could not be loaded.'}
          onRetry={data.reload}
        />
      </Screen>
    );
  }

  const { overview, metrics } = data.data;
  const queues: Array<{
    label: string;
    value: number;
    path: string;
    superAdminOnly?: boolean;
  }> = [
    {
      label: 'Agencies to approve',
      value: overview.queues.pendingApprovals,
      path: '/admin/approvals',
      superAdminOnly: true,
    },
    {
      label: 'Listings to review',
      value: overview.queues.pendingListings,
      path: '/admin/listings',
    },
    {
      label: 'Payments to reconcile',
      value: overview.queues.unreconciledPayments,
      path: '/admin/payments',
    },
    {
      label: 'Refunds waiting',
      value: overview.queues.pendingRefunds,
      path: '/admin/refunds',
      superAdminOnly: true,
    },
    {
      label: 'Open disputes',
      value: overview.queues.openDisputes,
      path: '/admin/disputes',
      superAdminOnly: true,
    },
    {
      label: 'Fraud signals',
      value: overview.queues.openFraudSignals,
      path: '/admin/fraud',
      superAdminOnly: true,
    },
  ].filter((queue) => !queue.superAdminOnly || isSuperAdmin);
  const waitingCount = queues.reduce((total, queue) => total + queue.value, 0);
  const priorityQueue = queues.find((queue) => queue.value > 0);

  return (
    <Screen>
      <ScrollView className="flex-1" contentContainerClassName="gap-5 p-4 pb-10">
        <View className="relative overflow-hidden rounded-[24px] bg-[#102b25]">
          <Image
            source={kampalaPortfolio}
            contentFit="cover"
            cachePolicy="memory-disk"
            accessibilityLabel="Homes and apartments in Uganda"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
          />
          <View className="absolute inset-0 bg-[#102b25]/85" />
          <View className="relative gap-4 p-5">
            <View className="gap-1">
              <Caption className="font-semibold uppercase tracking-widest text-emerald-100/75">
                Platform operations · Uganda
              </Caption>
              <Text className="font-display text-[27px] leading-8 font-extrabold tracking-tight text-white">
                Good to see you, {user?.fullName.trim().split(/\s+/)[0] || 'Administrator'}.
              </Text>
              <Caption className="leading-5 text-emerald-50/80">
                Here is the review work waiting across the marketplace.
              </Caption>
            </View>
            <View className="flex-row items-end justify-between gap-3 border-t border-white/15 pt-4">
              <View className="gap-1">
                <Caption className="font-semibold uppercase tracking-wider text-emerald-100/70">
                  Items needing attention
                </Caption>
                <Text className="font-display text-3xl font-extrabold tabular-nums text-white">
                  {waitingCount.toLocaleString('en-UG')}
                </Text>
              </View>
              {priorityQueue?.path === '/admin/payments' ? (
                <Link href="/admin/payments" asChild>
                  <Button size="sm" variant="gold">
                    <Text className="font-semibold text-emerald-950">Open receipt checks</Text>
                  </Button>
                </Link>
              ) : priorityQueue ? (
                <Button
                  size="sm"
                  variant="gold"
                  onPress={() => void openWebAdmin(priorityQueue.path)}
                >
                  <Text className="font-semibold text-emerald-950">Open next queue</Text>
                </Button>
              ) : null}
            </View>
          </View>
        </View>

        <StatRow>
          <Stat>
            <Text className="text-xl font-bold text-foreground">
              {overview.counts.agencies.toLocaleString('en-UG')}
            </Text>
            <Caption>Agencies</Caption>
          </Stat>
          <Stat>
            <Text className="text-xl font-bold text-foreground">
              {overview.counts.activeAgencies.toLocaleString('en-UG')}
            </Text>
            <Caption>Active and verified</Caption>
          </Stat>
        </StatRow>

        <StatRow>
          <Stat>
            <Text className="text-xl font-bold text-foreground">
              {overview.counts.users.toLocaleString('en-UG')}
            </Text>
            <Caption>People</Caption>
          </Stat>
          <Stat>
            <Text className="text-xl font-bold text-foreground">
              {overview.counts.publishedListings.toLocaleString('en-UG')}
            </Text>
            <Caption>Published listings</Caption>
          </Stat>
        </StatRow>

        <Card>
          <CardContent className="gap-1">
            <SectionTitle>Platform revenue</SectionTitle>
            <Text className="text-2xl font-bold text-primary">
              {formatCurrency(metrics.platformRevenue)}
            </Text>
            <CardRow>
              <Caption>Subscriptions</Caption>
              <Text className="text-sm text-foreground">
                {formatCurrency(metrics.subscriptionRevenue)}
              </Text>
            </CardRow>
            <CardRow>
              <Caption>Viewing passes</Caption>
              <Text className="text-sm text-foreground">
                {formatCurrency(metrics.viewingPassRevenue)}
              </Text>
            </CardRow>
            <Caption>Counted from provider-confirmed live payments.</Caption>
          </CardContent>
        </Card>

        <View className="gap-2">
          <SectionTitle>Needs attention</SectionTitle>
          {queues.map((queue) => (
            <Card key={queue.label}>
              <CardContent className="flex-row items-center gap-3 py-3">
                <View className="flex-1 gap-0.5">
                  <Text className="text-sm font-semibold text-foreground">{queue.label}</Text>
                  <Caption>{queue.value.toLocaleString('en-UG')} waiting</Caption>
                </View>
                {queue.path === '/admin/payments' ? (
                  <Link href="/admin/payments" asChild>
                    <Button size="sm" variant="outline">
                      <Text className="font-medium text-foreground">Verify</Text>
                    </Button>
                  </Link>
                ) : (
                  <Button size="sm" variant="outline" onPress={() => openWebAdmin(queue.path)}>
                    <Text className="font-medium text-foreground">Open</Text>
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </View>

        <Card>
          <CardContent className="gap-3">
            <SectionTitle>Verify a payment receipt</SectionTitle>
            <Caption>
              Check a receipt code in the app. The backend confirms it against a settled payment and
              checks your audit access.
            </Caption>
            <Link href="/admin/payments" asChild>
              <Button>
                <Text className="font-medium text-primary-foreground">Open receipt verifier</Text>
              </Button>
            </Link>
          </CardContent>
        </Card>

        <View className="gap-2">
          <SectionTitle>Administration tools</SectionTitle>
          <Caption>
            Detailed tools open in your browser at webinfo-net.com. Sign in there if asked; the
            mobile session is separate from the web session.
          </Caption>
          {tools.map((tool) => (
            <Button key={tool.path} variant="outline" onPress={() => openWebAdmin(tool.path)}>
              <Text className="font-medium text-foreground">{tool.label}</Text>
            </Button>
          ))}
        </View>

        {openError ? (
          <Text accessibilityRole="alert" className="text-sm text-destructive">
            {openError}
          </Text>
        ) : null}

        <View className="flex-row gap-2">
          <Button variant="outline" className="flex-1" onPress={data.reload}>
            <Text className="font-medium text-foreground">Refresh overview</Text>
          </Button>
          <Link href="/(tabs)/profile" asChild>
            <Button variant="outline" className="flex-1">
              <Text className="font-medium text-foreground">Account</Text>
            </Button>
          </Link>
        </View>
      </ScrollView>
    </Screen>
  );
}
