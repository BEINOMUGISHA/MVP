import { useState } from 'react';
import { Alert, Linking, Platform, Pressable, Text, View } from 'react-native';
import { travelMode, TRAVEL_MODES } from '@webinfo-net/shared';
import type { RouteMode, RouteSummary } from '@webinfo-net/shared';
import Feather from '@expo/vector-icons/Feather';
import { Circle, Path, Svg } from 'react-native-svg';

import { Button, FullWidthButton } from '@/components/ui/button';
import { Caption, SectionTitle } from '@/components/ui/text';
import {
  browserDirections,
  googleMapsKey,
  loadGoogleMaps,
} from '@/features/map/google-maps-browser';
import ViewingMap from '@/features/map/viewing-map';
import { getMobileDirections, getMobileNavigation } from '@/lib/viewings';
import type { MobileMapPoint } from '@/lib/viewings';

/**
 * The route to a viewing, on the phone.
 *
 * This is the same panel the website shows, in the same order and with the
 * same three ways of travelling: by car, by boda-boda, or on foot. A customer
 * who moves between the website and the app sees the same screen.
 *
 * ## Where the route is worked out
 *
 * On the server, with the secret key, because the destination is the thing
 * being protected: a customer who is not entitled to the exact address is
 * routed to the approximate point instead — the same journey, with the last
 * few hundred metres of it withheld.
 *
 * In a browser the route is worked out in the browser first, exactly as the
 * website does it, and the server is the fallback. Both draw the same line.
 * The order is the same on both platforms: the browser needs no API switched
 * on beyond the Maps JavaScript API, so it succeeds more often, and the server
 * is what is left when the browser cannot answer.
 *
 * The button that opens Google Maps does not depend on any of that. It is a
 * link with the right travel mode in it, so it works whether or not a route
 * could be worked out, and it is what the customer actually uses on the day:
 * the Maps app knows where they are without being told.
 */
export interface DirectionsPanelProps {
  /** The listing being viewed. */
  propertyId: string;
  /** The point the route leads to. */
  location: MobileMapPoint | null;
  /** Where the agent will meet the customer. */
  meetingPoint?: { latitude: number; longitude: number; label: string } | null;
  /** The reference a customer with no account was given. */
  accessCode?: string;
  /** The booking, when the customer is asking about one. */
  bookingId?: string;
}

/** The icon for each way of travelling. */
const MODE_ICONS = {
  driving: { library: 'car' as const },
  'boda-boda': { library: 'motorcycle' as const },
  walking: { library: 'feather' as const, name: 'user' },
} as const;

