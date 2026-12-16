'use client';

import { Bike, Car, Footprints, Loader2, Navigation } from 'lucide-react';
import * as React from 'react';

import { PropertyMap } from '@/components/viewings/property-map';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { travelMode } from '@webinfo-net/shared';
import type { RouteMode, RouteSummary } from '@webinfo-net/shared';

import { googleMapsBrowserKey, loadGoogleMaps, requestDirections } from '@/lib/maps/google-maps';
import type { MapPoint } from '@/lib/data/types';
import { cn } from '@/lib/utils';

/**
 * The route to a viewing, handed to Google Maps.
 *
 * The origin is `Current Location`, so Google Maps works it out for itself:
 * the visitor does not have to share their position with the platform, and the
 * route still starts where they are.
 *
 * The destination is the point the server has already decided this viewer may
 * see — the true address for a customer whose viewing is confirmed, and an
 * approximate point for everybody else.
 */
function googleMapsRouteUrl(location: MapPoint | null, mode: RouteMode): string | null {
  if (!location) return null;

  const travel = travelMode(mode);

  return (
    'https://www.google.com/maps/dir/?api=1' +
    '&origin=Current+Location' +
    `&destination=${location.latitude},${location.longitude}` +
    `&travelmode=${travel.urlTravelMode}`
  );
}

/**
 * The route to a viewing.
 *
 * The route is worked out to a point the server has already decided this
 * viewer may see: the true address for a customer whose viewing is confirmed,
 * and an approximate point for everybody else. The panel never decides that —
 * it draws the route to whatever point it was given.
 *
 * ## Where the route is worked out
 *
 * In the browser, with `google.maps.DirectionsService`, which is part of the
 * Maps JavaScript API and needs nothing switched on in Google Cloud beyond
 * the API the map itself already needs. When the server route is available it
 * is used instead, because a server route can take the traffic into account.
 * The two produce the same shape, so the panel and the map cannot tell them
 * apart.
 *
 * The origin is the visitor's own position, asked for only when they ask for
 * the route — not on page load.
 */
export interface DirectionsPanelProps {
  /** The point the route leads to. */
  location: MapPoint | null;
  /** Where the agent will meet the customer. */
  meetingPoint?: (MapPoint & { label: string }) | null;
  /** The listing being viewed. */
  propertyId: string;
  /** The booking, when the customer is asking about one. */
  bookingId?: string;
  /**
   * The reference a customer with no account was given.
   *
   * It stands in for the booking: the server needs it to know that this
   * customer is entitled to the exact address.
   */
  accessCode?: string;
  /** The link that opens the route in Google Maps. */
  navigationUrl?: string | null;
  /** The way the customer intends to travel. */
  initialMode?: RouteMode;
  /** Called when the customer picks another way of travelling. */
  onModeChange?: (mode: RouteMode) => void;
}

