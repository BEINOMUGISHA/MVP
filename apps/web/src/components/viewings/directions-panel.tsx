'use client';

import { Car, Footprints, Loader2, Navigation } from 'lucide-react';
import * as React from 'react';

import { PropertyMap } from '@/components/viewings/property-map';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import type { MapPoint, RouteSummary } from '@/lib/data/types';
import { cn } from '@/lib/utils';

/**
 * The route to a viewing.
 *
 * The route is worked out on the server, because the destination is the thing
 * being protected: a viewer who is not entitled to the exact address is
 * routed to the approximate point, and the map draws the route to whichever
 * point the server chose.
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
  /** The link that opens the route in Google Maps. */
  navigationUrl?: string | null;
}

export function DirectionsPanel({
  location,
  meetingPoint,
  propertyId,
  bookingId,
  navigationUrl,
}: DirectionsPanelProps) {
  const [mode, setMode] = React.useState<'driving' | 'walking'>('driving');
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

  /** Work out the route. */
  async function findRoute() {
    setBusy(true);
    setError(null);

    try {
      const position = await currentPosition();

      const params = new URLSearchParams({ propertyId });
      if (bookingId) params.set('bookingId', bookingId);

      const response = await fetch(`/api/viewings/directions?${params.toString()}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin: {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          },
          mode,
        }),
      });

      const body = (await response.json()) as { route?: RouteSummary; error?: string };

      if (!response.ok || !body.route) {
        setError(body.error ?? 'The route could not be worked out.');
        return;
      }

      setRoute(body.route);
    } catch (caught) {
      setError(
        caught instanceof Error && caught.message
          ? caught.message
          : 'We could not find your position. The directions are still available in Google Maps.',
      );
    } finally {
      setBusy(false);
    }
  }

  const distance = route ? Math.round(route.distanceMeters / 10) * 10 : 0;
  const minutes = route ? Math.max(1, Math.round(route.durationSeconds / 60)) : 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-lg border border-ink-200 bg-white p-1">
          {(
            [
              { value: 'driving', label: 'Driving', icon: Car },
              { value: 'walking', label: 'Walking', icon: Footprints },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => {
                setMode(option.value);
                setRoute(null);
              }}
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
              <a href={navigationUrl} target="_blank" rel="noreferrer">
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
              about {minutes} min {mode === 'driving' ? 'by car' : 'on foot'}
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
