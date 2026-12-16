import { Link } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { Caption, SectionTitle } from '@/components/ui/text';
import { useAsync } from '@/hooks/use-async';
import { formatCurrency } from '@/lib/format';
import { convexQuery } from '@/lib/session';

interface CustomerDealSummary {
  id: string;
  title: string;
  kind: 'rental' | 'purchase';
  stage: string;
  dealValue: number;
  paidTotal: number;
  currency: string;
  propertyTitle: string;
  agencyName: string;
}

export default function CustomerDealsScreen() {
  const deals = useAsync(
    () => convexQuery<CustomerDealSummary[]>('transactions:listMyDeals', {}),
    [],
  );

  return (
    <Screen>
      <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4 pb-10">
        <View className="gap-1">
          <SectionTitle>My deals</SectionTitle>
          <Caption>Agree terms, complete final payment, and view receipts.</Caption>
        </View>

        {deals.loading ? <LoadingState label="Loading your deals…" /> : null}
        {deals.error ? <ErrorState message={deals.error} onRetry={deals.reload} /> : null}

        {deals.data && deals.data.length > 0 ? (
          deals.data.map((deal) => (
            <Card key={deal.id}>
              <CardContent className="gap-2">
                <View className="flex-row items-center justify-between gap-2">
                  <Text className="flex-1 text-base font-semibold text-foreground">
                    {deal.propertyTitle}
                  </Text>
                  <Badge tone={deal.stage === 'completed' ? 'success' : 'brand'}>
                    {deal.stage.replace(/-/g, ' ')}
                  </Badge>
                </View>
                <Caption>{deal.agencyName}</Caption>
                <CardRow>
                  <Caption>Agreed value</Caption>
                  <Text className="text-sm font-bold text-foreground">
                    {formatCurrency(deal.dealValue)}
                  </Text>
                </CardRow>
                <CardRow>
                  <Caption>Paid so far</Caption>
                  <Text className="text-sm font-semibold text-primary">
                    {formatCurrency(deal.paidTotal)}
                  </Text>
                </CardRow>
                <Link href={`/deals/${deal.id}` as never} asChild>
                  <Button className="mt-1">
                    <Text className="font-medium text-primary-foreground">
                      Open deal &amp; final payment
                    </Text>
                  </Button>
                </Link>
              </CardContent>
            </Card>
          ))
        ) : deals.data ? (
          <EmptyState
            title="No active deals yet"
            description="After a viewing, choose Ready to Pay to start an offer and complete final payment."
          />
        ) : null}
      </ScrollView>
    </Screen>
  );
}
