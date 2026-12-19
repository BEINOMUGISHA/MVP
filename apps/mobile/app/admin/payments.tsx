import { Link } from 'expo-router';
import { useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Screen } from '@/components/ui/screen';
import { Caption, SectionTitle, Text } from '@/components/ui/text';
import { platformAdminWebUrl, verifyMobilePaymentReceipt } from '@/lib/platform-admin';
import type { MobileReceiptVerification } from '@/lib/platform-admin';

/** In-app receipt lookup; the Convex query enforces the audit:read permission. */
export default function AdminPaymentsScreen() {
  const [receiptNumber, setReceiptNumber] = useState('');
  const [result, setResult] = useState<MobileReceiptVerification | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);

  const verify = async () => {
    const code = receiptNumber.trim();
    if (!code) {
      setError('Enter the receipt number printed below the QR code.');
      setResult(null);
      return;
    }

    setBusy(true);
    setError(null);
    setResult(null);
    try {
      setResult(await verifyMobilePaymentReceipt(code));
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Receipt verification failed. Check your connection and try again.',
      );
    } finally {
      setBusy(false);
    }
  };

  const openWebLedger = async () => {
    setOpenError(null);
    try {
      await Linking.openURL(platformAdminWebUrl('/admin/payments'));
    } catch {
      setOpenError('Could not open the payment ledger. Check your connection and try again.');
    }
  };

  return (
    <Screen>
      <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4 pb-10">
        <View className="gap-1">
          <Caption className="font-semibold uppercase tracking-widest text-primary">
            Platform administration
          </Caption>
          <Text className="font-display text-[30px] leading-9 font-extrabold tracking-tight text-foreground">
            Payment verification
          </Text>
          <Caption>
            Enter the receipt code or scan its QR with your phone camera to open the linked
            verifier. A valid result matches a provider-confirmed payment.
          </Caption>
        </View>

        <Card className="border-primary/20 bg-accent">
          <CardContent className="gap-3">
            <SectionTitle>Check a receipt</SectionTitle>
            <Input
              label="Receipt number"
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder="RCP-YYYYMMDD-XXXXXX"
              returnKeyType="search"
              value={receiptNumber}
              onChangeText={setReceiptNumber}
              onSubmitEditing={() => void verify()}
            />
            <Button disabled={busy} onPress={() => void verify()}>
              <Text className="font-medium text-primary-foreground">
                {busy ? 'Checking receipt…' : 'Verify receipt'}
              </Text>
            </Button>
          </CardContent>
        </Card>

        {error ? (
          <Card className="border-destructive/30 bg-destructive/5">
            <CardContent>
              <Text accessibilityRole="alert" className="text-sm text-destructive">
                {error}
              </Text>
            </CardContent>
          </Card>
        ) : null}

        {result?.valid ? (
          <Card className="border-primary/30 bg-card">
            <CardContent className="gap-2">
              <SectionTitle>Receipt verified</SectionTitle>
              <Caption>This code matches a settled payment record.</Caption>
              <ReceiptLine label="Receipt number" value={result.receiptNumber} mono />
              <ReceiptLine label="Payment reference" value={result.reference} mono />
              <ReceiptLine label="Amount" value={formatVerifiedAmount(result)} />
              <ReceiptLine label="Purpose" value={result.purpose} />
              <ReceiptLine label="Provider" value={result.provider} />
              <ReceiptLine label="Payment status" value={result.status} />
              <ReceiptLine
                label="Paid on"
                value={result.paidAt ? new Date(result.paidAt).toLocaleString('en-UG') : undefined}
              />
            </CardContent>
          </Card>
        ) : null}

        {result && !result.valid ? (
          <Card className="border-destructive/30 bg-destructive/5">
            <CardContent className="gap-1">
              <SectionTitle>No matching receipt</SectionTitle>
              <Caption>
                No provider-confirmed payment was found for that receipt number. Check the code
                with the payer.
              </Caption>
            </CardContent>
          </Card>
        ) : null}

        {openError ? (
          <Text accessibilityRole="alert" className="text-sm text-destructive">
            {openError}
          </Text>
        ) : null}

        <Button variant="outline" onPress={() => void openWebLedger()}>
          <Text className="font-medium text-foreground">Open full payment ledger</Text>
        </Button>
        <Link href="/admin" asChild>
          <Button variant="ghost">
            <Text className="font-medium text-foreground">Back to platform overview</Text>
          </Button>
        </Link>
      </ScrollView>
    </Screen>
  );
}

function ReceiptLine({
  label,
  value,
  mono = false,
}: {
  label: string;
  value?: string;
  mono?: boolean;
}) {
  return (
    <CardRow>
      <View className="flex-1 gap-0.5">
        <Caption>{label}</Caption>
        <Text
          className={
            mono
              ? 'break-all font-mono text-sm font-semibold text-foreground'
              : 'text-sm font-semibold text-foreground'
          }
        >
          {value || '—'}
        </Text>
      </View>
    </CardRow>
  );
}

function formatVerifiedAmount(result: MobileReceiptVerification): string | undefined {
  if (result.amount === undefined) return undefined;

  try {
    return new Intl.NumberFormat('en-UG', {
      style: 'currency',
      currency: result.currency || 'UGX',
    }).format(result.amount);
  } catch {
    return `${result.currency || 'UGX'} ${result.amount.toLocaleString('en-UG')}`;
  }
}
