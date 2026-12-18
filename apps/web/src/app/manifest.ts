import type { MetadataRoute } from 'next';

/**
 * The web app manifest — what makes the site installable.
 *
 * A customer in Kampala on a metered connection can add the platform to their
 * home screen and open it like any other app: full screen, no browser bar, and
 * a launcher icon that looks like the brand rather than a favicon.
 *
 * The colours here are the brand's own, taken from the token package rather
 * than written out, so the splash screen the operating system paints while the
 * app loads is the same green as the logo.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'WEB INFO-NET — Property Agency & Management',
    short_name: 'WEB INFO-NET',
    description:
      'Property for rent and sale in Kampala, Wakiso and 30+ districts. Search free, book a viewing, and get turn-by-turn directions to the door.',
    id: '/',
    start_url: '/?source=pwa',
    scope: '/',
    display: 'standalone',
    // Let phones and larger devices use the orientation they are held in.
    orientation: 'any',
    background_color: '#F4F6F5',
    theme_color: '#123B31',
    categories: ['business', 'shopping', 'lifestyle', 'navigation'],
    lang: 'en-UG',
    dir: 'ltr',
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        // The maskable icon carries the brand inside the safe area, so Android
        // can crop it to any shape it likes without cutting the roofline off.
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Search properties',
        short_name: 'Search',
        url: '/listings',
        description: 'Find a home to rent or a plot to buy.',
      },
      {
        name: 'Properties on the map',
        short_name: 'Map',
        url: '/map',
        description: 'See every listing on the map of Uganda.',
      },
      {
        name: 'My viewings',
        short_name: 'Viewings',
        url: '/viewings',
        description: 'Your booked viewings and their directions.',
      },
    ],
  };
}