function CarIcon({ color, size }: { color: string; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="6.25" cy="17.5" r="2.25" stroke={color} strokeWidth={1.8} />
      <Circle cx="17.75" cy="17.5" r="2.25" stroke={color} strokeWidth={1.8} />
      <Path
        d="m4 17.5-1-1v-4l1.5-1.5 2-5h11l2 5 1.5 1.5v4l-1 1h-1.5m-11.5 0h7m-10-5.5h15m-11.5-6 1.5 6m4-6 1.5 6"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function MotorcycleIcon({ color, size }: { color: string; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="5.5" cy="17.5" r="3.25" stroke={color} strokeWidth={1.8} />
      <Circle cx="18.5" cy="17.5" r="3.25" stroke={color} strokeWidth={1.8} />
      <Path
        d="m5.5 17.5 4-6h3.2l2.4 3.2h3.4m-9-3.2-1-2.2h-2m5.2 2.2 2.1 3.2-4.1 3.8m4.1-3.8h4.7l1.2 2.8m-3.8-7.2h2.4l1.2 2"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/**
 * Where the customer is, if the device will say.
 *
 * A browser will. A phone will not without a location library, which this
 * build does not carry — and it does not need to: Google Maps knows where the
 * customer is without being told, so the route is drawn there.
 */
async function currentPosition(): Promise<{ latitude: number; longitude: number } | null> {
  const geolocation = globalThis.navigator?.geolocation;

  if (!geolocation) return null;

  return await new Promise((resolve) => {
    geolocation.getCurrentPosition(
      (position) =>
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
    );
  });
}

export function DirectionsPanel({
  propertyId,
  location,
  meetingPoint,
  accessCode,
  bookingId,
}: DirectionsPanelProps) {
  const [mode, setMode] = useState<RouteMode>('driving');
  const [route, setRoute] = useState<RouteSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * The route from where the customer is to the viewing.
   *
   * In a browser the route is worked out with the Maps JavaScript API, as the
   * website does it, because that needs nothing switched on in Google Cloud
   * beyond the API the map itself already needs. On a handset there is no such
   * API in the page, so the server works it out with the secret key instead.
   *
   * Either way the destination is the point the server has already decided
   * this viewer may see, so nothing new is revealed by working the route out
   * here.
   */
  async function findRouteFor(origin: {
    latitude: number;
    longitude: number;
  }): Promise<RouteSummary | null> {
    if (Platform.OS === 'web') {
      const key = googleMapsKey();
      const destination = location
        ? { latitude: location.latitude, longitude: location.longitude }
        : null;

      if (key && destination) {
        try {
          await loadGoogleMaps(key);

          return await browserDirections({ origin, destination, mode });
        } catch {
          // The browser could not do it. The server still might.
        }
      }
    }

    return await getMobileDirections(propertyId, origin, accessCode, mode, bookingId);
  }

  /** Work out the route. */
  async function findRoute() {
    setBusy(true);
    setError(null);

    try {
      const origin = await currentPosition();

      if (!origin) {
        throw new Error(
          'This device cannot share your position. Open Google Maps to see the route from where you are.',
        );
      }

      const drawn = await findRouteFor(origin);

      if (!drawn) {
        throw new Error('The route could not be worked out on this deployment.');
      }

      setRoute(drawn);
    } catch (caught) {
      /**
       * Fall back to Google Maps.
       *
       * A route that cannot be worked out here is still a route, and the
       * Google Maps app knows where the customer is without being told. So
       * the customer still gets turn-by-turn navigation — which is the thing
       * the button promised — rather than an error.
       */
      const reason =
        caught instanceof Error && caught.message
          ? caught.message
          : 'The route could not be worked out.';

      setError(`${reason} Opening Google Maps instead.`);

      await openInGoogleMaps();
    } finally {
      setBusy(false);
    }
  }

  /**
   * Hand the route to Google Maps.
   *
   * The deep link opens turn-by-turn navigation where the phone supports it;
   * the web link is the fallback for a handset without the app. Either way
   * the customer sees the route from where they are, because the Maps app
   * knows that without being told.
   */
  async function openInGoogleMaps() {
    try {
      const navigation = await getMobileNavigation(propertyId, accessCode, mode, bookingId);

      if (!navigation) {
        Alert.alert('No map', 'There is no map link for this viewing yet.');
        return;
      }

      try {
        await Linking.openURL(navigation.deepLink);
      } catch {
        await Linking.openURL(navigation.webUrl);
      }
    } catch {
      Alert.alert('No map', 'The directions could not be worked out. Please try again.');
    }
  }

  /** Pick another way of travelling. */
  function chooseMode(next: RouteMode) {
    setMode(next);
    setRoute(null);
    setError(null);
  }

  const distance = route ? Math.round(route.distanceMeters / 10) * 10 : 0;
  const minutes = route ? Math.max(1, Math.round(route.durationSeconds / 60)) : 0;
  const travel = travelMode(mode);

  return (
    <View className="gap-4">
      <View className="gap-1">
        <SectionTitle>Your directions</SectionTitle>
        <Caption>Pick how you are getting there.</Caption>
      </View>

      {/* The three ways of travelling. */}
      <View className="flex-row gap-2">
        {TRAVEL_MODES.map((option) => {
          const active = mode === option.mode;
          const icon = MODE_ICONS[option.mode];

          return (
            <Pressable
              key={option.mode}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => chooseMode(option.mode)}
              className={`flex-1 items-center gap-1 rounded-xl border px-2 py-2.5 ${
                active ? 'border-primary bg-primary' : 'border-border bg-background'
              }`}
            >
              {icon.library === 'car' ? (
                <CarIcon size={18} color={active ? '#ffffff' : '#6b7280'} />
              ) : icon.library === 'motorcycle' ? (
                <MotorcycleIcon size={18} color={active ? '#ffffff' : '#6b7280'} />
              ) : (
                <Feather
                  name={icon.name as never}
                  size={18}
                  color={active ? '#ffffff' : '#6b7280'}
                />
              )}
              <Text
                className={`text-[11px] font-semibold ${active ? 'text-primary-foreground' : 'text-muted-foreground'}`}
              >
                {option.mode === 'driving' ? 'Car' : option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {error ? (
        <View className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3">
          <Text className="text-xs text-amber-900">{error}</Text>
        </View>
      ) : null}

      {route ? (
        <View className="gap-2 rounded-xl border border-border bg-background p-4">
          <View className="flex-row flex-wrap items-center gap-2">
            <View className="rounded-full bg-accent px-3 py-1">
              <Text className="text-xs font-semibold text-accent-foreground">
                {distance >= 1000 ? `${(distance / 1000).toFixed(1)} km` : `${distance} m`}
              </Text>
            </View>
            <View className="rounded-full border border-border px-3 py-1">
              <Text className="text-xs font-medium text-muted-foreground">
                about {minutes} min {travel.label.toLowerCase()}
              </Text>
            </View>
          </View>

          {route.steps.length > 0 ? (
            <View className="gap-2">
              {route.steps.slice(0, 6).map((step, index) => (
                <View key={`${step.instruction}-${index}`} className="flex-row gap-3">
                  <View className="h-5 w-5 items-center justify-center rounded-full bg-muted">
                    <Text className="text-[10px] font-bold text-muted-foreground">{index + 1}</Text>
                  </View>
                  <Text className="flex-1 text-xs text-foreground">{step.instruction}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      {/* The map. */}
      {location ? (
        <View className="overflow-hidden rounded-xl border border-border">
          <ViewingMap
            pins={[
              {
                id: propertyId,
                latitude: location.latitude,
                longitude: location.longitude,
                title: 'The property',
              },
            ]}
            radiusMeters={location.precision === 'approximate' ? location.radiusMeters : undefined}
            polyline={route?.polyline}
            meetingPoint={meetingPoint}
          />
        </View>
      ) : null}

      <View className="gap-2">
        <Button variant="outline" onPress={findRoute} disabled={busy}>
          <Feather name="navigation" size={16} color="#0f766e" />
          <Text className="font-medium text-foreground">
            {busy ? 'Finding you…' : 'Get directions'}
          </Text>
        </Button>

        <FullWidthButton onPress={openInGoogleMaps}>
          <Feather name="navigation" size={16} color="#ffffff" />
          <Text className="font-medium text-primary-foreground">Open in Google Maps</Text>
        </FullWidthButton>
      </View>
    </View>
  );
}
