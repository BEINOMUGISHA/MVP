'use client';

import { BedDouble, MapPin, Ruler, X } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';

import { Button } from '@/components/ui/button';
import {
  drawUncertaintyCircle,
  googleMapsBrowserKey,
  loadGoogleMaps,
} from '@/lib/maps/google-maps';
import type { MapListing } from '@/lib/data/types';
import { cn } from '@/lib/utils';

/**
 * The map of the listings.
 *
 * The map is Google Maps, so a visitor can pan, zoom and search the way they
 * expect — and the pins carry the information the map is for.
 *
 * ## The pins are approximate
 *
 * The map plots every published listing at once, which is exactly the shape
 * of thing that lets somebody work out where homes are. So each pin is drawn
 * a few hundred metres from the true position, with a circle showing how far
 * the property might really be. The exact position is released to a customer
 * who holds a confirmed viewing, and to nobody else — see `convex/maps.ts`.
 *
 * A listing without coordinates is left out rather than guessed at.
 */
export interface MapViewProps {
  listings: MapListing[];
  className?: string;
}

export function MapView({ listings, className }: MapViewProps) {
  const container = React.useRef<HTMLDivElement | null>(null);
  const map = React.useRef<google.maps.Map | null>(null);
  const markers = React.useRef<google.maps.Marker[]>([]);
  const circles = React.useRef<google.maps.Circle[]>([]);
  const [ready, setReady] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const [selected, setSelected] = React.useState<string | null>(null);

  const apiKey = googleMapsBrowserKey();

  // Load the API and create the map.
  React.useEffect(() => {
    if (!apiKey || !container.current || map.current) return;

    let cancelled = false;

    loadGoogleMaps(apiKey)
      .then(() => {
        if (cancelled || !container.current) return;

        map.current = new google.maps.Map(container.current, {
          center: { lat: 0.3476, lng: 32.5825 },
          zoom: 11,
          disableDefaultUI: true,
          zoomControl: true,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: true,
          styles: [
            { featureType: 'poi', stylers: [{ visibility: 'off' }] },
            { featureType: 'transit', stylers: [{ visibility: 'off' }] },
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
  }, [apiKey]);

  // The pins.
  React.useEffect(() => {
    if (!ready || !map.current) return;

    for (const marker of markers.current) marker.setMap(null);
    markers.current = [];

    for (const circle of circles.current) circle.setMap(null);
    circles.current = [];

    for (const listing of listings) {
      const center = { lat: listing.latitude, lng: listing.longitude };

      const marker = new google.maps.Marker({
        map: map.current,
        position: center,
        title: listing.title,
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: 7,
          fillColor: '#047857',
          fillOpacity: 1,
          strokeColor: '#ffffff',
          strokeWeight: 2,
        },
      });

      marker.addListener('click', () => setSelected(listing.id));

      markers.current.push(marker);

      // The circle is what makes an approximate pin honest.
      if (listing.radiusMeters) {
        const circle = drawUncertaintyCircle(map.current, center, listing.radiusMeters);
        if (circle) circles.current.push(circle);
      }
    }
  }, [ready, listings]);

  // Keep the selected listing in view.
  React.useEffect(() => {
    if (!ready || !map.current || !selected) return;

    const listing = listings.find((entry) => entry.id === selected);
    if (!listing) return;

    map.current.panTo({ lat: listing.latitude, lng: listing.longitude });
  }, [selected, ready, listings]);

  const active = listings.find((listing) => listing.id === selected);

  if (!apiKey || failed) {
    return (
      <div
        className={cn(
          'flex flex-col items-center gap-3 rounded-2xl border border-dashed border-ink-300 bg-white px-6 py-14 text-center',
          className,
        )}
      >
        <span className="flex size-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
          <MapPin className="size-6" aria-hidden />
        </span>
        <h2 className="font-display text-h3 font-bold text-ink-900">The map is not available</h2>
        <p className="max-w-md text-body text-ink-500">
          This deployment has no Google Maps key configured, so there is no map to draw. The
          listings are still all here, and each one shows its own details.
        </p>
        <Button asChild>
          <Link href="/listings">Browse all listings</Link>
        </Button>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'grid w-full min-w-0 grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]',
        className,
      )}
    >
      <div className="w-full min-w-0 overflow-hidden rounded-2xl border border-ink-200/80 bg-white">
        <div className="flex items-center justify-between gap-3 border-b border-ink-100 px-4 py-3">
          <p className="text-[12px] font-semibold text-ink-700">
            {listings.length} {listings.length === 1 ? 'property' : 'properties'} plotted
          </p>
          <p className="text-[12px] text-ink-500">Approximate positions</p>
        </div>

        <div
          ref={container}
          className="h-[520px] w-full min-w-0 bg-surface-canvas"
          aria-label="Map of the properties"
        />
      </div>

      <aside className="w-full min-w-0 rounded-2xl border border-ink-200/80 bg-white p-4">
        {active ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-2">
              <h2 className="font-display text-h5 font-bold text-ink-900">{active.title}</h2>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close the property"
                className="rounded-lg p-1.5 text-ink-400 transition-colors hover:bg-ink-100 hover:text-ink-700"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>

            {active.imageUrls[0] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={active.imageUrls[0]}
                alt=""
                className="aspect-[4/3] w-full rounded-xl object-cover"
              />
            ) : null}

            <p className="text-[13px] font-semibold text-emerald-800">
              {active.transactionType === 'sale'
                ? `UGX ${(active.price ?? 0).toLocaleString('en-UG')}`
                : `UGX ${(active.rentAmount ?? 0).toLocaleString('en-UG')} / month`}
            </p>

            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-500">
              <li className="flex items-center gap-1">
                <BedDouble className="size-3.5" aria-hidden />
                {active.bedrooms} beds
              </li>
              <li className="flex items-center gap-1">
                <Ruler className="size-3.5" aria-hidden />
                {active.bathrooms} baths
              </li>
            </ul>

            <Link
              href={`/listings/${active.slug ?? active.id}`}
              className="rounded-lg bg-emerald-800 px-4 py-2.5 text-center text-[13px] font-semibold text-white transition-colors hover:bg-emerald-900"
            >
              View the property
            </Link>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <h2 className="font-display text-h5 font-bold text-ink-900">Properties on the map</h2>
            <p className="text-[13px] text-ink-500">
              Select a marker to see the property. Every pin is an approximate position — the exact
              address opens up once a viewing is confirmed.
            </p>

            <ul className="flex flex-col gap-2">
              {listings.slice(0, 8).map((listing) => (
                <li key={listing.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(listing.id)}
                    className="flex w-full items-center gap-2 rounded-lg border border-ink-200 px-2.5 py-2 text-left transition-colors hover:border-emerald-300 hover:bg-emerald-50"
                  >
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-[10px] font-bold text-white">
                      <MapPin className="size-3" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-ink-800">
                      {listing.title}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </aside>
    </div>
  );
}
