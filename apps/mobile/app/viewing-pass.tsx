import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Platform, ScrollView, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Screen } from '@/components/ui/screen';
import { Caption, SectionTitle, Text } from '@/components/ui/text';
import { getMobileNavigation, getMobileViewingAccess, type MobileJourney } from '@/lib/viewings';

/** Look up a guest viewing with the reference code they were given. */
export default function ViewingPassScreen() {
  const { code: codeParam } = useLocalSearchParams<{ code?: string }>();
  return <ViewingPassContent key={codeParam ?? ''} codeParam={codeParam} />;
}

function ViewingPassContent({ codeParam }: { codeParam?: string }) {
  const router = useRouter();
  const [code, setCode] = useState(codeParam ?? '');
  const [journey, setJourney] = useState<MobileJourney | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(Boolean(codeParam));
  const [directionsBusy, setDirectionsBusy] = useState(false);

  async function lookup(value: string) {
    const normalized = value.trim().toUpperCase();
    if (!normalized) {
      setError('Enter the VW booking code from your confirmation.');
      return;
    }

    setBusy(true);
    setError(null);
    setJourney(null);
    const result = await getMobileViewingAccess(normalized);
    setBusy(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }

    setJourney(result.journey);
    setCode(result.journey.accessCode);
  }

  useEffect(() => {
    if (!codeParam) return;
    let active = true;
    void getMobileViewingAccess(codeParam.trim().toUpperCase())
      .then((result) => {
        if (!active) return;
        if (result.ok) {
          setJourney(result.journey);
          setCode(result.journey.accessCode);
        } else {
          setError(result.error);
        }
      })
      .catch(() => {
        if (active) setError('Your viewing could not be loaded. Please try again.');
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [codeParam]);

  async function openDirections() {
    if (!journey?.directionsUnlocked) return;
    setDirectionsBusy(true);
    setError(null);
    try {
      const navigation = await getMobileNavigation(journey.property.id, journey.accessCode);
      const url = Platform.OS === 'web' ? navigation?.webUrl : navigation?.deepLink;
      if (!url) {
        setError('Directions are not available right now. Please try again.');
        return;
      }
      await Linking.openURL(url);
    } catch {
      setError('Directions are not available right now. Please try again.');
    } finally {
      setDirectionsBusy(false);
    }
  }

  const status = journey?.confirmed
    ? 'Confirmed'
    : journey?.isFree
      ? 'Waiting for agency confirmation'
      : journey?.payment?.status === 'succeeded'
        ? 'Paid · waiting for agency confirmation'
        : 'Waiting for payment';

  return (
    <Screen>
      <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4 pb-10">
        <View className="gap-1">
          <SectionTitle>Find your viewing</SectionTitle>
          <Caption>
            Enter the VW code from your booking confirmation to check your time, payment status and
            directions. No sign-in needed.
          </Caption>
        </View>

        <Input
          label="Booking reference"
          value={code}
          onChangeText={(value) => setCode(value.toUpperCase())}
          placeholder="VW-ABCD-2345"
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          maxLength={40}
        />
        <Button disabled={busy || !code.trim()} onPress={() => void lookup(code)}>
          <Text className="font-medium text-primary-foreground">
            {busy ? 'Finding your viewing…' : 'Find my viewing'}
          </Text>
        </Button>

        {error ? <Caption className="text-destructive">{error}</Caption> : null}

        {journey ? (
          <Card>
            <CardContent className="gap-3">
              <View className="flex-row items-center justify-between gap-2">
                <Text className="flex-1 text-base font-bold text-foreground">
                  {journey.property.title}
                </Text>
                <Badge tone={journey.confirmed ? 'success' : 'warning'}>
                  {journey.confirmed ? 'Confirmed' : 'In progress'}
                </Badge>
              </View>
              <Caption>{status}</Caption>
              <CardRow>
                <Caption>Reference</Caption>
                <Text className="font-semibold text-foreground">{journey.accessCode}</Text>
              </CardRow>
              <CardRow>
                <Caption>Viewing time</Caption>
                <Text className="flex-1 text-right text-sm font-semibold text-foreground">
                  {new Intl.DateTimeFormat('en-UG', {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                    hour: 'numeric',
                    minute: '2-digit',
                  }).format(new Date(journey.slot.scheduledFor))}
                </Text>
              </CardRow>
              {journey.agent.name ? (
                <CardRow>
                  <Caption>Your agent</Caption>
                  <Text className="text-sm font-semibold text-foreground">
                    {journey.agent.phone
                      ? `${journey.agent.name} · ${journey.agent.phone}`
                      : journey.agent.name}
                  </Text>
                </CardRow>
              ) : null}
              {!journey.isFree ? (
                <CardRow>
                  <Caption>Viewing fee</Caption>
                  <Text className="text-sm font-semibold text-foreground">
                    {journey.payment?.status === 'succeeded' ? 'Paid' : 'Payment pending'}
                  </Text>
                </CardRow>
              ) : null}
              {journey.directionsUnlocked ? (
                <Button disabled={directionsBusy} onPress={() => void openDirections()}>
                  <Text className="font-medium text-primary-foreground">
                    {directionsBusy ? 'Opening directions…' : 'Open directions'}
                  </Text>
                </Button>
              ) : (
                <Caption>
                  Directions appear after the agency confirms your booking
                  {!journey.isFree ? ' and your payment clears' : ''}.
                </Caption>
              )}
            </CardContent>
          </Card>
        ) : null}

        <Button variant="outline" onPress={() => router.replace('/listings')}>
          <Text className="font-medium text-foreground">Browse properties</Text>
        </Button>
      </ScrollView>
    </Screen>
  );
}
