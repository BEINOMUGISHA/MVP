import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Linking, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Text, SectionTitle, Text as MutedText } from '@/components/ui/text';
import { DirectionsPanel } from '@/features/map/directions-panel';
import {
  acknowledgeMobileViewing,
  cancelMobileViewing,
  getMobileMapLocation,
  getMobileNavigation,
  getMobileViewing,
  submitMobileFeedback,
  submitMobilePostViewingDecision,
  type MobileMapLocation,
  type MobileViewing,
} from '@/lib/viewings';

/**
 * One viewing, on the phone.
 *
 * The address is the point of this screen, and it is only here because the
 * server decided this customer is entitled to it. A viewing that has not been
 * confirmed yet shows the same screen with the address withheld and a plain
 * explanation of why.
 */
export default function ViewingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [viewing, setViewing] = useState<MobileViewing | null>(null);
  const [decisionBusy, setDecisionBusy] = useState(false);

  /**
   * The map of the viewing.
   *
   * It is asked for with the booking, so the server decides whether the pin
   * is the true address or an approximate point. The phone draws what it is
   * given and decides nothing itself.
   */
  const [map, setMap] = useState<MobileMapLocation | null>(null);

  useEffect(() => {
    let cancelled = false;

    getMobileViewing(id ?? '').then((result) => {
      if (cancelled) return;

      setViewing(result);

      if (!result?.propertyId) return;

      getMobileMapLocation(result.propertyId, result.id)
        .then((location) => {
          if (!cancelled) setMap(location);
        })
        .catch(() => {
          // The map is a convenience. The address below is still there.
        });
    });

    return () => {
      cancelled = true;
    };
  }, [id]);

  if (!viewing) {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={['top']}>
        <View className="flex-1 justify-center p-4">
          <MutedText className="text-sm">Loading the viewing…</MutedText>
        </View>
      </SafeAreaView>
    );
  }

  /**
   * Hand the route to the Google Maps app.
   *
   * The deep link opens turn-by-turn navigation where the phone supports it;
   * the web link is the fallback for a handset without the app.
   */
  async function openDirections() {
    if (!viewing) return;

    try {
      const navigation = await getMobileNavigation(
        viewing.propertyId,
        undefined,
        'driving',
        viewing.id,
      );

      if (navigation) {
        const target =
          Platform.OS === 'web'
            ? navigation.webUrl || navigation.deepLink
            : navigation.deepLink || navigation.webUrl;
        await Linking.openURL(target);
        return;
      }

      if (viewing.navigationUrl) {
        await Linking.openURL(viewing.navigationUrl);
      } else {
        Alert.alert('No map', 'There is no map link for this viewing yet.');
      }
    } catch {
      Alert.alert('No map', 'Directions could not be opened right now.');
    }
  }

  /** Acknowledge the appointment. */
  async function acknowledge() {
    try {
      await acknowledgeMobileViewing(viewing!.id);
      setViewing({ ...viewing!, status: 'confirmed' });
    } catch (error) {
      Alert.alert(
        'Not saved',
        error instanceof Error ? error.message : 'The appointment could not be acknowledged.',
      );
    }
  }

  /** Cancel the viewing. */
  function cancel() {
    Alert.alert('Cancel this viewing?', 'Your credit comes back to your wallet.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Cancel the viewing',
        style: 'destructive',
        onPress: async () => {
          try {
            await cancelMobileViewing(viewing!.id, 'Cancelled from the app.');
            setViewing({ ...viewing!, status: 'cancelled' });
          } catch (error) {
            Alert.alert(
              'Not saved',
              error instanceof Error ? error.message : 'The viewing could not be cancelled.',
            );
          }
        },
      },
    ]);
  }

  /** Leave feedback. */
  function rate() {
    Alert.alert('How was the viewing?', 'Pick a rating.', [
      ...[5, 4, 3, 2, 1].map((value) => ({
        text: `${value} out of 5`,
        onPress: async () => {
          try {
            await submitMobileFeedback({ bookingId: viewing!.id, rating: value });
            Alert.alert('Thank you', 'Your feedback has been sent to the agent.');
          } catch (error) {
            Alert.alert(
              'Not sent',
              error instanceof Error ? error.message : 'The feedback could not be sent.',
            );
          }
        },
      })),
      { text: 'Not now', style: 'cancel' },
    ]);
  }

  const canAcknowledge = viewing.status === 'confirmed';
  const canCancel = ['requested', 'confirmed', 'rescheduled'].includes(viewing.status);
  const canRate = viewing.status === 'completed';
  const canDecideAfterViewing = ['confirmed', 'in-progress', 'completed'].includes(viewing.status);

  async function handlePostViewingDecision(decision: 'ready-to-pay' | 'view-another') {
    if (!viewing || decisionBusy) return;
    setDecisionBusy(true);
    try {
      const result = await submitMobilePostViewingDecision({
        bookingId: viewing.id,
        decision,
      });

      if (decision === 'ready-to-pay') {
        Alert.alert(
          'Agent & landlord notified',
          result.landlordNotified
            ? 'Both your agent and the landlord have been notified that you are ready to pay.'
            : 'Your agent has been notified and will prepare your final payment & agreement.',
        );
        if (result.transactionId) {
          router.push(`/deals/${result.transactionId}` as never);
        }
      } else {
        Alert.alert(
          'Explore another property',
          result.noExtraFeeEligible
            ? `You have ${result.creditsRemaining} viewing pass credit remaining — no extra viewing fee required.`
            : 'Choose another property to view.',
        );
        router.replace('/listings');
      }
    } catch (error) {
      Alert.alert('Could not update', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setDecisionBusy(false);
    }
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4 pb-10">
        <View className="gap-1">
          <Text className="text-xl font-semibold text-foreground">{viewing.propertyTitle}</Text>
          <MutedText className="text-sm">
            {new Date(viewing.scheduledFor).toLocaleString('en-UG', {
              dateStyle: 'medium',
              timeStyle: 'short',
            })}
          </MutedText>
          <MutedText className="text-xs uppercase tracking-wide text-muted-foreground">
            {viewing.status}
          </MutedText>
        </View>

        {/* The address */}
        <Card>
          <CardContent className="gap-2">
            <Text className="text-base font-semibold text-foreground">Where to go</Text>

            {viewing.isExact && viewing.address ? (
              <MutedText className="text-sm">{viewing.address}</MutedText>
            ) : (
              <MutedText className="text-sm">
                The exact address opens up once the agent has confirmed your appointment.
              </MutedText>
            )}

            {viewing.meetingPoint ? (
              <MutedText className="text-sm">
                Meet at {viewing.meetingPoint.label}
                {viewing.meetingPoint.instructions ? ` — ${viewing.meetingPoint.instructions}` : ''}
              </MutedText>
            ) : null}

            {viewing.isExact ? (
              <Button onPress={openDirections}>
                <Text className="font-medium text-primary-foreground">Open in Google Maps</Text>
              </Button>
            ) : null}
          </CardContent>
        </Card>

        {/* The map and the route. */}
        {map?.location ? (
          <Card>
            <CardContent className="gap-3">
              <DirectionsPanel
                propertyId={viewing.propertyId}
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
                bookingId={viewing.id}
              />
            </CardContent>
          </Card>
        ) : null}

        {/* The agent */}
        {viewing.agentName ? (
          <Card>
            <CardContent className="gap-2">
              <Text className="text-base font-semibold text-foreground">Your agent</Text>
              <MutedText className="text-sm">{viewing.agentName}</MutedText>

              {viewing.agentPhone ? (
                <Button
                  variant="outline"
                  onPress={() => Linking.openURL(`tel:${viewing.agentPhone}`)}
                >
                  <Text className="font-medium text-foreground">Call the agent</Text>
                </Button>
              ) : null}
            </CardContent>
          </Card>
        ) : null}

        {/* Step 09-10: Choose after viewing */}
        {canDecideAfterViewing ? (
          <Card>
            <CardContent className="gap-2.5">
              <SectionTitle>Choose after viewing</SectionTitle>
              <MutedText className="text-xs text-muted-foreground">
                Tell the agent and landlord whether you are ready to proceed with final payment or
                wish to view another property.
              </MutedText>
              <Button
                disabled={decisionBusy}
                onPress={() => void handlePostViewingDecision('ready-to-pay')}
              >
                <Text className="font-medium text-primary-foreground">Ready to Pay</Text>
              </Button>
              <Button
                variant="outline"
                disabled={decisionBusy}
                onPress={() => void handlePostViewingDecision('view-another')}
              >
                <Text className="font-medium text-foreground">
                  View Another Property — No extra viewing fee
                </Text>
              </Button>
            </CardContent>
          </Card>
        ) : null}

        {/* The actions */}
        <View className="gap-2">
          {canAcknowledge ? (
            <Button onPress={acknowledge}>
              <Text className="font-medium text-primary-foreground">I will be there</Text>
            </Button>
          ) : null}

          {canRate ? (
            <Button variant="outline" onPress={rate}>
              <Text className="font-medium text-foreground">Leave feedback</Text>
            </Button>
          ) : null}

          {canCancel ? (
            <Button variant="destructive" onPress={cancel}>
              <Text className="font-medium text-primary-foreground">Cancel the viewing</Text>
            </Button>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
