/**
 * The Google Maps Platform.
 *
 * Every call to Google leaves the server from here, and never from a browser.
 * That is not a style choice — it is the only way the exact address of a
 * listing can be protected:
 *
 * - the browser key is public, so anything the browser can ask Google for,
 *   anyone can ask Google for;
 * - the server key is secret, so the route to the exact address of a listing
 *   can only be computed by code that has already checked who is asking.
 *
 * The web application therefore never receives a coordinate it is not allowed
 * to have, and never computes a route to one it is not allowed to see.
 *
 * ## The Routes API, not the Directions API
 *
 * Google closed the legacy Directions, Geocoding and Places web services to
 * projects that had not migrated. A project that has not migrated is answered
 * with `REQUEST_DENIED` and a note to move to the Routes API, so asking the
 * legacy endpoint is asking for a refusal. This module therefore speaks to the
 * Routes API, which is the service the legacy one became.
 *
 * ## When the Routes API is not switched on
 *
 * The Routes API has to be enabled on the Google Cloud project, and a key
 * whose APIs are restricted will answer `PERMISSION_DENIED` when it is not.
 * That is an operator's problem rather than a customer's, so it is reported
 * as such — with the name of the API to enable — and the browser keeps
 * working in the meantime by drawing the route with the Maps JavaScript API.
 */
import { requestJson } from '../payments/http.js';
import { travelMode } from '@webinfo-net/shared';
import type { RouteMode, RouteStep, RouteSummary } from '@webinfo-net/shared';

/**
 * The Routes API endpoint.
 *
 * The Routes API is a `POST`: the body carries the two points, the way of
 * travelling and the shape of the answer that is wanted back.
 */
export const GOOGLE_ROUTES_API_URL = 'https://routes.googleapis.com/directions/v2:computeRoutes';

/**
 * The fields asked for.
 *
 * Google answers with the whole journey whether it is wanted or not, so the
 * answer is trimmed to the parts the platform actually draws and reads.
 */
const FIELD_MASK = [
  'routes.distanceMeters',
  'routes.duration',
  'routes.polyline.encodedPolyline',
  'routes.legs.distanceMeters',
  'routes.legs.duration',
  'routes.legs.steps.navigationInstruction',
  'routes.legs.steps.distanceMeters',
  'routes.legs.steps.duration',
].join(',');

/**
 * The server-side Google Maps key.
 *
 * It is read from the environment rather than stored in the database: it is
 * a secret, and secrets do not belong in a document store that the dashboard
 * can read.
 */
export function googleMapsServerKey(): string | undefined {
  return process.env.GOOGLE_MAPS_SERVER_KEY || undefined;
}

/**
 * Strip the markup Google puts in its instructions.
 *
 * The instructions arrive as a small fragment of HTML — `<b>` and friends —
 * which is right for a web page and wrong for a notification or a plain
 * label.
 */
