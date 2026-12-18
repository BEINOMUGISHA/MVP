import { useEffect, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { type InAppPaymentMethod } from '@webinfo-net/shared';

import { Button, FullWidthButton } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Caption, SectionTitle } from '@/components/ui/text';
import { formatCurrency } from '@/lib/format';
import { printPaymentReceipt } from '@/lib/print-receipt';
import { getMobilePaymentReceipt, type MobilePaymentReceipt } from '@/lib/payments';
import {
  getMobilePaymentStatus,
  MOBILE_PAYMENT_METHODS,
  completeMobileSandboxPassPayment,
  startMobilePayment,
  syncMobilePaymentStatus,
  type MobileStartedPayment,
} from '@/lib/payments';

const PROVIDERS_BY_METHOD: Record<InAppPaymentMethod, Array<{ key: string; label: string }>> = {
  'mobile-money': [
    { key: 'flutterwave', label: 'Mobile money / Card (Flutterwave)' },
    { key: 'mtn-momo', label: 'MTN MoMo' },
    { key: 'airtel-money', label: 'Airtel Money' },
  ],
  'bank-transfer': [{ key: 'bank', label: 'Bank transfer' }],
  card: [
    { key: 'flutterwave', label: 'Visa / Mastercard (Flutterwave)' },
    { key: 'card', label: 'Card checkout' },
  ],
};

export interface MobileInAppPaymentProps {
  purpose: string;
  relatedId?: string;
  agencyId?: string;
  amount?: number;
  currency?: string;
  payerName?: string;
  payerPhone?: string;
  narration?: string;
  label?: string;
  allowedMethods?: readonly InAppPaymentMethod[];
  onSettled?: (payment: MobileStartedPayment) => void;
}

