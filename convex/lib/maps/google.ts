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
 */
import { requestJson } from '../payments/http.js';
import type { RouteMode, RouteStep, RouteSummary } from '@webinfo-net/shared';

/** The base URL of the Google Maps Platform web service. */
export const GOOGLE_MAPS_API_BASE = 'https://maps.googleapis.com/maps/api';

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

/** The shape of one leg of a Google route. */
interface GoogleLeg {
  distance?: { value?: number };
  duration?: { value?: number };
  start_address?: string;
  end_address?: string;
  steps?: Array<{
    html_instructions?: string;
    distance?: { value?: number };
    duration?: { value?: number };
  }>;
}

/** The shape of a Google Directions answer. */
interface GoogleDirectionsResponse {
  status?: string;
  error_message?: string;
  routes?: Array<{
    summary?: string;
    legs?: GoogleLeg[];
    overview_polyline?: { points?: string };
  }>;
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

/**
 * Ask Google for the route between two points.
 *
 * The Directions API serves both driving and walking routes, and returns the
 * encoded path the map draws as well as the distance, the duration and the
 * turn-by-turn steps.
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

  const url =
    `${GOOGLE_MAPS_API_BASE}/directions/json` +
    `?origin=${origin.latitude},${origin.longitude}` +
    `&destination=${destination.latitude},${destination.longitude}` +
    `&mode=${mode}` +
    `&key=${encodeURIComponent(apiKey)}`;

  const response = (await requestJson('Google Maps Platform', url, {
    method: 'GET',
  })) as GoogleDirectionsResponse | null;

  if (!response) {
    throw new Error('Google Maps Platform did not answer.');
  }

  if (response.status === 'REQUEST_DENIED' || response.status === 'INVALID_REQUEST') {
    throw new Error(
      response.error_message ?? 'Google Maps Platform refused the request. Check the server key.',
    );
  }

  if (response.status === 'ZERO_RESULTS') {
    throw new Error('Google Maps Platform found no route between those points.');
  }

  if (response.status !== 'OK' || !response.routes?.length) {
    throw new Error(
      response.error_message ?? `Google Maps Platform answered ${response.status ?? 'UNKNOWN'}.`,
    );
  }

  const route = response.routes[0]!;
  const leg = route.legs?.[0];

  const steps: RouteStep[] = (leg?.steps ?? []).map((step) => ({
    instruction: plainInstructions(step.html_instructions),
    distanceMeters: step.distance?.value ?? 0,
    durationSeconds: step.duration?.value ?? 0,
  }));

  return {
    mode,
    distanceMeters: leg?.distance?.value ?? 0,
    durationSeconds: leg?.duration?.value ?? 0,
    polyline: route.overview_polyline?.points,
    steps,
  };
}
