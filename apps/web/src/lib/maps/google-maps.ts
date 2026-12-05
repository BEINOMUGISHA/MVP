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
 * anybody who opens the page has it. That is why the route to a viewing is
 * computed on the server, with the secret key, after the backend has decided
 * whether the viewer is entitled to the address. See `convex/maps.ts`.
 */

/** The libraries the platform uses. */
const LIBRARIES = ['geometry'] as const;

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
      resolve();
    };

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      apiKey,
    )}&libraries=${LIBRARIES.join(',')}&callback=${CALLBACK_NAME}`;
    script.async = true;
    script.defer = true;
    script.onerror = () => {
      loader = null;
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
