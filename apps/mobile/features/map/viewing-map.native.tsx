import { useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import MapView, { Circle, Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import { decodePolyline } from '@webinfo-net/shared';

/**
 * The map, on a phone.
 *
 * The phone draws the map with the native Maps SDK, which is the only way to
 * get a map that pans and zooms the way a person expects on a handset.
 *
 * ## The key
 *
 * The native SDK reads its key out of the Android manifest and the iOS
 * `Info.plist`. The `react-native-maps` plugin writes both at build time from
 * `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` — see `app.config.ts`. Without it the
 * phone draws a grey grid that says the map is not authorised, so a build
 * without a key is not a build with a map.
 */

/** A pin on the map. */
export interface MapPin {
  id: string;
  latitude: number;
  longitude: number;
  title?: string;
}

export interface ViewingMapProps {
  /** The pins to draw. */
  pins: MapPin[];
  /**
   * How far an approximate pin might be from the truth, in metres.
   *
   * It is drawn as a circle around the pin, so that an approximate point is
   * honest about being approximate.
   */
  radiusMeters?: number;
  /** The route, as an encoded polyline. */
  polyline?: string;
  /** Where the agent will meet the customer. */
  meetingPoint?: { latitude: number; longitude: number; label: string } | null;
  /** Called when a pin is tapped. */
  onPinPress?: (id: string) => void;
  className?: string;
}

/** The whole of Uganda, which is what the map shows before it is given pins. */
const UGANDA = {
  latitude: 1.35,
  longitude: 32.3,
  latitudeDelta: 6.5,
  longitudeDelta: 6.5,
};

export default function ViewingMap({
  pins,
  radiusMeters,
  polyline,
  meetingPoint,
  onPinPress,
  className,
}: ViewingMapProps) {
  /** The route, as the list of points the native SDK wants. */
  const path = useMemo(() => decodePolyline(polyline), [polyline]);

  const mapRef = useRef<MapView | null>(null);

  /** The area the map should show. */
  const region = useMemo(() => {
    const points = [
      ...pins.map((pin) => ({ latitude: pin.latitude, longitude: pin.longitude })),
      ...(meetingPoint
        ? [{ latitude: meetingPoint.latitude, longitude: meetingPoint.longitude }]
        : []),
      ...path,
    ];

    if (points.length === 0) return UGANDA;

    const latitudes = points.map((point) => point.latitude);
    const longitudes = points.map((point) => point.longitude);

    const minLatitude = Math.min(...latitudes);
    const maxLatitude = Math.max(...latitudes);
    const minLongitude = Math.min(...longitudes);
    const maxLongitude = Math.max(...longitudes);

    return {
      latitude: (minLatitude + maxLatitude) / 2,
      longitude: (minLongitude + maxLongitude) / 2,
      // A single point needs a span of its own, or the map sits on it.
      latitudeDelta: Math.max((maxLatitude - minLatitude) * 1.6, 0.02),
      longitudeDelta: Math.max((maxLongitude - minLongitude) * 1.6, 0.02),
    };
  }, [pins, meetingPoint, path]);

  useEffect(() => {
    mapRef.current?.animateToRegion(region, 350);
  }, [region]);

  return (
    <View className={className} style={{ flex: 1, minHeight: 260, overflow: 'hidden' }}>
      <MapView
        ref={mapRef}
        provider={PROVIDER_GOOGLE}
        style={{ flex: 1 }}
        initialRegion={region}
        showsUserLocation={false}
        toolbarEnabled={false}
      >
        {pins.map((pin) => (
          <Marker
            key={pin.id}
            coordinate={{ latitude: pin.latitude, longitude: pin.longitude }}
            title={pin.title}
            pinColor="#047857"
            onPress={onPinPress ? () => onPinPress(pin.id) : undefined}
          />
        ))}

        {pins.length === 1 && radiusMeters ? (
          <Circle
            center={{ latitude: pins[0]!.latitude, longitude: pins[0]!.longitude }}
            radius={radiusMeters}
            fillColor="rgba(16, 185, 129, 0.12)"
            strokeColor="#0f766e"
            strokeWidth={1}
          />
        ) : null}

        {meetingPoint ? (
          <Marker
            coordinate={{
              latitude: meetingPoint.latitude,
              longitude: meetingPoint.longitude,
            }}
            title={meetingPoint.label}
            pinColor="#b45309"
          />
        ) : null}

        {path.length > 1 ? (
          <Polyline
            coordinates={path}
            strokeColor="#047857"
            strokeWidth={4}
            lineCap="round"
            lineJoin="round"
          />
        ) : null}
      </MapView>
    </View>
  );
}