export function DirectionsPanel({
  location,
  meetingPoint,
  propertyId,
  bookingId,
  accessCode,
  navigationUrl,
  initialMode = 'driving',
  onModeChange,
}: DirectionsPanelProps) {
  const [mode, setMode] = React.useState<RouteMode>(initialMode);
  const [route, setRoute] = React.useState<RouteSummary | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  /** Ask the browser where the visitor is. */
  function currentPosition(): Promise<GeolocationPosition> {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('This browser cannot share your position.'));
        return;
      }

      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: false,
        timeout: 10_000,
        maximumAge: 60_000,
      });
    });
  }

  /**
   * Work the route out on the server.
   *
   * This is the route that knows about the traffic, and it is the one that
   * works when the browser is the only thing that has the map.
   */
  async function serverRoute(origin: {
    latitude: number;
    longitude: number;
  }): Promise<RouteSummary | null> {
    const params = new URLSearchParams({ propertyId });
    if (bookingId) params.set('bookingId', bookingId);
    if (accessCode) params.set('accessCode', accessCode);

    const response = await fetch(`/api/viewings/directions?${params.toString()}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ origin, mode }),
    });

    const body = (await response.json()) as { route?: RouteSummary; error?: string };

    if (!response.ok || !body.route) return null;

    return body.route;
  }

  /** Work out the route. */
  async function findRoute() {
    setBusy(true);
    setError(null);

    try {
      const position = await currentPosition();
      const origin = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };

      // The browser route first: it needs no secret key on the server.
      const apiKey = googleMapsBrowserKey();

      if (apiKey) {
        try {
          await loadGoogleMaps(apiKey);

          const drawn = await requestDirections({
            origin,
            destination: {
              latitude: location?.latitude ?? 0,
              longitude: location?.longitude ?? 0,
            },
            mode,
          });

          setRoute(drawn);
          return;
        } catch (caught) {
          // The browser could not do it. The server still might.
          console.warn('[maps] the browser could not work out the route:', caught);
        }
      }

      const drawn = await serverRoute(origin);

      if (!drawn) {
        throw new Error('The route could not be worked out on this deployment.');
      }

      setRoute(drawn);
    } catch (caught) {
      /**
       * Fall back to Google Maps.
       *
       * A route that cannot be drawn here is still a route, and the Google
       * Maps app knows where the visitor is without being told. So the
       * customer still gets turn-by-turn navigation — which is the thing the
       * button promised — rather than an error.
       */
      const reason =
        caught instanceof Error && caught.message
          ? caught.message
          : 'The route could not be worked out.';

      setError(`${reason} Opening Google Maps instead.`);

      const fallback = googleMapsRouteUrl(location, mode);

      if (fallback) {
        window.open(fallback, '_blank', 'noopener');
      }
    } finally {
      setBusy(false);
    }
  }

  /** Pick another way of travelling. */
  function chooseMode(next: RouteMode) {
    setMode(next);
    setRoute(null);
    setError(null);
    onModeChange?.(next);
  }

  const distance = route ? Math.round(route.distanceMeters / 10) * 10 : 0;
  const minutes = route ? Math.max(1, Math.round(route.durationSeconds / 60)) : 0;
  const travel = travelMode(mode);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-lg border border-ink-200 bg-white p-1">
          {(
            [
              { value: 'driving', label: 'Car', icon: Car },
              { value: 'boda-boda', label: 'Boda-boda', icon: Bike },
              { value: 'walking', label: 'Walk', icon: Footprints },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => chooseMode(option.value)}
              aria-pressed={mode === option.value}
              className={cn(
                'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-semibold transition-colors',
                mode === option.value
                  ? 'bg-emerald-800 text-white'
                  : 'text-ink-600 hover:bg-emerald-50',
              )}
            >
              <option.icon className="size-3.5" aria-hidden />
              {option.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" loading={busy} onClick={findRoute}>
            {busy ? null : <Navigation aria-hidden />}
            {busy ? 'Finding you…' : 'Get directions'}
          </Button>
          {navigationUrl ? (
            <Button size="sm" variant="primary" asChild>
              <a href={navigationUrl} target="_blank" rel="noopener">
                <Navigation aria-hidden />
                Open in Google Maps
              </a>
            </Button>
          ) : null}
        </div>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-warning/30 bg-warning/5 px-4 py-3 text-[13px] text-warning-dark"
        >
          {error}
        </p>
      ) : null}

      {route ? (
        <div className="rounded-xl border border-ink-200 bg-white p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="soft" size="md">
              {distance >= 1000 ? `${(distance / 1000).toFixed(1)} km` : `${distance} m`}
            </Badge>
            <Badge variant="outline" size="md">
              about {minutes} min {travel.label.toLowerCase()}
            </Badge>
          </div>

          {route.steps.length > 0 ? (
            <ol className="mt-4 flex flex-col gap-2">
              {route.steps.slice(0, 8).map((step, index) => (
                <li
                  key={`${step.instruction}-${index}`}
                  className="flex gap-3 text-[12px] text-ink-700"
                >
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-ink-100 text-[10px] font-bold text-ink-600">
                    {index + 1}
                  </span>
                  <span>{step.instruction}</span>
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      ) : null}

      {busy ? (
        <p className="flex items-center gap-2 text-[12px] text-ink-500">
          <Loader2 className="size-3.5 animate-spin" aria-hidden />
          Working out the route…
        </p>
      ) : null}

      <PropertyMap
        location={location}
        meetingPoint={meetingPoint}
        route={route}
        directionsUrl={navigationUrl}
      />
    </div>
  );
}
