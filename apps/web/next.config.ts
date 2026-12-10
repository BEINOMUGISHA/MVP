import { withSentryConfig } from '@sentry/nextjs/config';
import type { NextConfig } from 'next';
import { PHASE_PRODUCTION_BUILD, type PHASE_TYPE } from 'next/constants';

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
 * Convex deployment the browser talks to and the object stores that serve
 * agency photography, and it allows nothing else. `'unsafe-inline'` is
 * present for styles because Next.js injects the critical CSS at runtime;
 * a nonce-based policy is the next tightening, and it needs a middleware
 * that rewrites the script tags.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  // Next.js ships its own bootstrap scripts inline. `'unsafe-eval'` is
  // needed only by the development build and is left out of production.
  "script-src 'self' 'unsafe-inline'" +
    (process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''),
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  // The Convex client and the realtime connection to it.
  "connect-src 'self' https://*.convex.cloud wss://*.convex.cloud https://*.r2.cloudflarestorage.com https://*.s3.amazonaws.com https://*.backblazeb2.com",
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
    // The platform does not use the camera, the microphone or the
    // geolocation in the browser, so it says so.
    value: 'camera=(), microphone=(), geolocation=(), payment=()',
  },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=31536000; includeSubDomains',
  },
];

/**
 * The backend the site talks to, checked before a production build.
 *
 * A production build without a backend would serve the development fixtures
 * — a thousand invented properties — to real customers. A small banner in the
 * corner does not make that acceptable, so the build stops instead.
 *
 * An empty value is not the same as a missing one. An empty string is the
 * deliberate "build this on the fixtures" switch, which is what the browser
 * test harness uses: a site with no backend at all is the most deterministic
 * site to test against. A missing variable is nobody's choice — it is a
 * mistake, and mistakes should stop a release.
 */
function assertBackendIsConfigured(phase: PHASE_TYPE): void {
  if (phase !== PHASE_PRODUCTION_BUILD) return;

  const url = process.env.NEXT_PUBLIC_CONVEX_URL;

  if (url === undefined) {
    throw new Error(
      'NEXT_PUBLIC_CONVEX_URL is not set, so this build does not know which backend to serve. ' +
        'Set it to the deployment URL — for example https://your-deployment.convex.cloud — or ' +
        'set it to an empty string to build the site deliberately on its fixtures.',
    );
  }
}

const nextConfig = (phase: PHASE_TYPE): NextConfig => {
  assertBackendIsConfigured(phase);

  return {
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
      ];
    },
    images: {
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
