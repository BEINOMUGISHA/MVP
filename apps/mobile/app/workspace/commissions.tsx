import { Text, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Stat, StatRow } from '@/components/ui/layout';
import { Caption } from '@/components/ui/text';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { formatCurrency, formatDate } from '@/lib/format';
import { listCommissions } from '@/lib/workspace';

import { WorkspaceScreen } from '@/features/workspace/workspace-screen';
import { useAgencyData } from '@/features/workspace/use-agency-data';

/**
 * The commission ledger.
 *
 * What each deal earned, what has been approved and what is still waiting —
 * the three states a commission is in.
 */
export default function WorkspaceCommissionsScreen() {
  const commissions = useAgencyData((agencyId) => listCommissions(agencyId));

  const totals = (commissions.data ?? []).reduce(
    (sum, commission) => {
      if (commission.status === 'paid') sum.paid += commission.amount;
      else if (commission.status === 'pending' || commission.status === 'approved')
        sum.pending += commission.amount;
      else sum.other += commission.amount;

      return sum;
    },
    { paid: 0, pending: 0, other: 0 },
  );

  return (
    <WorkspaceScreen title="Commissions" subtitle="What your deals have earned.">
      {commissions.loading ? <LoadingState label="Loading the ledger…" /> : null}
      {commissions.error ? (
        <ErrorState message={commissions.error} onRetry={commissions.reload} />
      ) : null}

      {commissions.data && commissions.data.length > 0 ? (
        <>
          <StatRow>
            <Stat>
              <Text className="text-lg font-bold text-success">{formatCurrency(totals.paid)}</Text>
              <Caption>Paid</Caption>
            </Stat>
            <Stat>
              <Text className="text-lg font-bold text-foreground">
                {formatCurrency(totals.pending)}
              </Text>
              <Caption>Pending</Caption>
            </Stat>
          </StatRow>

          <View className="gap-2">
            {commissions.data.map((commission) => (
              <Card key={commission.id}>
                <CardContent className="gap-1">
                  <View className="flex-row items-center gap-2">
                    <Text className="flex-1 text-sm font-semibold text-foreground">
                      {commission.type}
                    </Text>
                    <Badge
                      tone={
                        commission.status === 'paid'
                          ? 'success'
                          : commission.status === 'pending'
                            ? 'warning'
                            : 'neutral'
                      }
                    >
                      {commission.status}
                    </Badge>
                  </View>
                  <CardRow>
                    <Caption>Amount</Caption>
                    <Text className="text-sm font-semibold text-foreground">
                      {formatCurrency(commission.amount)}
                    </Text>
                  </CardRow>
                  {commission.rate ? (
                    <CardRow>
                      <Caption>Rate</Caption>
                      <Text className="text-sm text-foreground">{commission.rate}%</Text>
                    </CardRow>
                  ) : null}
                  {commission.dueDate ? (
                    <CardRow>
                      <Caption>Due</Caption>
                      <Text className="text-sm text-foreground">
                        {formatDate(commission.dueDate)}
                      </Text>
                    </CardRow>
                  ) : null}
                </CardContent>
              </Card>
            ))}
          </View>
        </>
      ) : null}

      {commissions.data && commissions.data.length === 0 ? (
        <EmptyState
          title="No commissions yet"
          description="A commission is raised when a deal completes."
        />
      ) : null}
    </WorkspaceScreen>
  );
}
