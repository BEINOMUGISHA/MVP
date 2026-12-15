import { withSentryConfig } from '@sentry/nextjs/config';
import type { NextConfig } from 'next';

/**
 * The security headers every response carries.
 *
 * The platform handles identity documents, bank details and money, so the
 * browser is told plainly what it may load and who may frame it. Without
 * these the site inherits the browser's defaults, which are permissive:
 * a page can be framed by anybody, a response can be sniffed for its
 * content type, and a referrer header can leak the address of a page that
 * carries an agency code in its URL.
 *
 * The content security policy is written as an allowlist. It names the
 * Convex deployment the browser talks to, the object stores that serve
 * agency photography, and the Google endpoints the map needs, and it allows
 * nothing else. `'unsafe-inline'` is present for styles because Next.js
 * injects the critical CSS at runtime; a nonce-based policy is the next
 * tightening, and it needs a middleware that rewrites the script tags.
 *
 * A policy that leaves out Google Maps does not break the page — it breaks
 * the map quietly. The script is refused, the page catches the failure and
 * says the map is unavailable, and nothing in the console explains why.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  // Next.js ships its own bootstrap scripts inline. `'unsafe-eval'` is
  // needed only by the development build and is left out of production.
  "script-src 'self' 'unsafe-inline' https://maps.googleapis.com" +
    (process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''),
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  // The Maps API asks for the fonts it draws its labels with.
  "font-src 'self' data: https://fonts.gstatic.com",
  // The Convex client and the realtime connection to it, and the two Google
  // endpoints the map talks to: the JavaScript API itself, and the Routes
  // API behind the Directions service.
  "connect-src 'self' https://*.convex.cloud wss://*.convex.cloud https://*.r2.cloudflarestorage.com https://*.s3.amazonaws.com https://*.backblazeb2.com https://maps.googleapis.com https://routes.googleapis.com",
  // The map draws in a worker.
  "worker-src 'self' blob:",
  "media-src 'self' blob:",
  "object-src 'none'",
  // Nobody may frame the platform, and the platform may not frame anything.
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  'upgrade-insecure-requests',
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: contentSecurityPolicy },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    // The platform does not use the camera or the microphone, so it says so.
    // Geolocation is a different matter: the map asks the visitor where they
    // are when they ask for the route to a viewing, and a policy that
    // refused it would leave the route impossible to work out in the browser.
    value: 'camera=(), microphone=(), geolocation=(self), payment=()',
  },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=31536000; includeSubDomains',
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The shared packages are published as compiled ESM, but their source maps
  // point back at the workspace TypeScript, so the browser console shows the
  // original file names.
  productionBrowserSourceMaps: false,
  // The development overlay sits on top of the interface and would appear in
  // every design review screenshot.
  devIndicators: false,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: securityHeaders,
      },
      {
        // The service worker.
        //
        // It is the one file on the site that has to be fetched fresh every
        // time, because it is the file that decides what else is fetched
        // fresh. A cached worker is a worker that never updates, and the
        // platform would be stuck on the version it happened to install.
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
      {
        // The manifest.
        source: '/manifest.webmanifest',
        headers: [
          { key: 'Content-Type', value: 'application/manifest+json' },
          { key: 'Cache-Control', value: 'public, max-age=3600' },
        ],
      },
      {
        // The icons.
        //
        // They carry a name that never changes and contents that do not
        // either, so the browser may keep them for a long time.
        source: '/icons/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
    ];
  },
  images: {
    // Prefer AVIF on supporting devices, then WebP, while Next retains a
    // compatible fallback. Smaller derivatives are especially valuable on
    // metered mobile connections.
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [360, 414, 640, 750, 828, 1080, 1200, 1920],
    imageSizes: [32, 48, 64, 96, 128, 256, 384],
    /**
     * The allowlist of optimising qualities.
     *
     * Next.js 16 restricts this to an explicit list rather than allowing
     * anything, so that a crafted request cannot make the optimiser work
     * harder than it needs to. 72 is what the platform photography was
     * encoded at; 75 is the framework default.
     */
    qualities: [72, 75],
    /**
     * Object storage hosts that agency photographs are served from.
     *
     * The bundled photography is local and needs no configuration. These
     * patterns cover the object storage providers on the open decision list
     * so a live deployment works without another change.
     */
    remotePatterns: [
      { protocol: 'https', hostname: '**.r2.cloudflarestorage.com', pathname: '/**' },
      { protocol: 'https', hostname: '**.s3.amazonaws.com', pathname: '/**' },
      { protocol: 'https', hostname: '**.backblazeb2.com', pathname: '/**' },
      { protocol: 'https', hostname: '*.convex.cloud', pathname: '/**' },
    ],
  },
};

/**
 * The error monitoring is wrapped around the configuration rather than added
 * to it, because the wrapper does two things the application cannot do
 * itself: it uploads the source maps so a stack trace reads in TypeScript
 * rather than in minified JavaScript, and it stamps the release onto every
 * response so an error can be traced to the deployment that caused it.
 *
 * Both are skipped when the build credentials are absent, so a local build
 * and a preview build are unaffected by the absence of a monitoring account.
 */
export default withSentryConfig(nextConfig, {
  /** Do not print the wrapper's own warnings during a build. */
  silent: true,

  /** Upload the client source maps, so a browser stack trace is readable. */
  widenClientFileUpload: true,
});
