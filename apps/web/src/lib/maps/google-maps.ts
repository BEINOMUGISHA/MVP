'use client';

/**
 * The Google Maps JavaScript API.
 *
 * The script is loaded once per page and shared by every map on it, because
 * loading it twice costs a second of the visitor's time and gains nothing.
 *
 * ## Why the browser key is safe here
 *
 * The browser key may draw the map and put pins on it. It must not be able to
 * route to the exact address of a listing, because a browser key is public —
 * anybody who opens the page has it. That is why the destination of a route is
 * decided on the server, after the backend has decided whether the viewer is
 * entitled to the address. See `convex/maps.ts`.
 *
 * The browser draws the route to whatever point it was given. It never decides
 * which point that is.
 *
 * ## Why the route is drawn in the browser
 *
 * The route is worked out with `google.maps.DirectionsService`, which is part
 * of the Maps JavaScript API. The alternative is the Routes API on the server,
 * and the Routes API has to be switched on for the Google Cloud project
 * before it will answer at all — a project that has not enabled it is
 * refused. The JavaScript API needs no such switch, so the journey keeps
 * working on a project that has only enabled the Maps JavaScript API, and the
 * server route is used when it is there.
 */

import { travelMode } from '@webinfo-net/shared';
import type { RouteMode, RouteStep, RouteSummary } from '@webinfo-net/shared';

/** The libraries the platform uses. */
const LIBRARIES = ['maps', 'geometry'] as const;

/** The promise for the script that has been loaded, or is being loaded. */
let loader: Promise<void> | null = null;

/** The name of the global callback the script calls when it is ready. */
const CALLBACK_NAME = '__webinfoGoogleMapsReady';

/** The global the script calls back into. */
interface GoogleMapsGlobal {
  google?: {
    maps: typeof google.maps;
  };
  [CALLBACK_NAME]?: () => void;
}

declare global {
  interface Window {
    google?: {
      maps: typeof google.maps;
    };
    [CALLBACK_NAME]?: () => void;
  }
}

/**
 * Load the Maps JavaScript API.
 *
 * The promise is kept so that a second map on the same page waits for the
 * first rather than asking Google for a second copy.
 *
 * The load is only a success when the API is really there. Google serves its
 * bootstrap script to a key that has no access to the API, so the script
 * arriving proves nothing; what proves it is the API's own loader being
 * present. Without that check a broken key draws an empty grey box and calls
 * it a map.
 */
export function loadGoogleMaps(apiKey: string): Promise<void> {
  if (loader) return loader;

  loader = new Promise<void>((resolve, reject) => {
    if (typeof window === 'undefined') {
      reject(new Error('The map can only be loaded in a browser.'));
      return;
    }

    const globals = window as unknown as GoogleMapsGlobal;

    // Another copy is already there — perhaps a hot reload.
    if (globals.google?.maps) {
      resolve();
      return;
    }

    globals[CALLBACK_NAME] = () => {
      delete globals[CALLBACK_NAME];

      // The script loaded. That is not the same as the API working.
      if (!globals.google?.maps) {
        loader = null;
        reject(new Error('The map could not be loaded.'));
        return;
      }

      resolve();
    };

    const script = document.createElement('script');
    script.src =
      `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}` +
      `&libraries=${LIBRARIES.join(',')}&loading=async&callback=${CALLBACK_NAME}`;
    script.async = true;
    script.defer = true;
    script.onerror = () => {
      loader = null;
      delete globals[CALLBACK_NAME];
      reject(new Error('The map could not be loaded.'));
    };

    document.head.appendChild(script);
  });

  return loader;
}

/**
 * The browser key, if one is configured.
 *
 * A deployment without a key still renders the application — the map is
 * replaced by a link to Google Maps — so the key is optional rather than
 * required.
 */
export function googleMapsBrowserKey(): string | undefined {
  const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  return key && key.length > 0 ? key : undefined;
}

/**
 * Draw a circle that shows how far an approximate point is from the truth.
 *
 * The circle is what makes an approximate pin honest: it shows the area the
 * point might really be in, rather than pretending to a precision it does
 * not have.
 */
export function drawUncertaintyCircle(
  map: google.maps.Map,
  center: google.maps.LatLngLiteral,
  radiusMeters: number,
): google.maps.Circle | null {
  if (!radiusMeters || radiusMeters <= 0) return null;

  return new google.maps.Circle({
    map,
    center,
    radius: radiusMeters,
    strokeColor: '#0f766e',
    strokeOpacity: 0.6,
    strokeWeight: 1,
    fillColor: '#10b981',
    fillOpacity: 0.12,
    clickable: false,
  });
}

/**
 * A route worked out in the browser.
 *
 * It has the same shape as a route worked out on the server, so the map and
 * the panel do not care which one they were given.
 */
export type ClientRoute = RouteSummary;

/**
 * Work out a route in the browser.
 *
 * The destination is the point the server handed over. That point is either
 * the true address of the listing — for a customer whose viewing is confirmed
 * — or an approximate point near it, for everybody else. Either way the route
 * is drawn to a place the viewer was already allowed to know about.
 *
 * The path is encoded back into the same string the server sends, so a map
 * draws a server route and a browser route in exactly the same way.
 */
export async function requestDirections(options: {
  origin: { latitude: number; longitude: number };
  destination: { latitude: number; longitude: number };
  mode: RouteMode;
}): Promise<ClientRoute> {
  const { origin, destination, mode } = options;
  const travel = travelMode(mode);

  if (typeof window === 'undefined' || !window.google?.maps) {
    throw new Error('The map is not available yet.');
  }

  const service = new google.maps.DirectionsService();

  const result = await service.route({
    origin: { lat: origin.latitude, lng: origin.longitude },
    destination: { lat: destination.latitude, lng: destination.longitude },
    travelMode: travel.jsTravelMode as google.maps.TravelMode,
  });

  const route = result.routes?.[0];

  if (!route) {
    throw new Error('No route was found between those points.');
  }

  const leg = route.legs?.[0];

  const steps: RouteStep[] = (leg?.steps ?? []).map((step) => ({
    instruction: step.instructions ?? '',
    distanceMeters: step.distance?.value ?? 0,
    durationSeconds: step.duration?.value ?? 0,
  }));

  return {
    mode,
    distanceMeters: leg?.distance?.value ?? 0,
    durationSeconds: leg?.duration?.value ?? 0,
    polyline: encodedPath(route),
    steps,
  };
}

/**
 * The encoded path of a route.
 *
 * The JavaScript API has spelled this three ways over the years: an encoded
 * string, a `Polyline` object with points on it, and a plain array of points.
 * Which one arrives depends on the version the browser was given, so all
 * three are read and the first one that is there is used.
 */
function encodedPath(route: google.maps.DirectionsRoute): string | undefined {
  const candidate = route as unknown as {
    overview_polyline?: unknown;
    overview_path?: google.maps.LatLng[];
  };

  const polyline = candidate.overview_polyline;

  if (typeof polyline === 'string' && polyline.length > 0) {
    return polyline;
  }

  const fromPolyline =
    typeof polyline === 'object' &&
    polyline !== null &&
    typeof (polyline as { getPoints?: unknown }).getPoints === 'function'
      ? (polyline as { getPoints: () => google.maps.LatLng[] }).getPoints()
      : undefined;

  const points = fromPolyline ?? candidate.overview_path;

  if (!points || points.length === 0) return undefined;

  try {
    return google.maps.geometry.encoding.encodePath(points);
  } catch {
    return undefined;
  }
}
