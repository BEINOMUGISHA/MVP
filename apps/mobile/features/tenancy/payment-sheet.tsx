import { useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';

import { IN_APP_PAYMENT_METHOD_OPTIONS, type InAppPaymentMethod } from '@webinfo-net/shared';

import { Card, CardContent } from '@/components/ui/card';
import { FullWidthButton } from '@/components/ui/button';
import { Caption, SectionTitle } from '@/components/ui/text';
import { formatCurrency } from '@/lib/format';
import {
  getMobilePaymentStatus,
  startMobilePayment,
  type MobileStartedPayment,
} from '@/lib/payments';

/**
 * Paying a bill on the phone.
 *
 * The tenant pays the rent here, in the app, on one of the three rails the
 * app takes. The server says what the bill is — the amount on this sheet is
 * never one the phone decided — and the provider says whether the money
 * arrived. Nobody has to be told that the money is in, because the provider
 * tells the platform.
 *
 * The sheet is deliberately short: choose how to pay, follow the instruction,
 * say you have done it. There is no reference to copy into a message and no
 * person to hand anything to.
 */

/** The providers that can take a given method. */
const PROVIDERS_FOR_METHOD: Record<InAppPaymentMethod, readonly string[]> = {
  'mobile-money': ['mtn-momo', 'airtel-money'],
  'bank-transfer': ['bank'],
  card: ['card'],
};

/** The providers, and what they are called on the screen. */
const PROVIDERS: readonly { key: string; label: string }[] = [
  { key: 'mtn-momo', label: 'MTN Mobile Money' },
  { key: 'airtel-money', label: 'Airtel Money' },
  { key: 'bank', label: 'Bank transfer' },
  { key: 'card', label: 'Card' },
];

export interface PaymentSheetProps {
  /** The bill being paid. */
  invoice: { id: string; amount: number; currency?: string };
  /** The tenant's name, for the receipt. */
  payerName?: string;
  /** The tenant's phone number, for mobile money. */
  payerPhone?: string;
  /** Close the sheet. */
  onDismiss: () => void;
  /** Called when the provider has confirmed the payment. */
  onPaid: () => void;
}

export function PaymentSheet({
  invoice,
  payerName,
  payerPhone,
  onDismiss,
  onPaid,
}: PaymentSheetProps) {
  const [method, setMethod] = useState<InAppPaymentMethod>('mobile-money');
  const [provider, setProvider] = useState('mtn-momo');
  const [payment, setPayment] = useState<MobileStartedPayment | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const available = PROVIDERS.filter((option) => PROVIDERS_FOR_METHOD[method].includes(option.key));

  const activeProvider = available.some((option) => option.key === provider)
    ? provider
    : (available[0]?.key ?? 'mtn-momo');

  /** Start the payment. */
  async function start() {
    setBusy(true);
    setError(null);

    try {
      const started = await startMobilePayment({
        purpose: 'rent',
        provider: activeProvider,
        method,
        relatedId: invoice.id,
        payerName,
        payerPhone,
      });

      setPayment(started);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'The payment could not be started. Please try again.',
      );
    } finally {
      setBusy(false);
    }
  }

  /** Ask the platform whether the money has arrived. */
  async function check() {
    if (!payment) return;

    setBusy(true);
    setError(null);

    try {
      const status = await getMobilePaymentStatus(payment.reference);

      if (status.status === 'succeeded') {
        onPaid();
        return;
      }

      if (status.status === 'failed' || status.status === 'cancelled') {
        setError('That payment did not go through. Please try again.');
        return;
      }

      setError('We are still waiting for the payment to clear. It usually takes a minute.');
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'The payment could not be checked. Try again in a moment.',
      );
    } finally {
      setBusy(false);
    }
  }

  /** Open the provider's checkout in the browser. */
  async function openCheckout() {
    const url = payment?.instruction?.url;

    if (!url) return;

    try {
      await Linking.openURL(url);
    } catch {
      setError('The checkout could not be opened. Check your connection and try again.');
    }
  }

  return (
    <ScrollView className="gap-4 p-4">
      <View className="gap-1">
        <SectionTitle>Pay this bill</SectionTitle>
        <Caption>
          Everything is done here. We confirm with the provider, so there is nothing to send.
        </Caption>
      </View>

      {error ? (
        <View className="rounded-md border border-destructive bg-destructive/10 p-3">
          <Text className="text-sm text-destructive">{error}</Text>
        </View>
      ) : null}

      {payment ? (
        <>
          <Card>
            <CardContent className="gap-2">
              <View className="flex-row items-center justify-between">
                <Caption>Amount</Caption>
                <Text className="text-lg font-bold text-foreground">
                  {formatCurrency(payment.amount)}
                </Text>
              </View>

              {payment.instruction?.message ? (
                <Caption>{payment.instruction.message}</Caption>
              ) : null}

              {payment.instruction?.dial ? (
                <Text className="text-sm font-semibold text-foreground">
                  Dial {payment.instruction.dial} on your {payment.providerLabel} phone.
                </Text>
              ) : null}

              {payment.instruction?.accountReference ? (
                <Text className="text-sm font-semibold text-foreground">
                  Use the reference {payment.instruction.accountReference}.
                </Text>
              ) : null}
            </CardContent>
          </Card>

          {payment.instruction?.kind === 'redirect' && payment.instruction.url ? (
            <FullWidthButton size="lg" onPress={() => void openCheckout()}>
              <Text className="font-medium text-primary-foreground">
                Pay securely with {payment.providerLabel}
              </Text>
            </FullWidthButton>
          ) : null}

          <FullWidthButton size="lg" disabled={busy} onPress={() => void check()}>
            <Text className="font-medium text-primary-foreground">
              {busy ? 'Checking…' : 'I have paid'}
            </Text>
          </FullWidthButton>

          <Caption className="text-center">Your reference is {payment.reference}.</Caption>
        </>
      ) : (
        <>
          <Card>
            <CardContent className="gap-2">
              <View className="flex-row items-center justify-between">
                <Caption>Amount</Caption>
                <Text className="text-lg font-bold text-foreground">
                  {formatCurrency(invoice.amount)}
                </Text>
              </View>
            </CardContent>
          </Card>

          <View className="gap-2">
            <SectionTitle>How would you like to pay?</SectionTitle>

            <View className="gap-2">
              {IN_APP_PAYMENT_METHOD_OPTIONS.map((option) => (
                <Pressable
                  key={option.value}
                  onPress={() => setMethod(option.value)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: method === option.value }}
                >
                  <Card className={method === option.value ? 'border-primary' : undefined}>
                    <CardContent>
                      <Text className="text-sm font-medium text-foreground">{option.label}</Text>
                    </CardContent>
                  </Card>
                </Pressable>
              ))}
            </View>
          </View>

          {available.length > 1 ? (
            <View className="gap-2">
              <SectionTitle>Pay with</SectionTitle>

              <View className="flex-row gap-2">
                {available.map((option) => (
                  <Pressable
                    key={option.key}
                    className="flex-1"
                    onPress={() => setProvider(option.key)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: activeProvider === option.key }}
                  >
                    <Card className={activeProvider === option.key ? 'border-primary' : undefined}>
                      <CardContent>
                        <Text className="text-xs font-medium text-foreground">{option.label}</Text>
                      </CardContent>
                    </Card>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          <FullWidthButton size="lg" disabled={busy} onPress={() => void start()}>
            <Text className="font-medium text-primary-foreground">
              {busy ? 'Starting…' : `Pay ${formatCurrency(invoice.amount)}`}
            </Text>
          </FullWidthButton>
          <Pressable onPress={onDismiss} className="items-center py-2" accessibilityRole="button">
            <Text className="text-sm font-medium text-muted-foreground">Cancel</Text>
          </Pressable>
        </>
      )}
    </ScrollView>
  );
}
