import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Badge } from '@/components/ui/badge';
import { Button, FullWidthButton } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Text, Caption, ScreenSubtitle, SectionTitle } from '@/components/ui/text';
import { DirectionsPanel } from '@/features/map/directions-panel';
import { getListing } from '@/lib/catalogue';
import { colors } from '@/lib/colors';
import { formatCurrency } from '@/lib/format';
import { printPaymentReceipt } from '@/lib/print-receipt';
import {
  getMobileMapLocation,
  getMobileNavigation,
  getMobileSlots,
  getMobileViewingAccess,
  startMobileViewing,
  submitMobilePostViewingDecision,
  type MobileJourney,
  type MobileMapLocation,
  type MobileSlot,
} from '@/lib/viewings';

function slotPeriodFromTimestamp(timestamp: number): 'morning' | 'afternoon' | 'evening' {
  const hour = new Date(timestamp).getHours();
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  return 'evening';
}

/**
 * Booking a viewing on the phone.
 *
 * The same four steps as the web, and the same promise: a customer with no
 * account arranges a viewing in under a minute, pays by mobile money where
 * the listing charges a fee, and walks away with a reference and the
 * directions.
 *
 * The phone is where a viewing actually happens, so the last step is the one
 * that matters most: one tap opens turn-by-turn navigation to the address the
 * customer has paid for.
 */

/** How many days ahead a customer may book. */
const HORIZON_DAYS = 21;

/** The steps, in order. */
type Step = 'time' | 'details' | 'pay' | 'done';

