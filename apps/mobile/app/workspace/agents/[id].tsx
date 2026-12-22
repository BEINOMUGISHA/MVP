import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Stat, StatRow } from '@/components/ui/layout';
import { Caption, SectionTitle, Text } from '@/components/ui/text';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { formatCurrency, formatDate } from '@/lib/format';
import { getAgencyId, getAgentPerformance } from '@/lib/workspace';
import { useAsync } from '@/hooks/use-async';

import { WorkspaceScreen } from '@/features/workspace/workspace-screen';

/** The team manager's mobile counterpart to the web agent performance page. */
export default function WorkspaceAgentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useAsync(async () => getAgentPerformance(await getAgencyId(), id ?? ''), [id]);

  return (
    <WorkspaceScreen
      title={data.data?.fullName ?? 'Agent performance'}
      subtitle="Performance and commission record."
    >
      {data.loading ? <LoadingState label="Loading agent performance…" /> : null}
      {data.error ? <ErrorState message={data.error} onRetry={data.reload} /> : null}
      {!data.loading && !data.error && !data.data ? (
        <EmptyState
          title="Agent not found"
          description="This account is not available in your agency."
        />
      ) : null}
      {data.data ? (
        <>
          <Card>
            <CardContent className="gap-1">
              <View className="flex-row items-center justify-between gap-2">
                <SectionTitle>{data.data.fullName}</SectionTitle>
                <Badge tone={data.data.isActive ? 'success' : 'neutral'}>
                  {data.data.isActive ? data.data.agencyRole : 'Inactive'}
                </Badge>
              </View>
              {data.data.email ? <Caption>{data.data.email}</Caption> : null}
              {data.data.phone ? <Caption>{data.data.phone}</Caption> : null}
              <CardRow>
                <Caption>Joined</Caption>
                <Text className="text-sm text-foreground">{formatDate(data.data.joinedAt)}</Text>
              </CardRow>
              <CardRow>
                <Caption>Scope</Caption>
                <Text className="text-sm text-foreground">{data.data.scope}</Text>
              </CardRow>
            </CardContent>
          </Card>

          <StatRow>
            <Metric label="Listings" value={data.data.properties} />
            <Metric label="Open enquiries" value={data.data.openEnquiries} />
          </StatRow>
          <StatRow>
            <Metric label="Viewings this month" value={data.data.viewingsThisMonth} />
            <Metric label="Completed" value={data.data.completedViewings} />
          </StatRow>
          <Card>
            <CardContent className="gap-1">
              <SectionTitle>Commission record</SectionTitle>
              <CardRow>
                <Caption>Earned</Caption>
                <Text className="text-sm font-semibold text-foreground">
                  {formatCurrency(data.data.commissionEarned)}
                </Text>
              </CardRow>
              <CardRow>
                <Caption>Pending</Caption>
                <Text className="text-sm font-semibold text-foreground">
                  {formatCurrency(data.data.commissionPending)}
                </Text>
              </CardRow>
              {data.data.commissions.length ? (
                data.data.commissions.map((commission) => (
                  <View key={commission.id} className="gap-1 border-t border-border pt-3">
                    <View className="flex-row items-center gap-2">
                      <Text className="flex-1 text-sm font-semibold text-foreground">
                        {commission.type}
                      </Text>
                      <Badge
                        tone={
                          commission.status === 'paid' || commission.status === 'settled'
                            ? 'success'
                            : commission.status === 'rejected' || commission.status === 'reversed'
                              ? 'danger'
                              : 'warning'
                        }
                      >
                        {commission.status}
                      </Badge>
                    </View>
                    <CardRow>
                      <Caption>Basis</Caption>
                      <Text className="text-sm text-foreground">{commission.basis}</Text>
                    </CardRow>
                    <CardRow>
                      <Caption>Rate</Caption>
                      <Text className="text-sm text-foreground">{commission.rate}%</Text>
                    </CardRow>
                    <CardRow>
                      <Caption>Amount</Caption>
                      <Text className="text-sm font-medium text-foreground">
                        {formatCurrency(commission.amount)}
                      </Text>
                    </CardRow>
                    <Caption>Earned {formatDate(commission.createdAt)}</Caption>
                  </View>
                ))
              ) : (
                <EmptyState
                  title="No commission yet"
                  description="Commission appears when this agent closes a deal."
                />
              )}
            </CardContent>
          </Card>
        </>
      ) : null}
    </WorkspaceScreen>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <Stat className="min-h-24 justify-center gap-1 rounded-2xl border-border/80 bg-card p-3">
      <Text className="font-display text-xl font-bold text-foreground">
        {value.toLocaleString('en-UG')}
      </Text>
      <Caption>{label}</Caption>
    </Stat>
  );
}