export function plainInstructions(html: string | undefined): string {
  if (!html) return '';
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/** The shape of one step of a route, as the Routes API answers it. */
interface GoogleRouteStep {
  navigationInstruction?: { text?: string };
  distanceMeters?: number;
  duration?: string;
}

/** The shape of one leg of a route, as the Routes API answers it. */
interface GoogleRouteLeg {
  distanceMeters?: number;
  duration?: string;
  steps?: GoogleRouteStep[];
}

/** The shape of a route, as the Routes API answers it. */
interface GoogleRoute {
  distanceMeters?: number;
  duration?: string;
  polyline?: { encodedPolyline?: string };
  legs?: GoogleRouteLeg[];
}

/** The shape of a Routes API answer. */
interface GoogleRoutesResponse {
  routes?: GoogleRoute[];
  error?: {
    code?: number;
    message?: string;
    status?: string;
    details?: Array<{ reason?: string; metadata?: Record<string, string> }>;
  };
}

/**
 * A duration in seconds, read from the Routes API's `"123s"` form.
 *
 * The API writes a duration as a number of seconds with an `s` on the end, so
 * it is read rather than parsed as a plain number.
 */
function seconds(duration: string | undefined): number {
  if (!duration) return 0;
  const value = Number.parseFloat(duration.replace(/s$/, ''));
  return Number.isFinite(value) ? value : 0;
}

/**
 * The message an operator needs when Google refuses the request.
 *
 * The two refusals worth telling apart are "this project has not enabled the
 * Routes API" and "this key may not use it" — the first is fixed in Google
 * Cloud, the second in the key's own restrictions.
 */
function refusalMessage(status: number | undefined, error: GoogleRoutesResponse['error']): string {
  const detail = error?.details?.find((entry) => entry.reason === 'ACCESS_DENIED');
  const service = detail?.metadata?.service;

  if (status === 403 || error?.status === 'PERMISSION_DENIED') {
    return service === 'routes.googleapis.com'
      ? 'The Routes API is not enabled for this Google Cloud project. Enable it under APIs & Services, then the turn-by-turn route works.'
      : 'The Google Maps key is not allowed to use the Routes API. Check the key restrictions.';
  }

  if (status === 401) {
    return 'The Google Maps server key was refused. Check that it is set on the deployment.';
  }

  if (status === 400) {
    return error?.message ?? 'The route could not be worked out because the request was refused.';
  }

  return error?.message ?? `The Routes API answered ${status ?? 'UNKNOWN'}.`;
}

/**
 * Ask Google for the route between two points.
 *
 * The Routes API serves driving, walking and cycling routes, and returns the
 * encoded path the map draws as well as the distance, the duration and the
 * turn-by-turn steps.
 *
 * A boda-boda is drawn as a traffic-aware drive, because the Routes API has no
 * motorcycle mode: a boda-boda rides the same roads a car does, and it is the
 * traffic on them that makes the difference.
 *
 * @throws {ProviderError} when Google is unreachable, is slow, or refuses.
 */
export async function fetchDirections(options: {
  origin: { latitude: number; longitude: number };
  destination: { latitude: number; longitude: number };
  mode: RouteMode;
  apiKey: string;
}): Promise<RouteSummary> {
  const { origin, destination, mode, apiKey } = options;
  const travel = travelMode(mode);

  const body = {
    origin: { location: { latLng: { latitude: origin.latitude, longitude: origin.longitude } } },
    destination: {
      location: { latLng: { latitude: destination.latitude, longitude: destination.longitude } },
    },
    travelMode: travel.routesTravelMode,
    ...(travel.trafficAware ? { routingPreference: 'TRAFFIC_AWARE_OPTIMAL' } : {}),
    polylineQuality: 'HIGH_QUALITY',
  };

  let response: GoogleRoutesResponse | null;

  try {
    response = (await requestJson('Google Maps Platform', GOOGLE_ROUTES_API_URL, {
      method: 'POST',
      headers: {
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': FIELD_MASK,
      },
      body,
    })) as GoogleRoutesResponse | null;
  } catch (error) {
    const status = (error as { status?: number }).status;

    // A refusal is an operator's problem, and it says which switch to flip.
    if (status === 403 || status === 401 || status === 400) {
      throw new Error(refusalMessage(status, undefined));
    }

    throw error;
  }

  if (!response) {
    throw new Error('The Routes API did not answer.');
  }

  if (response.error) {
    throw new Error(refusalMessage(response.error.code, response.error));
  }

  const route = response.routes?.[0];

  if (!route) {
    throw new Error('The Routes API found no route between those points.');
  }

  const leg = route.legs?.[0];

  const steps: RouteStep[] = (leg?.steps ?? []).map((step) => ({
    instruction: plainInstructions(step.navigationInstruction?.text),
    distanceMeters: step.distanceMeters ?? 0,
    durationSeconds: seconds(step.duration),
  }));

  return {
    mode,
    distanceMeters: route.distanceMeters ?? leg?.distanceMeters ?? 0,
    durationSeconds: seconds(route.duration) || seconds(leg?.duration),
    polyline: route.polyline?.encodedPolyline,
    steps,
  };
}