export function MobileInAppPayment({
  purpose,
  relatedId,
  agencyId,
  amount,
  currency = 'UGX',
  payerName: initialName = '',
  payerPhone: initialPhone = '',
  narration,
  label = 'Pay now',
  allowedMethods = MOBILE_PAYMENT_METHODS.map((item) => item.value),
  onSettled,
}: MobileInAppPaymentProps) {
  const [method, setMethod] = useState<InAppPaymentMethod>(allowedMethods[0] ?? 'mobile-money');
  const [provider, setProvider] = useState<string>('flutterwave');
  const [payerName, setPayerName] = useState(initialName);
  const [payerPhone, setPayerPhone] = useState(initialPhone);
  const [started, setStarted] = useState<MobileStartedPayment | null>(null);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<MobilePaymentReceipt | null>(null);

  const availableProviders = PROVIDERS_BY_METHOD[method] ?? PROVIDERS_BY_METHOD['mobile-money'];

  function selectMethod(next: InAppPaymentMethod) {
    setMethod(next);
    const first = PROVIDERS_BY_METHOD[next]?.[0]?.key ?? 'flutterwave';
    setProvider(first);
  }

  async function initiate() {
    setBusy(true);
    setError(null);
    try {
      const payment = await startMobilePayment({
        purpose,
        provider,
        method,
        relatedId,
        agencyId,
        amount,
        currency,
        payerName: payerName.trim() || undefined,
        payerPhone: payerPhone.trim() || undefined,
        narration,
      });
      setStarted(payment);
      if (payment.status === 'succeeded') {
        onSettled?.(payment);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment could not be started.');
    } finally {
      setBusy(false);
    }
  }

  async function checkStatus() {
    if (!started || checking) return;
    setChecking(true);
    setError(null);
    try {
      const status = await getMobilePaymentStatus(started.reference);
      if (status.status === 'succeeded') {
        const updated = { ...started, status: 'succeeded' };
        setStarted(updated);
        onSettled?.(updated);
        return;
      }

      // Ask provider directly if status check is supported and still processing.
      const synced = await syncMobilePaymentStatus(started.reference).catch(() => null);
      if (synced?.status === 'succeeded') {
        const updated = { ...started, status: 'succeeded' };
        setStarted(updated);
        onSettled?.(updated);
      } else if (synced?.status === 'failed') {
        setStarted({ ...started, status: 'failed' });
        setError('Payment did not succeed. You can try again.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not check payment status.');
    } finally {
      setChecking(false);
    }
  }

  async function completeSandboxPayment() {
    if (!started || checking) return;
    setChecking(true);
    setError(null);
    try {
      const result = await completeMobileSandboxPassPayment(started.reference);
      if (result.status !== 'succeeded') throw new Error('Test payment is still processing.');
      const updated = { ...started, status: 'succeeded' };
      setStarted(updated);
      onSettled?.(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete the test payment.');
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    if (!started || started.status === 'succeeded' || started.status === 'failed') return;

    const timer = setInterval(() => {
      getMobilePaymentStatus(started.reference)
        .then((res) => {
          if (res.status === 'succeeded') {
            const updated = { ...started, status: 'succeeded' };
            setStarted(updated);
            onSettled?.(updated);
          }
        })
        .catch(() => undefined);
    }, 4000);

    return () => clearInterval(timer);
  }, [started, onSettled]);

  useEffect(() => {
    if (started?.status !== 'succeeded') return;
    let cancelled = false;
    getMobilePaymentReceipt(started.reference)
      .then((value) => {
        if (!cancelled) setReceipt(value);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Payment confirmed; receipt is loading.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [started?.reference, started?.status]);

  if (started) {
    return (
      <Card>
        <CardContent className="gap-3">
          <SectionTitle>
            {started.status === 'succeeded'
              ? started.mode === 'sandbox'
                ? 'Test payment confirmed'
                : 'Payment confirmed'
              : `Approve ${formatCurrency(started.amount)}`}
          </SectionTitle>
          <Caption>
            Reference: {started.reference} · {started.providerLabel}
          </Caption>
          {started.mode === 'sandbox' && started.purpose === 'viewing-pass' ? (
            <Caption className="text-amber-800">
              Test mode — no real money will be charged. Completing this confirms the test credits
              and receipt flow.
            </Caption>
          ) : null}
          {started.status === 'succeeded' &&
          started.mode === 'sandbox' &&
          started.purpose === 'viewing-pass' ? (
            <Caption>Your test viewing credits are ready in your wallet.</Caption>
          ) : null}

          {started.instruction?.message ? (
            <Text className="text-sm text-foreground">{started.instruction.message}</Text>
          ) : null}

          {receipt ? (
            <View className="gap-1 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
              <Text className="font-bold text-foreground">
                {started.mode === 'sandbox' ? 'Test receipt' : 'Official receipt'}{' '}
                {receipt.receiptNumber}
              </Text>
              <Caption>
                {formatCurrency(receipt.amount)} · {receipt.provider} ·{' '}
                {new Date(receipt.paidAt).toLocaleString()}
              </Caption>
              <Caption>Payment reference: {receipt.reference}</Caption>
              <Button
                variant="outline"
                onPress={() =>
                  void printPaymentReceipt(receipt, narration).catch(() =>
                    setError('The receipt could not be opened for printing. Please try again.'),
                  )
                }
              >
                <Text className="font-medium text-foreground">Print receipt</Text>
              </Button>
            </View>
          ) : started.status === 'succeeded' ? (
            <Caption>Payment confirmed. Your system receipt is being prepared…</Caption>
          ) : null}

          {started.instruction?.dial ? (
            <Text className="text-sm font-semibold text-primary">
              Dial {started.instruction.dial} on your phone
            </Text>
          ) : null}

          {started.instruction?.url &&
          started.status !== 'succeeded' &&
          started.mode !== 'sandbox' ? (
            <FullWidthButton
              onPress={() =>
                Linking.openURL(started.instruction!.url!).catch(() =>
                  setError('Could not open payment checkout.'),
                )
              }
            >
              <Text className="font-medium text-primary-foreground">Open secure checkout</Text>
            </FullWidthButton>
          ) : null}

          {started.status !== 'succeeded' ? (
            started.mode === 'sandbox' &&
            started.purpose === 'viewing-pass' &&
            started.provider === 'flutterwave' ? (
              <FullWidthButton disabled={checking} onPress={() => void completeSandboxPayment()}>
                <Text className="font-medium text-primary-foreground">
                  {checking ? 'Completing test payment…' : 'Complete test payment'}
                </Text>
              </FullWidthButton>
            ) : (
              <Button variant="outline" disabled={checking} onPress={() => void checkStatus()}>
                <Text className="font-medium text-foreground">
                  {checking ? 'Checking…' : 'I have paid — check status'}
                </Text>
              </Button>
            )
          ) : null}

          {error ? <Text className="text-xs text-destructive">{error}</Text> : null}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="gap-3">
        {allowedMethods.length > 1 ? (
          <View className="flex-row flex-wrap gap-2">
            {MOBILE_PAYMENT_METHODS.filter((item) => allowedMethods.includes(item.value)).map(
              (item) => {
                const active = method === item.value;
                return (
                  <Pressable
                    key={item.value}
                    onPress={() => selectMethod(item.value)}
                    className={`rounded-lg border px-3 py-2 ${
                      active ? 'border-primary bg-primary' : 'border-border bg-card'
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold ${
                        active ? 'text-primary-foreground' : 'text-foreground'
                      }`}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              },
            )}
          </View>
        ) : (
          <Caption className="font-semibold text-primary">
            Pay securely with mobile money in the app.
          </Caption>
        )}

        <View className="flex-row flex-wrap gap-2">
          {availableProviders.map((item) => {
            const active = provider === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setProvider(item.key)}
                className={`rounded-lg border px-3 py-1.5 ${
                  active ? 'border-primary bg-emerald-50' : 'border-border bg-background'
                }`}
              >
                <Text className="text-xs font-medium text-foreground">{item.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {method === 'mobile-money' ? (
          <Input
            label="Mobile money phone number"
            value={payerPhone}
            onChangeText={setPayerPhone}
            placeholder="0772 000 000"
            keyboardType="phone-pad"
          />
        ) : null}

        <Input
          label="Full name (optional)"
          value={payerName}
          onChangeText={setPayerName}
          placeholder="Your name on the receipt"
        />

        {error ? <Text className="text-xs text-destructive">{error}</Text> : null}

        <FullWidthButton disabled={busy} onPress={() => void initiate()}>
          <Text className="font-medium text-primary-foreground">{busy ? 'Starting…' : label}</Text>
        </FullWidthButton>
      </CardContent>
    </Card>
  );
}
