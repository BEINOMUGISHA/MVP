import { useLocalSearchParams } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';

import { MobileInAppPayment } from '@/components/payments/in-app-payment';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { ErrorState, LoadingState } from '@/components/ui/state';
import { Caption, SectionTitle } from '@/components/ui/text';
import { useAsync } from '@/hooks/use-async';
import { formatCurrency } from '@/lib/format';
import { convexQuery } from '@/lib/session';

interface CustomerDealDetail {
  deal: {
    id: string;
    title: string;
    kind: 'rental' | 'purchase';
    stage: string;
    dealValue: number;
    currency: string;
  };
  property: {
    id: string;
    title: string;
    area: string | null;
    district: string;
  } | null;
  agency: {
    id: string;
    name: string;
    phone: string;
  } | null;
  payments: Array<{
    id: string;
    kind: string;
    amount: number;
    amountPaid: number;
    currency: string;
    status: string;
    reference: string | null;
  }>;
  receipts: Array<{
    paymentId: string;
    receiptNumber: string;
    reference: string;
    amount: number;
    currency: string;
    provider: string;
    paidAt: number;
  }>;
  settlement: {
    grossAmount: number;
    commissionAmount: number;
    commissionStatus: 'settled' | 'pending-completion';
    landlordPayout: number;
    currency: string;
  };
}

export default function CustomerDealDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  const detail = useAsync(
    () =>
      id
        ? convexQuery<CustomerDealDetail>('transactions:getMyDeal', { transactionId: String(id) })
        : Promise.resolve(null),
    [id],
  );

  const data = detail.data;
  const outstandingPayment = data?.payments.find(
    (payment) =>
      payment.status !== 'paid' &&
      payment.status !== 'refunded' &&
      payment.amount > payment.amountPaid,
  );

  return (
    <Screen>
      <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4 pb-10">
        {detail.loading ? <LoadingState label="Loading deal…" /> : null}
        {detail.error ? <ErrorState message={detail.error} onRetry={detail.reload} /> : null}

        {data ? (
          <View className="gap-4">
            <Card>
              <CardContent className="gap-2">
                <View className="flex-row items-center justify-between gap-2">
                  <SectionTitle>{data.property?.title ?? data.deal.title}</SectionTitle>
                  <Badge tone={data.deal.stage === 'completed' ? 'success' : 'brand'}>
                    {data.deal.stage.replace(/-/g, ' ')}
                  </Badge>
                </View>
                <Caption>
                  {data.agency?.name ?? 'Verified agency'}
                  {data.agency?.phone ? ` · ${data.agency.phone}` : ''}
                </Caption>
                <CardRow>
                  <Caption>Agreed price</Caption>
                  <Text className="text-base font-bold text-foreground">
                    {formatCurrency(data.deal.dealValue)}
                  </Text>
                </CardRow>
              </CardContent>
            </Card>

            {outstandingPayment && data.agency ? (
              <View className="gap-2">
                <SectionTitle>Agree and make final payment</SectionTitle>
                <MobileInAppPayment
                  purpose="authorized-transaction"
                  relatedId={outstandingPayment.id}
                  agencyId={data.agency.id}
                  amount={Math.max(0, outstandingPayment.amount - outstandingPayment.amountPaid)}
                  currency={outstandingPayment.currency}
                  narration={`Final payment for ${data.deal.title}`}
                  label={`Pay final ${formatCurrency(
                    outstandingPayment.amount - outstandingPayment.amountPaid,
                  )}`}
                  onSettled={() => detail.reload()}
                />
              </View>
            ) : null}

            {data.receipts.length > 0 ? (
              <View className="gap-2">
                <SectionTitle>Final payment receipt</SectionTitle>
                {data.receipts.map((receipt) => (
                  <Card key={receipt.receiptNumber}>
                    <CardContent className="gap-1">
                      <View className="flex-row items-center justify-between">
                        <Badge tone="success">Receipt confirmed</Badge>
                        <Caption>{receipt.receiptNumber}</Caption>
                      </View>
                      <Text className="text-base font-bold text-foreground">
                        {formatCurrency(receipt.amount)}
                      </Text>
                      <Caption>
                        {receipt.provider} · Ref {receipt.reference}
                      </Caption>
                    </CardContent>
                  </Card>
                ))}
              </View>
            ) : null}

            <Card>
              <CardContent className="gap-2">
                <SectionTitle>Settlement breakdown</SectionTitle>
                <CardRow>
                  <Caption>Final payment</Caption>
                  <Text className="text-sm font-semibold text-foreground">
                    {formatCurrency(data.settlement.grossAmount)}
                  </Text>
                </CardRow>
                <CardRow>
                  <Caption>Web Info-Net &amp; agency commission</Caption>
                  <Text className="text-sm font-semibold text-primary">
                    {formatCurrency(data.settlement.commissionAmount)}
                  </Text>
                </CardRow>
                <CardRow>
                  <Caption>Landlord payout</Caption>
                  <Text className="text-sm font-bold text-foreground">
                    {formatCurrency(data.settlement.landlordPayout)}
                  </Text>
                </CardRow>
              </CardContent>
            </Card>
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
