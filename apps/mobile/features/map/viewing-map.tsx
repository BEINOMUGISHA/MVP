import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { googleMapsKey, loadGoogleMaps } from '@/features/map/google-maps-browser';
/**
 * The map, in a browser.
 *
 * The native Maps SDK is not available in a browser, so the browser draws the
 * map with the Maps JavaScript API — the same API the website uses, and the
 * same key. The two draw the same pins, the same circle and the same route,
 * so the phone in a browser and the website look like one product.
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

export default function ViewingMap({
  pins,
  radiusMeters,
  polyline,
  meetingPoint,
  onPinPress,
  className,
}: ViewingMapProps) {
  const container = useRef<HTMLDivElement | null>(null);
  const map = useRef<google.maps.Map | null>(null);
  const overlays = useRef<Array<{ setMap: (map: google.maps.Map | null) => void }>>([]);
  /**
   * Whether the map exists yet.
   *
   * The script is fetched over the network, so the map is made a moment after
   * the pins have arrived. Without this flag the pins would be drawn into a map
   * that did not exist and never drawn at all, because nothing else changes to
   * make the page paint again.
   */
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  const apiKey = googleMapsKey();

  // Create the map once the API is there.
  useEffect(() => {
    if (!apiKey || !container.current || map.current) return;

    let cancelled = false;

    loadGoogleMaps(apiKey)
      .then(() => {
        if (cancelled || !container.current) return;

        map.current = new google.maps.Map(container.current, {
          center: pins[0]
            ? { lat: pins[0].latitude, lng: pins[0].longitude }
            : { lat: 1.35, lng: 32.3 },
          zoom: pins.length === 1 ? 15 : 11,
          disableDefaultUI: true,
          zoomControl: true,
        });

        // The pins are waiting for this map; tell the page to paint again.
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
    };
    // The map is created once; the pins are drawn below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiKey]);

  // The pins, the circle and the route.
  useEffect(() => {
    if (!ready || !map.current) return;

    for (const overlay of overlays.current) overlay.setMap(null);
    overlays.current = [];

    const bounds = new google.maps.LatLngBounds();

    for (const pin of pins) {
      const position = { lat: pin.latitude, lng: pin.longitude };
      bounds.extend(position);

      const marker = new google.maps.Marker({
        map: map.current,
        position,
        title: pin.title,
        /**
         * The same green pin the website draws.
         *
         * The phone's own map draws a green pin too, so a customer who moves
         * between the website and the app sees the same colour wherever the
         * pin is.
         */
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: 9,
          fillColor: '#047857',
          fillOpacity: 1,
          strokeColor: '#ffffff',
          strokeWeight: 2.5,
        },
      });

      if (onPinPress) {
        marker.addListener('click', () => onPinPress(pin.id));
      }

      overlays.current.push(marker);
    }

    if (pins.length === 1 && radiusMeters) {
      overlays.current.push(
        new google.maps.Circle({
          map: map.current,
          center: { lat: pins[0]!.latitude, lng: pins[0]!.longitude },
          radius: radiusMeters,
          strokeColor: '#0f766e',
          strokeOpacity: 0.6,
          strokeWeight: 1,
          fillColor: '#10b981',
          fillOpacity: 0.12,
        }),
      );
    }

    if (meetingPoint) {
      const position = { lat: meetingPoint.latitude, lng: meetingPoint.longitude };
      bounds.extend(position);

      overlays.current.push(
        new google.maps.Marker({
          map: map.current,
          position,
          title: meetingPoint.label,
          /** The amber pin the website draws for the meeting place. */
          icon: {
            path: google.maps.SymbolPath.CIRCLE,
            scale: 8,
            fillColor: '#b45309',
            fillOpacity: 1,
            strokeColor: '#ffffff',
            strokeWeight: 2,
          },
        }),
      );
    }

    if (polyline) {
      try {
        const path = google.maps.geometry.encoding.decodePath(polyline);

        if (path.length > 0) {
          for (const point of path) bounds.extend(point);

          overlays.current.push(
            new google.maps.Polyline({
              map: map.current,
              path,
              strokeColor: '#047857',
              strokeOpacity: 0.9,
              strokeWeight: 4,
            }),
          );
        }
      } catch {
        // A route that cannot be drawn is still a route.
      }
    }

    if (!bounds.isEmpty()) {
      map.current.fitBounds(bounds, { top: 48, bottom: 48, left: 48, right: 48 });
    }
  }, [ready, pins, radiusMeters, polyline, meetingPoint, onPinPress]);

  if (!apiKey || failed) {
    return (
      <View className={className} style={{ minHeight: 260 }}>
        <View
          style={{
            minHeight: 260,
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            backgroundColor: '#f5f6f4',
            borderRadius: 12,
          }}
        >
          <Text style={{ fontSize: 13, textAlign: 'center', color: '#4b5563' }}>
            This build has no Google Maps key configured, so there is no map to draw. The listings
            are still all here, and each one shows its own details.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View className={className} style={{ minHeight: 260, overflow: 'hidden' }}>
      <div
        ref={container}
        style={{ width: '100%', height: 260, backgroundColor: '#f5f6f4' }}
        aria-label="Map"
      />
    </View>
  );
}
