import { travelMode } from '@webinfo-net/shared';
import type { RouteMode, RouteStep, RouteSummary } from '@webinfo-net/shared';

/**
 * The Maps JavaScript API, in a browser.
 *
 * This is the same API the website uses, with the same key, so the phone in a
 * browser and the website draw the same map and the same route. On a handset
 * the native Maps SDK draws the map instead — see `viewing-map.native.tsx`.
 *
 * ## One loader for the whole app
 *
 * The script is loaded once and shared. Loading it twice costs the visitor a
 * second of their time and gains nothing, and two copies of the API in one
 * page fight over the same global.
 */

/** The name of the global the Maps script calls back into. */
const CALLBACK_NAME = '__webinfoMobileMapsReady';

/** The promise for the script, so that it is only ever loaded once. */
let loader: Promise<void> | null = null;

/**
 * Load the Maps JavaScript API.
 *
 * The key is public by nature — it is in the bundle — and Google restricts it
 * by the application it is allowed to serve.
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

    const globals = window as unknown as Record<string, unknown>;

    // Another copy is already there — perhaps a hot reload.
    if (globals.google) {
      resolve();
      return;
    }

    globals[CALLBACK_NAME] = () => {
      delete globals[CALLBACK_NAME];

      // The script loaded. That is not the same as the API working.
      if (!globals.google) {
        loader = null;
        reject(new Error('The map could not be loaded.'));
        return;
      }

      resolve();
    };

    const script = document.createElement('script');
    script.src =
      `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}` +
      `&libraries=maps,geometry&loading=async&callback=${CALLBACK_NAME}`;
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

/** The Google Maps key, if one is configured. */
export function googleMapsKey(): string | undefined {
  const key = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
  return key && key.length > 0 ? key : undefined;
}

/**
 * Work out a route in the browser.
 *
 * The destination is the point the server handed over. That point is either
 * the true address of the listing — for a customer whose viewing is confirmed
 * — or an approximate point near it, for everybody else. Either way the route
 * is drawn to a place the viewer was already allowed to know about, so working
 * the route out in the browser reveals nothing the server did not already
 * decide.
 *
 * The path is encoded back into the same string the server sends, so a map
 * draws a server route and a browser route in exactly the same way.
 */
export async function browserDirections(options: {
  origin: { latitude: number; longitude: number };
  destination: { latitude: number; longitude: number };
  mode: RouteMode;
}): Promise<RouteSummary> {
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
