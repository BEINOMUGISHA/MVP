import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Badge } from '@/components/ui/badge';
import { Button, FullWidthButton } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Caption, ScreenSubtitle, SectionTitle } from '@/components/ui/text';
import { getListing } from '@/lib/catalogue';
import { colors } from '@/lib/colors';
import { formatCurrency } from '@/lib/format';
import {
  getMobileNavigation,
  getMobileSlots,
  getMobileViewingAccess,
  startMobileViewing,
  type MobileJourney,
  type MobileSlot,
} from '@/lib/viewings';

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
  const [provider, setProvider] = useState<'mtn-momo' | 'airtel-money'>('mtn-momo');

  const [journey, setJourney] = useState<MobileJourney | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  /** Arrange the viewing, and start the payment where there is one. */
  async function arrange() {
    if (!slot || !propertyId) return;

    setBusy(true);
    setError(null);

    const result = await startMobileViewing({
      propertyId: String(propertyId),
      scheduledFor: slot.start,
      slotEnd: slot.end,
      slot: 'morning',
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

  /** Open the route in Google Maps. */
  async function openDirections() {
    if (!propertyId || !journey) return;

    try {
      const navigation = await getMobileNavigation(String(propertyId), journey.accessCode);

      if (!navigation) {
        setError('The directions could not be worked out.');
        return;
      }

      await Linking.openURL(navigation.deepLink || navigation.webUrl);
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
              label="Email (optional)"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoComplete="email"
              placeholder="you@example.com"
            />

            {!isFree ? (
              <View className="gap-2">
                <SectionTitle>How would you like to pay?</SectionTitle>

                <View className="flex-row gap-2">
                  {[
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
                disabled={name.trim().length < 2 || phone.trim().length === 0 || busy}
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
                Approve the payment on your phone. The slot is held for you while you do it.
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

            <FullWidthButton size="lg" disabled={busy} onPress={checkPayment}>
              <Text className="font-medium text-primary-foreground">
                {busy ? 'Checking…' : 'I have paid'}
              </Text>
            </FullWidthButton>

            <Caption className="text-center">
              Your reference is {journey.accessCode}. Keep it — you show it when you arrive.
            </Caption>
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

            {journey.directionsUnlocked ? (
              <FullWidthButton size="lg" onPress={openDirections}>
                <Feather name="navigation" size={16} color="#ffffff" />
                <Text className="font-medium text-primary-foreground">Open directions</Text>
              </FullWidthButton>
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

            <Button variant="outline" onPress={() => router.back()}>
              <Text className="font-medium text-foreground">Done</Text>
            </Button>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
