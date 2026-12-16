/**
 * Reading an encoded polyline.
 *
 * Google draws a route as a string of characters rather than as a list of
 * points, and the native Maps SDK wants a list of points. This is the
 * decoding of that string — the same algorithm Google documents, written out
 * here so that the phone can draw the route the server worked out.
 *
 * The browser does not need this: the Maps JavaScript API can decode its own
 * polylines. The phone does, because it draws the route with the native SDK.
 */

/** A point on a route. */
export interface PolylinePoint {
  latitude: number;
  longitude: number;
}

/**
 * Decode an encoded polyline into the points it stands for.
 *
 * A malformed string yields the points that were read before it went wrong,
 * rather than throwing: a route that is mostly drawn is better than no route.
 */
export function decodePolyline(encoded: string | undefined | null): PolylinePoint[] {
  if (!encoded) return [];

  const points: PolylinePoint[] = [];

  let index = 0;
  let latitude = 0;
  let longitude = 0;

  while (index < encoded.length) {
    let result = 1;
    let shift = 0;
    let byte: number;

    do {
      byte = encoded.charCodeAt(index++) - 63;
      result += byte << shift;
      shift += 5;
    } while (byte >= 0x20);

    latitude += result & 1 ? ~(result >> 1) : result >> 1;

    result = 1;
    shift = 0;

    do {
      byte = encoded.charCodeAt(index++) - 63;
      result += byte << shift;
      shift += 5;
    } while (byte >= 0x20);

    longitude += result & 1 ? ~(result >> 1) : result >> 1;

    points.push({ latitude: latitude / 1e5, longitude: longitude / 1e5 });
  }

  return points;
}