export default function BookViewingScreen() {
  const router = useRouter();
  const { propertyId } = useLocalSearchParams<{ propertyId?: string }>();

  const [step, setStep] = useState<Step>('time');
  const [date, setDate] = useState<string | null>(null);
  const [slots, setSlots] = useState<MobileSlot[]>([]);
  const [slot, setSlot] = useState<MobileSlot | null>(null);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [provider, setProvider] = useState<'flutterwave' | 'mtn-momo' | 'airtel-money'>(
    'flutterwave',
  );

  const [journey, setJourney] = useState<MobileJourney | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * The map of the viewing.
   *
   * It is asked for with the customer's reference, so the server decides
   * whether the pin is the true address or an approximate point.
   */
  const [map, setMap] = useState<MobileMapLocation | null>(null);

  /** The listing being viewed. */
  const [listing, setListing] = useState<{
    id: string;
    title: string;
    viewingFee?: number;
    currency: string;
  } | null>(null);

  useEffect(() => {
    if (!propertyId) return;

    getListing(String(propertyId))
      .then((found) => {
        if (!found) return;

        setListing({
          id: found.id,
          title: found.title,
          viewingFee: found.viewingFee ?? 0,
          currency: found.currency,
        });
      })
      .catch(() => undefined);
  }, [propertyId]);

  const isFree = (listing?.viewingFee ?? 0) <= 0;

  /** The next three weeks, as local dates. */
  const dates = useMemo(() => {
    const today = new Date();
    const days: { key: string; label: string }[] = [];

    for (let offset = 1; offset <= HORIZON_DAYS; offset += 1) {
      const day = new Date(today);
      day.setDate(today.getDate() + offset);

      days.push({
        key: `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(
          day.getDate(),
        ).padStart(2, '0')}`,
        label: new Intl.DateTimeFormat('en-UG', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
        }).format(day),
      });
    }

    return days;
  }, []);

  /** Load the slots for the chosen date. */
  useEffect(() => {
    if (!date || !propertyId) return;

    let cancelled = false;

    getMobileSlots(String(propertyId), date)
      .then((result) => {
        if (cancelled) return;
        setSlots(result);
        setSlot(null);
      })
      .catch(() => {
        if (!cancelled) setSlots([]);
      });

    return () => {
      cancelled = true;
    };
  }, [date, propertyId]);

  /**
   * Load the map of the viewing.
   *
   * The gate on the address lives on the server, and only on the server: the
   * phone asks for the map view with the customer's reference, and the server
   * decides whether that reference entitles them to the true address or only
   * to an approximate point. Asking before the agent has confirmed is
   * therefore safe — an unconfirmed customer gets the approximate point with
   * the circle that shows how far it might be.
   */
  useEffect(() => {
    if (!journey?.accessCode || !propertyId) return;

    let cancelled = false;

    getMobileMapLocation(String(propertyId), undefined, journey.accessCode)
      .then((location) => {
        if (!cancelled) setMap(location);
      })
      .catch(() => {
        // The map is a convenience. The reference and the button below are
        // still there either way.
      });

    return () => {
      cancelled = true;
    };
  }, [journey?.accessCode, propertyId]);

  /** Arrange the viewing, and start the payment where there is one. */
  async function arrange() {
    if (!slot || !propertyId) return;

    setBusy(true);
    setError(null);

    const result = await startMobileViewing({
      propertyId: String(propertyId),
      scheduledFor: slot.start,
      slotEnd: slot.end,
      slot: slotPeriodFromTimestamp(slot.start),
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim() || undefined,
      provider,
      requestId: `mobile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
    });

    setBusy(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }

    setJourney(result.journey);
    setStep(result.journey.payment ? 'pay' : 'done');
  }

  /** Ask whether the money has arrived. */
  async function checkPayment() {
    if (!journey?.accessCode || !propertyId) return;

    setBusy(true);
    setError(null);

    const result = await getMobileViewingAccess(journey.accessCode, String(propertyId));

    setBusy(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }

    setJourney(result.journey);

    if (result.journey.confirmed) {
      setStep('done');
    }
  }

  /** Open the provider's checkout in the browser. */
  async function openCheckout() {
    const url = journey?.payment?.instruction?.url;

    if (!url) return;

    try {
      await Linking.openURL(url);
    } catch {
      setError('The checkout could not be opened. Check your connection and try again.');
    }
  }

  /** Open the route in Google Maps. */
  async function openDirections() {
    if (!propertyId || !journey) return;

    try {
      const navigation = await getMobileNavigation(String(propertyId), journey.accessCode);

      if (!navigation) {
        setError('The directions could not be worked out.');
        return;
      }

      const targetUrl =
        Platform.OS === 'web'
          ? navigation.webUrl || navigation.deepLink
          : navigation.deepLink || navigation.webUrl;
      await Linking.openURL(targetUrl);
    } catch {
      setError('The directions could not be worked out. Check your connection and try again.');
    }
  }

  if (!propertyId) {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={['top']}>
        <View className="flex-1 items-center justify-center gap-4 p-6">
          <Feather name="calendar" size={32} color={colors.mutedForeground} />
          <Text className="text-center text-sm text-muted-foreground">
            Choose a property first, and then book a viewing of it.
          </Text>
          <Button onPress={() => router.replace('/listings')}>
            <Text className="font-medium text-primary-foreground">Browse the listings</Text>
          </Button>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <ScrollView className="flex-1" contentContainerClassName="gap-6 p-4 pb-10">
        <View className="gap-1">
          <Text className="text-2xl font-bold text-foreground">Book a viewing</Text>
          {listing ? (
            <ScreenSubtitle>{listing.title}</ScreenSubtitle>
          ) : (
            <ScreenSubtitle>Pick the day, then the time.</ScreenSubtitle>
          )}
        </View>

        {/* The fee, stated before anything is committed. */}
        {listing ? (
          <View className="flex-row items-center gap-2">
            <Badge tone={isFree ? 'success' : 'brand'}>
              {isFree ? 'Free viewing' : `${formatCurrency(listing.viewingFee ?? 0)} viewing fee`}
            </Badge>
          </View>
        ) : null}

        {error ? (
          <View className="rounded-md border border-destructive bg-destructive/10 p-3">
            <Text className="text-sm text-destructive">{error}</Text>
          </View>
        ) : null}

        {/* 1 — When */}
        {step === 'time' ? (
          <View className="gap-4">
            <View className="gap-2">
              <SectionTitle>Which day?</SectionTitle>

              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View className="flex-row gap-2">
                  {dates.map((entry) => (
                    <Pressable
                      key={entry.key}
                      onPress={() => setDate(entry.key)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: date === entry.key }}
                    >
                      <Card className={date === entry.key ? 'border-primary' : undefined}>
                        <CardContent>
                          <Text className="text-sm font-semibold text-foreground">
                            {entry.label}
                          </Text>
                        </CardContent>
                      </Card>
                    </Pressable>
                  ))}
                </View>
              </ScrollView>
            </View>

            {date ? (
              <View className="gap-3">
                <SectionTitle>What time?</SectionTitle>

                {slots.filter((entry) => entry.available).length === 0 ? (
                  <Caption>There are no times free on that day. Try another day.</Caption>
                ) : (
                  <View className="gap-2">
                    {slots
                      .filter((entry) => entry.available)
                      .map((entry) => (
                        <Pressable
                          key={entry.id}
                          onPress={() => setSlot(entry)}
                          accessibilityRole="button"
                          accessibilityState={{ selected: slot?.start === entry.start }}
                        >
                          <Card
                            className={slot?.start === entry.start ? 'border-primary' : undefined}
                          >
                            <CardContent>
                              <Text className="text-sm font-semibold text-foreground">
                                {entry.label}
                              </Text>
                            </CardContent>
                          </Card>
                        </Pressable>
                      ))}
                  </View>
                )}
              </View>
            ) : null}

            <FullWidthButton size="lg" disabled={!slot} onPress={() => setStep('details')}>
              <Text className="font-medium text-primary-foreground">Continue</Text>
            </FullWidthButton>
          </View>
        ) : null}

        {/* 2 — Who */}
        {step === 'details' ? (
          <View className="gap-4">
            <View className="gap-1">
              <SectionTitle>How can we reach you?</SectionTitle>
              <Caption>No account needed. Just a name and a number.</Caption>
            </View>

            <Input
              label="Your name"
              value={name}
              onChangeText={setName}
              autoComplete="name"
              placeholder="e.g. Beino Mugisha"
            />

            <Input
              label="Phone number"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              autoComplete="tel"
              hint="Used for the confirmation and the payment."
              placeholder="0772 123 456"
            />

            <Input
              label={provider === 'flutterwave' ? 'Email' : 'Email (optional)'}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoComplete="email"
              hint={
                provider === 'flutterwave'
                  ? 'Flutterwave sends your receipt to this address.'
                  : undefined
              }
              placeholder="you@example.com"
            />

            {!isFree ? (
              <View className="gap-2">
                <SectionTitle>How would you like to pay?</SectionTitle>

                <View className="flex-row gap-2">
                  {[
                    { key: 'flutterwave' as const, label: 'Mobile money or card' },
                    { key: 'mtn-momo' as const, label: 'MTN Mobile Money' },
                    { key: 'airtel-money' as const, label: 'Airtel Money' },
                  ].map((option) => (
                    <Pressable
                      key={option.key}
                      className="flex-1"
                      onPress={() => setProvider(option.key)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: provider === option.key }}
                    >
                      <Card className={provider === option.key ? 'border-primary' : undefined}>
                        <CardContent>
                          <Text className="text-sm font-semibold text-foreground">
                            {option.label}
                          </Text>
                        </CardContent>
                      </Card>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}

            <View className="flex-row gap-3">
              <Button variant="outline" className="flex-1" onPress={() => setStep('time')}>
                <Text className="font-medium text-foreground">Back</Text>
              </Button>

              <FullWidthButton
                className="flex-1"
                disabled={
                  name.trim().length < 2 ||
                  phone.trim().length === 0 ||
                  (provider === 'flutterwave' && email.trim().length === 0) ||
                  busy
                }
                onPress={arrange}
              >
                <Text className="font-medium text-primary-foreground">
                  {busy
                    ? 'Arranging…'
                    : isFree
                      ? 'Request the viewing'
                      : `Pay ${formatCurrency(listing?.viewingFee ?? 0)}`}
                </Text>
              </FullWidthButton>
            </View>
          </View>
        ) : null}

        {/* 3 — Pay */}
        {step === 'pay' && journey?.payment ? (
          <View className="gap-4">
            <View className="gap-1">
              <SectionTitle>Almost there</SectionTitle>
              <Caption>
                {journey.payment.instruction?.kind === 'redirect'
                  ? 'Pay on the secure checkout. The slot is held for you while you do it.'
                  : 'Approve the payment on your phone. The slot is held for you while you do it.'}
              </Caption>
            </View>

            <Card>
              <CardContent className="gap-2">
                <View className="flex-row items-center justify-between">
                  <Caption>Viewing fee</Caption>
                  <Text className="text-lg font-bold text-foreground">
                    {formatCurrency(journey.payment.amount)}
                  </Text>
                </View>

                {journey.payment.instruction ? (
                  <Caption>{journey.payment.instruction.message}</Caption>
                ) : null}

                {journey.payment.instruction?.dial ? (
                  <Text className="text-sm font-semibold text-foreground">
                    Dial {journey.payment.instruction.dial} on your {journey.payment.providerLabel}{' '}
                    phone.
                  </Text>
                ) : null}
              </CardContent>
            </Card>

            {journey.payment.instruction?.kind === 'redirect' && journey.payment.instruction.url ? (
              <FullWidthButton size="lg" onPress={openCheckout}>
                <Text className="font-medium text-primary-foreground">
                  Pay securely with {journey.payment.providerLabel}
                </Text>
              </FullWidthButton>
            ) : null}

            {journey.receipt ? (
              <Card>
                <CardContent className="gap-2">
                  <Badge tone="success">Official system receipt</Badge>
                  <Text className="font-bold text-foreground">{journey.receipt.receiptNumber}</Text>
                  <Caption>
                    {formatCurrency(journey.receipt.amount)} · {journey.receipt.providerLabel}
                  </Caption>
                  <Caption>Payment reference: {journey.receipt.reference}</Caption>
                  <Button
                    variant="outline"
                    onPress={() =>
                      void printPaymentReceipt(
                        {
                          receiptNumber: journey.receipt!.receiptNumber,
                          reference: journey.receipt!.reference,
                          purpose: 'viewing-fee',
                          provider: journey.receipt!.providerLabel,
                          amount: journey.receipt!.amount,
                          currency: journey.receipt!.currency,
                          paidAt: journey.receipt!.paidAt,
                        },
                        listing?.title,
                      ).catch(() =>
                        setError('The receipt could not be opened for printing. Please try again.'),
                      )
                    }
                  >
                    <Text className="font-medium text-foreground">Print receipt</Text>
                  </Button>
                </CardContent>
              </Card>
            ) : null}

            <FullWidthButton size="lg" disabled={busy} onPress={checkPayment}>
              <Text className="font-medium text-primary-foreground">
                {busy ? 'Checking…' : 'I have paid'}
              </Text>
            </FullWidthButton>

            <Caption className="text-center">
              Your reference is {journey.accessCode}. Keep it — you show it when you arrive.
            </Caption>
            <FullWidthButton
              variant="outline"
              onPress={() =>
                router.push({ pathname: '/viewing-pass', params: { code: journey.accessCode } })
              }
            >
              <Text className="font-medium text-foreground">View this pass later</Text>
            </FullWidthButton>
          </View>
        ) : null}

        {/* 4 — Done */}
        {step === 'done' && journey ? (
          <View className="gap-4">
            <View className="flex-row items-center gap-3">
              <Feather name="check-circle" size={28} color={colors.brand} />
              <View className="flex-1">
                <Text className="text-lg font-bold text-foreground">
                  {journey.confirmed
                    ? 'Your viewing is confirmed'
                    : isFree
                      ? 'Your viewing is requested'
                      : 'Your viewing is booked'}
                </Text>
                <Caption>
                  {journey.confirmed
                    ? 'The address and the directions are yours.'
                    : isFree
                      ? 'The agent will confirm the slot shortly.'
                      : 'We are waiting for the payment to clear.'}
                </Caption>
              </View>
            </View>

            {journey.receipt ? (
              <Card>
                <CardContent className="gap-1.5">
                  <View className="flex-row items-center justify-between">
                    <Badge tone="success">Receipt confirmed</Badge>
                    <Caption>{journey.receipt.receiptNumber}</Caption>
                  </View>
                  <Text className="text-base font-bold text-foreground">
                    {formatCurrency(journey.receipt.amount)}
                  </Text>
                  <Caption>
                    {journey.receipt.providerLabel} · Ref {journey.receipt.reference}
                  </Caption>
                  <Button
                    variant="outline"
                    onPress={() =>
                      void printPaymentReceipt(
                        {
                          receiptNumber: journey.receipt!.receiptNumber,
                          reference: journey.receipt!.reference,
                          purpose: 'viewing-fee',
                          provider: journey.receipt!.providerLabel,
                          amount: journey.receipt!.amount,
                          currency: journey.receipt!.currency,
                          paidAt: journey.receipt!.paidAt,
                        },
                        listing?.title,
                      ).catch(() =>
                        setError('The receipt could not be opened for printing. Please try again.'),
                      )
                    }
                  >
                    <Text className="font-medium text-foreground">Print receipt</Text>
                  </Button>
                </CardContent>
              </Card>
            ) : null}

            <Card>
              <CardContent className="gap-1">
                <Caption className="uppercase tracking-wide">Your reference</Caption>
                <Text className="text-2xl font-bold tracking-widest text-foreground">
                  {journey.accessCode}
                </Text>
                <Caption>Show this at the gate.</Caption>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="gap-1">
                <Text className="text-sm font-semibold text-foreground">
                  {new Intl.DateTimeFormat('en-UG', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                  }).format(new Date(journey.slot.scheduledFor))}{' '}
                  at {journey.slot.period}
                </Text>

                {journey.agent.name ? (
                  <Caption>
                    {journey.agent.name}
                    {journey.agent.phone ? ` · ${journey.agent.phone}` : ''}
                  </Caption>
                ) : null}
              </CardContent>
            </Card>

            <Button
              variant="outline"
              onPress={() =>
                router.push({ pathname: '/viewing-pass', params: { code: journey.accessCode } })
              }
            >
              <Text className="font-medium text-foreground">View this pass later</Text>
            </Button>

            {map?.location ? (
              <View className="gap-3">
                <Card>
                  <CardContent className="gap-3">
                    {map.precision === 'approximate' ? (
                      <Caption>
                        The pin on the map is an approximate position — the circle around it shows
                        the area the property may really be in. The exact address opens once{' '}
                        {journey.isFree ? 'the agent confirms your slot' : 'your payment clears'}.
                      </Caption>
                    ) : null}

                    <DirectionsPanel
                      propertyId={String(propertyId)}
                      location={map.location}
                      meetingPoint={
                        map.meetingPoint
                          ? {
                              latitude: map.meetingPoint.latitude,
                              longitude: map.meetingPoint.longitude,
                              label: map.meetingPoint.label,
                            }
                          : null
                      }
                      accessCode={journey.accessCode}
                    />
                  </CardContent>
                </Card>

                <FullWidthButton size="lg" onPress={openDirections}>
                  <Feather name="navigation" size={16} color="#ffffff" />
                  <Text className="font-medium text-primary-foreground">
                    Open directions in Google Maps
                  </Text>
                </FullWidthButton>
              </View>
            ) : (
              <Card>
                <CardContent>
                  <Caption>
                    The exact address opens once{' '}
                    {journey.isFree ? 'the agent confirms your slot' : 'your payment clears'}. Your
                    reference brings this booking back at any time.
                  </Caption>
                </CardContent>
              </Card>
            )}

            {journey.confirmed ? (
              <Card>
                <CardContent className="gap-3">
                  <SectionTitle>After your visit</SectionTitle>
                  <Caption>
                    Ready to rent or buy {journey.property.title}, or want to explore another
                    property?
                  </Caption>
                  <FullWidthButton
                    disabled={busy}
                    onPress={async () => {
                      setBusy(true);
                      setError(null);
                      try {
                        const res = await submitMobilePostViewingDecision({
                          bookingId: journey.bookingId,
                          decision: 'ready-to-pay',
                          accessCode: journey.accessCode,
                        });
                        if (res.transactionId) {
                          router.push(`/deals/${res.transactionId}` as never);
                        } else {
                          setError(
                            'Agent and landlord notified! Sign in anytime to make final payment.',
                          );
                        }
                      } catch (err) {
                        setError(
                          err instanceof Error
                            ? err.message
                            : 'Could not notify the agent right now.',
                        );
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    <Text className="font-medium text-primary-foreground">Ready to Pay</Text>
                  </FullWidthButton>
                  <Button variant="outline" onPress={() => router.replace('/listings')}>
                    <Text className="font-medium text-foreground">
                      View Another Property — No extra fee with pass
                    </Text>
                  </Button>
                </CardContent>
              </Card>
            ) : null}

            <Button variant="outline" onPress={() => router.back()}>
              <Text className="font-medium text-foreground">Done</Text>
            </Button>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
