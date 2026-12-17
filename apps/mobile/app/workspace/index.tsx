import { Link } from 'expo-router';
import { View } from 'react-native';

import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Stat, StatRow } from '@/components/ui/layout';
import { Text, Caption, SectionTitle } from '@/components/ui/text';
import { ErrorState, LoadingState } from '@/components/ui/state';
import { Button } from '@/components/ui/button';
import { useAsync } from '@/hooks/use-async';
import { formatCurrency, formatRelativeTime } from '@/lib/format';
import { getWorkspace } from '@/lib/workspace';
import { rolePermissions } from '@webinfo-net/business-logic';
import { AGENCY_ROLES, type AgencyRole } from '@webinfo-net/shared';

import { WorkspaceMenu, WorkspaceScreen } from '@/features/workspace/workspace-screen';

/**
 * The agent's dashboard.
 *
 * The figures come from the backend in one call — the same call the website's
 * dashboard makes — so the number of enquiries on the phone is the number of
 * enquiries on the site.
 */
export default function WorkspaceDashboardScreen() {
  const workspace = useAsync(() => getWorkspace(), []);

  if (workspace.loading) {
    return (
      <WorkspaceScreen title="Workspace" scroll>
        <LoadingState label="Loading your workspace…" />
      </WorkspaceScreen>
    );
  }

  if (workspace.error || !workspace.data) {
    return (
      <WorkspaceScreen title="Workspace" scroll>
        <ErrorState
          message={workspace.error ?? 'Your workspace could not be loaded.'}
          onRetry={workspace.reload}
        />
      </WorkspaceScreen>
    );
  }

  const { profile, performance, enquiries, viewings, followUps, fetchedAt } = workspace.data;
  const nextViewings = viewings.filter((viewing) => viewing.scheduledFor >= fetchedAt).slice(0, 3);
  const openEnquiries = enquiries.filter((enquiry) => !enquiry.isResolved).slice(0, 3);
  const dueFollowUps = followUps.filter((followUp) => followUp.status === 'pending').slice(0, 3);
  const firstUse =
    performance.properties === 0 &&
    openEnquiries.length === 0 &&
    nextViewings.length === 0 &&
    dueFollowUps.length === 0;
  const canCreateProperty =
    AGENCY_ROLES.includes(profile.agencyRole as AgencyRole) &&
    rolePermissions(profile.agencyRole as AgencyRole).includes('property:create');

  return (
    <WorkspaceScreen title={profile.agencyName} subtitle={`Welcome back, ${profile.fullName}`}>
      {firstUse ? (
        <Card className="border-primary/20 bg-accent">
          <CardContent className="gap-3">
            <SectionTitle>Welcome to your workspace</SectionTitle>
            <Caption>
              Assigned listings, leads and appointments will appear as your agency adds work for
              you.
            </Caption>
            <Link href="/workspace/properties" asChild>
              <Button>
                <Text className="font-medium text-primary-foreground">See assigned properties</Text>
              </Button>
            </Link>
            <Link href="/(tabs)/profile" asChild>
              <Button variant="outline">
                <Text className="font-medium text-foreground">Open the quick guide</Text>
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : null}
      {!firstUse ? (
        <StatRow>
          <Stat>
            <Text className="text-xl font-bold text-foreground">{performance.openEnquiries}</Text>
            <Caption>Open enquiries</Caption>
          </Stat>
          <Stat>
            <Text className="text-xl font-bold text-foreground">
              {performance.viewingsThisMonth}
            </Text>
            <Caption>Viewings this month</Caption>
          </Stat>
        </StatRow>
      ) : null}

      {!firstUse ? (
        <StatRow>
          <Stat>
            <Text className="text-xl font-bold text-foreground">{performance.properties}</Text>
            <Caption>Your listings</Caption>
          </Stat>
          <Stat>
            <Text className="text-xl font-bold text-foreground">{performance.customers}</Text>
            <Caption>Customers</Caption>
          </Stat>
        </StatRow>
      ) : null}

      {!firstUse ? (
        <StatRow>
          <Stat>
            <Text className="text-xl font-bold text-primary">
              {formatCurrency(performance.commissionThisMonth)}
            </Text>
            <Caption>Commission this month</Caption>
          </Stat>
          <Stat>
            <Text className="text-xl font-bold text-primary">
              {formatCurrency(performance.commissionPending)}
            </Text>
            <Caption>Commission pending</Caption>
          </Stat>
        </StatRow>
      ) : null}

      {!firstUse ? (
        <Card>
          <CardContent className="gap-1">
            <SectionTitle>Your month</SectionTitle>
            <CardRow>
              <Caption>Enquiries</Caption>
              <Text className="text-sm text-foreground">
                {performance.enquiries} ({performance.enquiryTrend >= 0 ? '+' : ''}
                {performance.enquiryTrend}% on last month)
              </Text>
            </CardRow>
            <CardRow>
              <Caption>Viewings completed</Caption>
              <Text className="text-sm text-foreground">{performance.completedViewings}</Text>
            </CardRow>
            <CardRow>
              <Caption>Conversion rate</Caption>
              <Text className="text-sm text-foreground">{performance.conversionRate}%</Text>
            </CardRow>
            <CardRow>
              <Caption>Your share of the agency&apos;s viewings</Caption>
              <Text className="text-sm text-foreground">{performance.agencyShare}%</Text>
            </CardRow>
          </CardContent>
        </Card>
      ) : null}

      {openEnquiries.length > 0 ? (
        <View className="gap-2">
          <SectionTitle>Enquiries waiting on you</SectionTitle>
          {openEnquiries.map((enquiry) => (
            <Card key={enquiry.id}>
              <CardContent className="gap-1">
                <Text className="text-sm font-semibold text-foreground">{enquiry.guestName}</Text>
                <Caption>{enquiry.propertyTitle}</Caption>
                {enquiry.message ? (
                  <Text className="text-sm text-muted-foreground" numberOfLines={2}>
                    {enquiry.message}
                  </Text>
                ) : null}
                <Caption>{formatRelativeTime(enquiry.createdAt)}</Caption>
              </CardContent>
            </Card>
          ))}
        </View>
      ) : null}

      {nextViewings.length > 0 ? (
        <View className="gap-2">
          <SectionTitle>Your next viewings</SectionTitle>
          {nextViewings.map((viewing) => (
            <Card key={viewing.id}>
              <CardContent className="gap-1">
                <Text className="text-sm font-semibold text-foreground">
                  {viewing.propertyTitle}
                </Text>
                <Caption>
                  {viewing.guestName ?? 'A customer'} · {formatRelativeTime(viewing.scheduledFor)}
                </Caption>
              </CardContent>
            </Card>
          ))}
        </View>
      ) : null}

      {dueFollowUps.length > 0 ? (
        <View className="gap-2">
          <SectionTitle>Follow-up tasks</SectionTitle>
          {dueFollowUps.map((followUp) => (
            <Card key={followUp.id}>
              <CardContent className="gap-1">
                <Text className="text-sm font-semibold text-foreground">
                  {followUp.propertyTitle}
                </Text>
                <Caption>
                  {followUp.guestName}
                  {followUp.dueAt ? ` · due ${formatRelativeTime(followUp.dueAt)}` : ''}
                </Caption>
                {followUp.note ? (
                  <Text className="text-sm text-muted-foreground">{followUp.note}</Text>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </View>
      ) : null}

      {canCreateProperty ? (
        <Link href="/workspace/properties/new" asChild>
          <Button>
            <Text className="font-medium text-primary-foreground">Post a property</Text>
          </Button>
        </Link>
      ) : null}

      <View className="gap-2">
        <SectionTitle>Everything else</SectionTitle>
        <WorkspaceMenu />
      </View>
    </WorkspaceScreen>
  );
}
