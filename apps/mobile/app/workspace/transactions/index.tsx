import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Text, Caption } from '@/components/ui/text';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { formatCurrency, formatDate } from '@/lib/format';
import { listTransactions } from '@/lib/workspace';

import { WorkspaceScreen } from '@/features/workspace/workspace-screen';
import { useAgencyData } from '@/features/workspace/use-agency-data';

/**
 * The agency's transactions.
 *
 * Every movement of money, in the order it happened.
 */
export default function WorkspaceTransactionsScreen() {
  const router = useRouter();
  const transactions = useAgencyData((agencyId) => listTransactions(agencyId));

  return (
    <WorkspaceScreen title="Transactions" subtitle="Every movement of money.">
      {transactions.loading ? <LoadingState label="Loading the transactions…" /> : null}
      {transactions.error ? (
        <ErrorState message={transactions.error} onRetry={transactions.reload} />
      ) : null}

      {transactions.data && transactions.data.length > 0 ? (
        <View className="gap-2">
          {transactions.data.map((transaction) => (
            <Pressable
              key={transaction.id}
              onPress={() => router.push(`/workspace/transactions/${transaction.id}` as never)}
            >
              <Card>
                <CardContent className="gap-1">
                  <View className="flex-row items-center gap-2">
                    <Text className="flex-1 text-sm font-semibold text-foreground">
                      {transaction.propertyTitle ?? transaction.kind}
                    </Text>
                    <Badge
                      tone={
                        transaction.stage === 'completed' || transaction.stage === 'settled'
                          ? 'success'
                          : transaction.stage === 'cancelled'
                            ? 'danger'
                            : 'neutral'
                      }
                    >
                      {transaction.stage}
                    </Badge>
                  </View>
                  {transaction.reference ? <Caption>{transaction.reference}</Caption> : null}
                  {transaction.counterpartyName ? (
                    <Caption>{transaction.counterpartyName}</Caption>
                  ) : null}
                  <CardRow>
                    <Caption>Amount</Caption>
                    <Text className="text-sm font-semibold text-foreground">
                      {formatCurrency(transaction.amount)}
                    </Text>
                  </CardRow>
                  <CardRow>
                    <Caption>Date</Caption>
                    <Text className="text-sm text-foreground">
                      {formatDate(transaction.createdAt)}
                    </Text>
                  </CardRow>
                </CardContent>
              </Card>
            </Pressable>
          ))}
        </View>
      ) : null}

      {transactions.data && transactions.data.length === 0 ? (
        <EmptyState
          title="No transactions yet"
          description="A transaction is recorded when money moves."
        />
      ) : null}
    </WorkspaceScreen>
  );
}
