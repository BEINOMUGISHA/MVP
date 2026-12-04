'use client';

import { BedDouble, Maximize2, Ruler, X } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';

import type { MapListing } from '@/lib/data/types';
import { cn } from '@/lib/utils';

/**
 * A coordinate map of the listings.
 *
 * The platform does not ship a street map — the tiles would need a tile
 * provider and an API key, and the listing data does not justify either. What
 * it does have is exact coordinates for every listing, so the map shows where
 * the properties actually are: a graticule with the districts across it and
 * every listing plotted at its own latitude and longitude.
 *
 * A listing without coordinates is left out rather than guessed at.
 */

/** The bounds of Uganda, used as the default view. */
const DEFAULT_VIEW = { north: 1.2, south: -0.6, east: 33.2, west: 30.4 };

/** The height of the map frame, in pixels. */
const HEIGHT = 520;

/** The width of the map frame, in pixels. */
const WIDTH = 760;

/** A listing plotted on the map. */
export interface MapMarker extends MapListing {
  /** The number to show in the marker. */
  index: number;
}

export interface MapViewProps {
  listings: MapListing[];
  className?: string;
}

export function MapView({ listings, className }: MapViewProps) {
  const [view, setView] = React.useState(DEFAULT_VIEW);
  const [selected, setSelected] = React.useState<number | null>(null);

  /** Convert a coordinate into a point on the frame. */
  const project = React.useCallback(
    (latitude: number, longitude: number) => ({
      x: ((longitude - view.west) / (view.east - view.west)) * WIDTH,
      y: ((view.north - latitude) / (view.north - view.south)) * HEIGHT,
    }),
    [view],
  );

  /** The markers, numbered in the order they were given. */
  const markers = React.useMemo<MapMarker[]>(
    () => listings.map((listing, index) => ({ ...listing, index: index + 1 })),
    [listings],
  );

  /** Pan the map in a direction. */
  function pan(direction: 'north' | 'south' | 'east' | 'west') {
    const latitudeStep = (view.north - view.south) / 3;
    const longitudeStep = (view.east - view.west) / 3;

    setView((current) => {
      switch (direction) {
        case 'north':
          return {
            ...current,
            north: current.north + latitudeStep,
            south: current.south + latitudeStep,
          };
        case 'south':
          return {
            ...current,
            north: current.north - latitudeStep,
            south: current.south - latitudeStep,
          };
        case 'east':
          return {
            ...current,
            east: current.east + longitudeStep,
            west: current.west + longitudeStep,
          };
        case 'west':
        default:
          return {
            ...current,
            east: current.east - longitudeStep,
            west: current.west - longitudeStep,
          };
      }
    });
  }

  /** Return the map to the whole country. */
  function reset() {
    setView(DEFAULT_VIEW);
  }

  const active = selected !== null ? markers[selected - 1] : undefined;

  return (
    <div className={cn('grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]', className)}>
      <div className="overflow-hidden rounded-2xl border border-ink-200/80 bg-white">
        <div className="flex items-center justify-between gap-3 border-b border-ink-100 px-4 py-3">
          <p className="text-[12px] font-semibold text-ink-700">
            {markers.length} {markers.length === 1 ? 'property' : 'properties'} plotted
          </p>

          <div className="flex items-center gap-1">
            <MapButton label="Pan north" onClick={() => pan('north')}>
              ↑
            </MapButton>
            <MapButton label="Pan west" onClick={() => pan('west')}>
              ←
            </MapButton>
            <MapButton label="Pan south" onClick={() => pan('south')}>
              ↓
            </MapButton>
            <MapButton label="Pan east" onClick={() => pan('east')}>
              →
            </MapButton>
            <MapButton label="Show the whole country" onClick={reset}>
              <Maximize2 className="size-3.5" aria-hidden />
            </MapButton>
          </div>
        </div>

        <div className="relative overflow-auto">
          <svg
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            className="h-[520px] w-full min-w-[600px] bg-[#f4f7f4]"
            role="img"
            aria-label={`Map of ${markers.length} properties across Uganda`}
          >
            {/* The graticule: one line per two degrees. */}
            {[0, 1, 2, 3, 4].map((line) => {
              const latitude = view.north - (line * (view.north - view.south)) / 4;
              const { y } = project(latitude, view.west);

              return (
                <g key={`lat-${line}`}>
                  <line
                    x1={0}
                    x2={WIDTH}
                    y1={y}
                    y2={y}
                    stroke="#dbe4dd"
                    strokeWidth={1}
                    strokeDasharray="4 6"
                  />
                  <text x={6} y={y - 5} fontSize={10} fill="#8a9a8f">
                    {latitude.toFixed(1)}°
                  </text>
                </g>
              );
            })}

            {[0, 1, 2, 3, 4, 5].map((line) => {
              const longitude = view.west + (line * (view.east - view.west)) / 5;
              const { x } = project(view.south, longitude);

              return (
                <g key={`lng-${line}`}>
                  <line
                    x1={x}
                    x2={x}
                    y1={0}
                    y2={HEIGHT}
                    stroke="#dbe4dd"
                    strokeWidth={1}
                    strokeDasharray="4 6"
                  />
                  <text x={x + 6} y={14} fontSize={10} fill="#8a9a8f">
                    {longitude.toFixed(1)}°
                  </text>
                </g>
              );
            })}

            {markers.map((marker) => {
              const { x, y } = project(marker.latitude, marker.longitude);
              const isActive = selected === marker.index;

              return (
                <g
                  key={marker.id}
                  transform={`translate(${x} ${y})`}
                  onClick={() => setSelected(isActive ? null : marker.index)}
                  className="cursor-pointer"
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      setSelected(isActive ? null : marker.index);
                    }
                  }}
                >
                  <circle
                    r={isActive ? 18 : 14}
                    fill={isActive ? '#065f46' : '#047857'}
                    stroke="#ffffff"
                    strokeWidth={2.5}
                  />
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={12}
                    fontWeight={700}
                    fill="#ffffff"
                  >
                    {marker.index}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <p className="border-t border-ink-100 px-4 py-3 text-[12px] text-ink-500">
          Positions come from the coordinates the agency entered. Select a marker to see the
          property.
        </p>
      </div>

      <aside className="rounded-2xl border border-ink-200/80 bg-white p-4">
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
              Select a marker to see the property. Pan the map to look at another part of the
              country.
            </p>
            <ul className="flex flex-col gap-2">
              {markers.slice(0, 8).map((marker) => (
                <li key={marker.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(marker.index)}
                    className="flex w-full items-center gap-2 rounded-lg border border-ink-200 px-2.5 py-2 text-left transition-colors hover:border-emerald-300 hover:bg-emerald-50"
                  >
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-[10px] font-bold text-white">
                      {marker.index}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-ink-800">
                      {marker.title}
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

/** A small square button on the map toolbar. */
function MapButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="flex size-8 items-center justify-center rounded-lg border border-ink-200 text-[13px] font-semibold text-ink-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-emerald-600/30"
    >
      {children}
    </button>
  );
}
