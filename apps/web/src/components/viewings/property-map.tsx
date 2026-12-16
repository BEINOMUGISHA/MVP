'use client';

import { ExternalLink, MapPin } from 'lucide-react';
import * as React from 'react';

import { Button } from '@/components/ui/button';
import {
  drawUncertaintyCircle,
  googleMapsBrowserKey,
  loadGoogleMaps,
} from '@/lib/maps/google-maps';
import type { MapPoint, RouteSummary } from '@/lib/data/types';
import { cn } from '@/lib/utils';

/**
 * The map of a viewing.
 *
 * The pin is drawn where the viewer is allowed to put it: on the true address
 * for the people entitled to it, and on an approximate point — with the circle
 * that shows how far it might be — for everybody else.
 *
 * The map is a convenience, not the source of truth. The point the route ends
 * at is the thing being protected, and it is chosen on the server, so a route
 * is only ever drawn to a point the viewer has been given.
 */
export interface PropertyMapProps {
  /** The point to put a pin on. */
  location: MapPoint | null;
  /** Where the agent will meet the customer. */
  meetingPoint?: (MapPoint & { label: string }) | null;
  /** The route, when one has been worked out. */
  route?: RouteSummary | null;
  /** The web link that opens the route in Google Maps. */
  directionsUrl?: string | null;
  className?: string;
}

/** Where the map sits before it is told about a listing. */
const UGANDA = { lat: 1.35, lng: 32.3 };

export function PropertyMap({
  location,
  meetingPoint,
  route,
  directionsUrl,
  className,
}: PropertyMapProps) {
  const container = React.useRef<HTMLDivElement | null>(null);
  const map = React.useRef<google.maps.Map | null>(null);
  const markers = React.useRef<google.maps.Marker[]>([]);
  const circle = React.useRef<google.maps.Circle | null>(null);
  const path = React.useRef<google.maps.Polyline | null>(null);
  const [ready, setReady] = React.useState(false);
  const [failed, setFailed] = React.useState(false);

  const apiKey = googleMapsBrowserKey();

  // Load the API once, and create the map when it arrives.
  React.useEffect(() => {
    if (!apiKey || !container.current || map.current) return;

    let cancelled = false;

    loadGoogleMaps(apiKey)
      .then(() => {
        if (cancelled || !container.current) return;

        map.current = new google.maps.Map(container.current, {
          center: location
            ? { lat: location.latitude, lng: location.longitude }
            : { lat: UGANDA.lat, lng: UGANDA.lng },
          zoom: location ? 15 : 11,
          disableDefaultUI: true,
          zoomControl: true,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          styles: [
            {
              featureType: 'poi',
              stylers: [{ visibility: 'off' }],
            },
            {
              featureType: 'transit',
              stylers: [{ visibility: 'off' }],
            },
          ],
        });

        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
    };
    // The map is created once; the pins and the route are updated below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiKey]);

  // The pins, the uncertainty circle and the route.
  React.useEffect(() => {
    if (!ready || !map.current) return;

    for (const marker of markers.current) marker.setMap(null);
    markers.current = [];

    circle.current?.setMap(null);
    circle.current = null;

    path.current?.setMap(null);
    path.current = null;

    /** The points the map should show all of. */
    const bounds = new google.maps.LatLngBounds();

    if (location) {
      const center = { lat: location.latitude, lng: location.longitude };
      bounds.extend(center);

      markers.current.push(
        new google.maps.Marker({
          map: map.current,
          position: center,
          title: 'The property',
          label: { text: '•', color: '#ffffff', fontSize: '14px' },
          icon: {
            path: google.maps.SymbolPath.CIRCLE,
            scale: 9,
            fillColor: '#047857',
            fillOpacity: 1,
            strokeColor: '#ffffff',
            strokeWeight: 2.5,
          },
        }),
      );

      // An approximate point is honest about being approximate.
      if (location.precision === 'approximate' && location.radiusMeters) {
        circle.current = drawUncertaintyCircle(map.current, center, location.radiusMeters);
      }
    }

    if (meetingPoint) {
      const position = { lat: meetingPoint.latitude, lng: meetingPoint.longitude };
      bounds.extend(position);

      markers.current.push(
        new google.maps.Marker({
          map: map.current,
          position,
          title: meetingPoint.label,
          label: { text: 'M', color: '#ffffff', fontSize: '11px' },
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

    if (route?.polyline) {
      try {
        const decoded = google.maps.geometry.encoding.decodePath(route.polyline);

        if (decoded.length > 0) {
          for (const point of decoded) bounds.extend(point);

          path.current = new google.maps.Polyline({
            map: map.current,
            path: decoded,
            strokeColor: '#047857',
            strokeOpacity: 0.9,
            strokeWeight: 4,
          });
        }
      } catch {
        // A route that cannot be drawn is still a route; the steps are below.
      }
    }

    // Show everything there is to show, rather than whatever the map was
    // opened on.
    if (!bounds.isEmpty()) {
      map.current.fitBounds(bounds, {
        top: 48,
        bottom: 48,
        left: 48,
        right: 48,
      });
    }
  }, [ready, location, meetingPoint, route]);

  // Without a key the map is replaced by a link to Google Maps, so the page
  // still does the one job it cannot do without one: send the viewer there.
  if (!apiKey || failed) {
    return (
      <div
        className={cn(
          'flex flex-col items-center justify-center gap-3 rounded-2xl border border-ink-200/80 bg-surface-canvas p-8 text-center',
          className,
        )}
      >
        <MapPin className="size-6 text-ink-400" aria-hidden />
        <p className="text-[13px] text-ink-600">
          The map is not available on this deployment. The address and the directions are still
          below.
        </p>
        {directionsUrl ? (
          <Button size="sm" variant="outline" asChild>
            <a href={directionsUrl} target="_blank" rel="noreferrer">
              Open in Google Maps
              <ExternalLink aria-hidden />
            </a>
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <div className={cn('overflow-hidden rounded-2xl border border-ink-200/80', className)}>
      <div
        ref={container}
        className="h-[380px] w-full bg-surface-canvas"
        aria-label="Map of the viewing"
      />
    </div>
  );
}
