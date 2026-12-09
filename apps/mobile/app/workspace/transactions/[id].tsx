import { useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { Caption, SectionTitle } from '@/components/ui/text';
import { useAsync } from '@/hooks/use-async';
import { formatCurrency, formatDate } from '@/lib/format';
import { getWorkspaceTransactionDetail } from '@/lib/workspace';
import { WorkspaceScreen } from '@/features/workspace/workspace-screen';

export default function WorkspaceTransactionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  const detail = useAsync(
    () => (id ? getWorkspaceTransactionDetail(String(id)) : Promise.resolve(null)),
    [id],
  );

  return (
    <WorkspaceScreen title="Transaction detail" subtitle="Agreement, payments & commission">
      {detail.loading ? <LoadingState label="Loading transaction…" /> : null}
      {detail.error ? <ErrorState message={detail.error} onRetry={detail.reload} /> : null}

      {detail.data ? (
        <View className="gap-4">
          <Card>
            <CardContent className="gap-2">
              <View className="flex-row items-center justify-between gap-2">
                <SectionTitle>{detail.data.transaction.title}</SectionTitle>
                <Badge tone={detail.data.transaction.stage === 'completed' ? 'success' : 'brand'}>
                  {detail.data.transaction.stage}
                </Badge>
              </View>
              <CardRow>
                <Caption>Type</Caption>
                <Text className="text-sm font-medium capitalize text-foreground">
                  {detail.data.transaction.kind}
                </Text>
              </CardRow>
              <CardRow>
                <Caption>Deal value</Caption>
                <Text className="text-sm font-bold text-foreground">
                  {formatCurrency(detail.data.transaction.dealValue)}
                </Text>
              </CardRow>
              <CardRow>
                <Caption>Created</Caption>
                <Text className="text-sm text-foreground">
                  {formatDate(detail.data.transaction.createdAt)}
                </Text>
              </CardRow>
              {detail.data.agreement ? (
                <CardRow>
                  <Caption>Agreement</Caption>
                  <Text className="text-sm font-medium text-foreground">
                    {detail.data.agreement.status}
                  </Text>
                </CardRow>
              ) : null}
            </CardContent>
          </Card>

          <View className="gap-2">
            <SectionTitle>Payments</SectionTitle>
            {detail.data.payments.length > 0 ? (
              detail.data.payments.map((payment) => (
                <Card key={payment._id}>
                  <CardContent className="gap-1">
                    <View className="flex-row items-center justify-between">
                      <Text className="text-sm font-semibold capitalize text-foreground">
                        {payment.kind.replace(/-/g, ' ')}
                      </Text>
                      <Badge tone={payment.status === 'paid' ? 'success' : 'warning'}>
                        {payment.status}
                      </Badge>
                    </View>
                    <CardRow>
                      <Caption>Amount</Caption>
                      <Text className="text-sm font-semibold text-foreground">
                        {formatCurrency(payment.amount)}
                      </Text>
                    </CardRow>
                    <CardRow>
                      <Caption>Paid</Caption>
                      <Text className="text-sm text-foreground">
                        {formatCurrency(payment.amountPaid)}
                      </Text>
                    </CardRow>
                    {payment.reference ? <Caption>Ref {payment.reference}</Caption> : null}
                  </CardContent>
                </Card>
              ))
            ) : (
              <EmptyState
                title="No payments scheduled"
                description="Payments added to this deal appear here."
              />
            )}
          </View>

          {detail.data.commissions.length > 0 ? (
            <View className="gap-2">
              <SectionTitle>Commissions</SectionTitle>
              {detail.data.commissions.map((commission) => (
                <Card key={commission._id}>
                  <CardContent className="gap-1">
                    <View className="flex-row items-center justify-between">
                      <Text className="text-sm font-semibold text-foreground">
                        {commission.beneficiaryLabel ?? 'Commission'}
                      </Text>
                      <Badge tone="brand">{commission.status}</Badge>
                    </View>
                    <Text className="text-sm font-bold text-primary">
                      {formatCurrency(commission.amount)}
                    </Text>
                  </CardContent>
                </Card>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </WorkspaceScreen>
  );
}
