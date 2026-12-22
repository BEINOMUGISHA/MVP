import { Link, useFocusEffect } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import { useCallback, useState } from 'react';
import { Modal, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { presentInAppPaymentMethod } from '@webinfo-net/shared';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Caption, Text, Text as MutedText } from '@/components/ui/text';
import { FaultForm } from '@/features/tenancy/fault-form';
import { PaymentSheet } from '@/features/tenancy/payment-sheet';
import {
  answerRenewal,
  getMobileInvoices,
  getMobileLeases,
  getMobileMaintenanceRequests,
  getMobileNotifications,
  getMobilePayments,
  getMobileRenewals,
  reportMobileFault,
  type MobileInvoice,
  type MobileLease,
  type MobileMaintenanceRequest,
  type MobileNotification,
  type MobilePayment,
  type MobileRenewal,
} from '@/lib/tenancy';

/**
 * The tenant's tenancy.
 *
 * The screen answers the two questions a tenant actually has: where do I
 * live, and what do I owe. Everything else — the invoices, the payments, the
 * faults they reported and what the agency has told them — sits underneath
 * those, in the order somebody would look for it.
 */
export default function TenancyScreen() {
  const [leases, setLeases] = useState<MobileLease[]>([]);
  const [invoices, setInvoices] = useState<MobileInvoice[]>([]);
  const [payments, setPayments] = useState<MobilePayment[]>([]);
  const [requests, setRequests] = useState<MobileMaintenanceRequest[]>([]);
  const [notifications, setNotifications] = useState<MobileNotification[]>([]);
  const [renewals, setRenewals] = useState<MobileRenewal[]>([]);
  const [loading, setLoading] = useState(true);
  const [leasesLoaded, setLeasesLoaded] = useState(false);
  const [loadIssues, setLoadIssues] = useState<string[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [faultSheet, setFaultSheet] = useState(false);
  const [payingInvoice, setPayingInvoice] = useState<MobileInvoice | null>(null);

  /**
   * Load the tenancy whenever the screen comes back into focus.
   *
   * The split into what is coming and what has been is made here rather than
   * during the render, so that the clock is read once per load.
   */
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      setLoading(true);
      setLoadIssues([]);

      const load = async () => {
        try {
          const results = await Promise.allSettled([
            getMobileLeases(),
            getMobileInvoices(),
            getMobilePayments(),
            getMobileMaintenanceRequests(),
            getMobileNotifications(),
            getMobileRenewals(),
          ]);
          if (cancelled) return;

          const issues: string[] = [];
          const [
            leaseResult,
            invoiceResult,
            paymentResult,
            requestResult,
            notificationResult,
            renewalResult,
          ] = results;

          if (leaseResult.status === 'fulfilled') {
            setLeases(leaseResult.value);
            setLeasesLoaded(true);
            if (leaseResult.value.some((lease) => lease.summaryUnavailable)) {
              issues.push('rent balance');
            }
          } else {
            issues.push('lease and rent details');
          }
          if (invoiceResult.status === 'fulfilled') setInvoices(invoiceResult.value);
          else issues.push('invoices');
          if (paymentResult.status === 'fulfilled') setPayments(paymentResult.value);
          else issues.push('payment history');
          if (requestResult.status === 'fulfilled') setRequests(requestResult.value);
          else issues.push('maintenance requests');
          if (notificationResult.status === 'fulfilled') setNotifications(notificationResult.value);
          else issues.push('agency messages');
          if (renewalResult.status === 'fulfilled') setRenewals(renewalResult.value);
          else issues.push('renewal offers');

          setLoadIssues(issues);
        } catch {
          if (!cancelled) setLoadIssues(['tenancy details']);
        } finally {
          if (!cancelled) setLoading(false);
        }
      };

      void load();

      return () => {
        cancelled = true;
      };
      // The refresh token intentionally recreates this callback after a successful in-screen write.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [refreshKey]),
  );

  const lease = leases[0];
  const unread = notifications.filter((notification) => !notification.isRead);
  const openRequests = requests.filter((request) => request.status !== 'resolved');
  const liveRenewals = renewals.filter((renewal) => renewal.status === 'proposed');

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <ScrollView className="flex-1" contentContainerClassName="gap-6 p-4 pb-10">
        <View className="gap-1">
          <Text className="font-display text-[30px] leading-9 font-extrabold tracking-tight text-foreground">
            My tenancy
          </Text>
          <MutedText className="text-sm">
            Where you live, what you owe, and what has happened since.
          </MutedText>
        </View>

        {loading ? <MutedText className="text-sm">Loading your tenancy…</MutedText> : null}

        {loadIssues.length > 0 ? (
          <Card className="border-warning/40 bg-warning/10">
            <CardContent className="gap-3">
              <Text className="text-sm font-semibold text-foreground">
                {leasesLoaded
                  ? 'Some tenancy details could not be refreshed'
                  : 'We could not confirm your tenancy'}
              </Text>
              <MutedText className="text-sm">
                {leasesLoaded
                  ? `These details are temporarily unavailable: ${loadIssues.join(', ')}.`
                  : 'Your lease lookup failed, so we will not show a no-tenancy message. Check your connection and try again.'}
              </MutedText>
              <Button
                variant="outline"
                disabled={loading}
                onPress={() => setRefreshKey((key) => key + 1)}
              >
                <Text className="font-medium text-foreground">Try again</Text>
              </Button>
            </CardContent>
          </Card>
        ) : null}

        {!loading && leasesLoaded && !lease ? (
          <Card className="border-primary/20 bg-accent">
            <CardContent className="gap-3">
              <Text className="text-base font-semibold text-foreground">Welcome, tenant</Text>
              <MutedText className="text-sm">
                Your agency links your account to a tenancy. Once linked, your lease, rent and
                maintenance will appear here.
              </MutedText>
              <Link href="/support" asChild>
                <Button>
                  <Text className="font-medium text-primary-foreground">Ask for help</Text>
                </Button>
              </Link>
              <Link href="/guide" asChild>
                <Button variant="outline">
                  <Text className="font-medium text-foreground">Take the quick guide</Text>
                </Button>
              </Link>
            </CardContent>
          </Card>
        ) : null}

        {/* The balance comes first: it is what a tenant opens the app for. */}
        {lease ? (
          <View className="overflow-hidden rounded-[24px] bg-[#102b25] px-5 py-5">
            <View className="absolute -right-12 -top-20 size-52 rounded-full border border-white/10 bg-white/[0.03]" />
            <View className="relative gap-4">
              <View className="flex-row items-start justify-between gap-4">
                <View className="flex-1 gap-1">
                  <Caption className="font-semibold uppercase tracking-widest text-emerald-100/70">
                    Rent and home
                  </Caption>
                  <Text className="font-display text-xl font-bold text-white">
                    {lease.propertyTitle ?? 'Your home'}
                  </Text>
                  {lease.propertyAddress ? (
                    <Caption className="text-emerald-50/75">{lease.propertyAddress}</Caption>
                  ) : null}
                </View>
                <View className="size-10 items-center justify-center rounded-xl bg-white/10">
                  <Feather name="home" size={19} color="#d8f1ad" />
                </View>
              </View>

              <View className="border-t border-white/15 pt-3">
                <Caption className="text-emerald-100/70">Outstanding balance</Caption>
                {lease.summary ? (
                  <>
                    <Text className="mt-1 font-display text-[30px] font-extrabold tracking-tight text-white">
                      UGX {lease.summary.totalOutstanding.toLocaleString('en-UG')}
                    </Text>
                    <Text className="mt-1 text-sm font-medium text-[#d8f1ad]">
                      {lease.summary.periodsInArrears > 0
                        ? `${lease.summary.periodsInArrears} period${lease.summary.periodsInArrears === 1 ? '' : 's'} behind`
                        : 'You are up to date'}
                    </Text>
                  </>
                ) : (
                  <MutedText className="mt-2 text-sm text-emerald-50/80">
                    Rent balance unavailable. Refresh before making a payment.
                  </MutedText>
                )}
              </View>

              <View className="flex-row flex-wrap justify-between gap-x-4 gap-y-2 border-t border-white/15 pt-3">
                <View className="gap-0.5">
                  <Caption className="text-emerald-100/65">Monthly rent</Caption>
                  <Text className="text-sm font-semibold text-white">
                    UGX {lease.rentAmount.toLocaleString('en-UG')}
                  </Text>
                </View>
                <View className="gap-0.5">
                  <Caption className="text-emerald-100/65">Due each month</Caption>
                  <Text className="text-sm font-semibold text-white">
                    {lease.dueDayOfMonth}
                    {lease.dueDayOfMonth === 1 ? 'st' : 'th'}
                  </Text>
                </View>
              </View>
            </View>
          </View>
        ) : null}

        {/* A renewal offer, if there is one waiting for an answer. */}
        {liveRenewals.map((renewal) => (
          <Card key={renewal.id}>
            <CardContent className="gap-3">
              <Text className="text-base font-semibold text-foreground">
                Your lease can be renewed
              </Text>
              <MutedText className="text-sm">
                It can run on to {new Date(renewal.proposedEndDate).toLocaleDateString('en-GB')} at
                UGX {renewal.proposedRent.toLocaleString('en-UG')} a month.
              </MutedText>

              <View className="flex-row gap-3">
                <Button
                  className="flex-1"
                  onPress={() => {
                    void answerRenewal(renewal.id, 'accepted');
                  }}
                >
                  <Text className="font-medium text-primary-foreground">Accept</Text>
                </Button>

                <Button
                  className="flex-1"
                  variant="outline"
                  onPress={() => {
                    void answerRenewal(renewal.id, 'declined');
                  }}
                >
                  <Text className="font-medium text-foreground">Decline</Text>
                </Button>
              </View>
            </CardContent>
          </Card>
        ))}

        {unread.length > 0 ? (
          <Card>
            <CardContent className="gap-2">
              <Text className="text-base font-semibold text-foreground">From your agency</Text>

              {unread.slice(0, 3).map((notification) => (
                <View key={notification.id} className="gap-0.5">
                  <Text className="text-sm font-medium text-foreground">{notification.title}</Text>
                  <MutedText className="text-xs">{notification.body}</MutedText>
                </View>
              ))}
            </CardContent>
          </Card>
        ) : null}

        {openRequests.length > 0 ? (
          <View className="gap-3">
            <Text className="text-lg font-semibold text-foreground">Your faults</Text>

            {openRequests.map((request) => (
              <Card key={request.id}>
                <CardContent className="gap-1">
                  <Text className="text-base font-semibold text-foreground">{request.title}</Text>
                  <MutedText className="text-xs uppercase tracking-wide text-muted-foreground">
                    {request.category} · {request.status}
                  </MutedText>
                  <MutedText className="text-xs">
                    Reported{' '}
                    {new Date(request.createdAt).toLocaleDateString('en-GB', {
                      dateStyle: 'medium',
                    })}
                  </MutedText>
                </CardContent>
              </Card>
            ))}
          </View>
        ) : null}

        {lease ? (
          <Button variant="outline" onPress={() => setFaultSheet(true)}>
            <Text className="font-medium text-foreground">Report a fault</Text>
          </Button>
        ) : null}

        {invoices.length > 0 ? (
          <View className="gap-3">
            <Text className="text-lg font-semibold text-foreground">Your bills</Text>

            {invoices.map((invoice) => (
              <Card key={invoice.id}>
                <CardContent className="gap-1">
                  <View className="flex-row justify-between">
                    <Text className="text-base font-semibold text-foreground">
                      {invoice.periodKey ?? invoice.invoiceNumber}
                    </Text>
                    <Text className="text-base font-semibold text-foreground">
                      UGX {invoice.amount.toLocaleString('en-UG')}
                    </Text>
                  </View>

                  <MutedText className="text-xs uppercase tracking-wide text-muted-foreground">
                    {invoice.status}
                  </MutedText>

                  {invoice.balance > 0 ? (
                    <MutedText className="text-xs">
                      UGX {invoice.balance.toLocaleString('en-UG')} still owing
                    </MutedText>
                  ) : null}

                  {invoice.balance > 0 ? (
                    <Button
                      variant="outline"
                      onPress={() => {
                        setPayingInvoice(invoice);
                      }}
                    >
                      <Text className="font-medium text-foreground">Pay this bill</Text>
                    </Button>
                  ) : null}
                </CardContent>
              </Card>
            ))}
          </View>
        ) : null}

        {payments.length > 0 ? (
          <View className="gap-3">
            <Text className="text-lg font-semibold text-foreground">Your payments</Text>

            {payments.slice(0, 6).map((payment) => (
              <Card key={payment.id}>
                <CardContent className="gap-1">
                  <View className="flex-row justify-between">
                    <Text className="text-base font-medium text-foreground">
                      UGX {payment.amount.toLocaleString('en-UG')}
                    </Text>
                    <Text className="text-xs uppercase tracking-wide text-muted-foreground">
                      {presentInAppPaymentMethod(payment.method)}
                    </Text>
                  </View>
                  <MutedText className="text-xs">
                    {payment.periodKey ?? payment.kind} ·{' '}
                    {new Date(payment.createdAt).toLocaleDateString('en-GB', {
                      dateStyle: 'medium',
                    })}
                  </MutedText>
                </CardContent>
              </Card>
            ))}
          </View>
        ) : null}

        <Link href="/viewings" asChild>
          <Button variant="outline">
            <Text className="font-medium text-foreground">My viewings</Text>
          </Button>
        </Link>
      </ScrollView>

      {payingInvoice ? (
        <Modal
          visible
          animationType="slide"
          transparent
          onRequestClose={() => setPayingInvoice(null)}
        >
          <View className="flex-1 justify-end bg-black/40">
            <View className="max-h-[90%] rounded-t-2xl bg-background">
              <PaymentSheet
                invoice={{ id: payingInvoice.id, amount: payingInvoice.balance }}
                onDismiss={() => setPayingInvoice(null)}
                onPaid={() => setRefreshKey((key) => key + 1)}
              />
            </View>
          </View>
        </Modal>
      ) : null}

      {lease ? (
        <Modal
          visible={faultSheet}
          animationType="slide"
          transparent
          onRequestClose={() => setFaultSheet(false)}
        >
          <View className="flex-1 justify-end bg-black/40">
            <View className="max-h-[90%] rounded-t-2xl bg-background">
              <FaultForm
                lease={lease}
                onDismiss={() => setFaultSheet(false)}
                onReport={async (input) => {
                  if (!lease.agencyId || !lease.propertyId || !lease.tenantId) {
                    throw new Error('Your tenancy could not be read, so the report was not sent.');
                  }

                  await reportMobileFault({
                    agencyId: lease.agencyId,
                    propertyId: lease.propertyId,
                    tenantId: lease.tenantId,
                    ...input,
                  });

                  setFaultSheet(false);
                  setRequests(await getMobileMaintenanceRequests());
                }}
              />
            </View>
          </View>
        </Modal>
      ) : null}
    </SafeAreaView>
  );
}
