import { ScrollView, View } from 'react-native';

import { MobileInAppPayment } from '@/components/payments/in-app-payment';
import { Button } from '@/components/ui/button';
import { Caption, SectionTitle, Text } from '@/components/ui/text';
import { formatCurrency } from '@/lib/format';

/**
 * Rent checkout reuses the same payment experience as subscriptions and
 * viewing passes: verified mobile-money number, provider choice, secure card
 * checkout, provider-confirmed status and a receipt.
 */
export interface PaymentSheetProps {
  invoice: { id: string; amount: number; currency?: string };
  payerName?: string;
  payerPhone?: string;
  onDismiss: () => void;
  onPaid: () => void;
}

export function PaymentSheet({
  invoice,
  payerName,
  payerPhone,
  onDismiss,
  onPaid,
}: PaymentSheetProps) {
  return (
    <ScrollView contentContainerClassName="gap-4 p-4">
      <View className="gap-1">
        <SectionTitle>Pay your rent</SectionTitle>
        <Caption>
          Amount due: {formatCurrency(invoice.amount)}. Your payment is
          confirmed by the provider and a receipt appears here.
        </Caption>
      </View>

      <MobileInAppPayment
        purpose="rent"
        relatedId={invoice.id}
        amount={invoice.amount}
        currency={invoice.currency ?? 'UGX'}
        payerName={payerName}
        payerPhone={payerPhone}
        label={`Pay ${formatCurrency(invoice.amount)}`}
        onSettled={onPaid}
      />

      <Button variant="outline" onPress={onDismiss}>
        <Text className="font-medium text-foreground">Close</Text>
      </Button>
    </ScrollView>
  );
}
