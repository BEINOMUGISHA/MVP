import { withSentryConfig } from '@sentry/nextjs/config';
import type { NextConfig } from 'next';
import { PHASE_PRODUCTION_BUILD, type PHASE_TYPE } from 'next/constants';

/** Allow only the Sentry ingest origin named by the public browser DSN. */
function sentryIngestOrigin(): string | undefined {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (!dsn) return undefined;

  try {
    const url = new URL(dsn);
    if (
      url.protocol === 'https:' &&
      /^o\d+\.ingest(?:\.[a-z0-9-]+)?\.sentry\.io$/i.test(url.hostname)
    ) {
      return url.origin;
    }
  } catch {
    // An invalid DSN cannot enable browser reporting and adds no CSP origin.
  }

  return undefined;
}

const sentryOrigin = sentryIngestOrigin();
const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://maps.googleapis.com https://maps.gstatic.com" +
    (process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''),
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https://fonts.gstatic.com",
  `connect-src 'self' https://*.convex.cloud wss://*.convex.cloud https://*.r2.cloudflarestorage.com https://*.s3.amazonaws.com https://*.backblazeb2.com https://maps.googleapis.com https://routes.googleapis.com${sentryOrigin ? ` ${sentryOrigin}` : ''}`,
  "worker-src 'self' blob:",
  "media-src 'self' blob:",
  "object-src 'none'",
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
    value: 'camera=(), microphone=(), geolocation=(self), payment=()',
  },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
];

/** Refuse a production build that could silently serve development fixtures. */
function assertBackendIsConfigured(phase: PHASE_TYPE): void {
  if (phase !== PHASE_PRODUCTION_BUILD) return;

  if (process.env.NEXT_PUBLIC_CONVEX_URL === undefined) {
    throw new Error(
      'NEXT_PUBLIC_CONVEX_URL is not set. Set it to the deployment URL, or explicitly set it to an empty string to build the site on fixtures.',
    );
  }
}

const nextConfig = (phase: PHASE_TYPE): NextConfig => {
  assertBackendIsConfigured(phase);

  return {
    reactStrictMode: true,
    productionBrowserSourceMaps: false,
    devIndicators: false,
    async headers() {
      return [
        { source: '/:path*', headers: securityHeaders },
        {
          source: '/sw.js',
          headers: [
            { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
            { key: 'Service-Worker-Allowed', value: '/' },
          ],
        },
        {
          source: '/manifest.webmanifest',
          headers: [
            { key: 'Content-Type', value: 'application/manifest+json' },
            { key: 'Cache-Control', value: 'public, max-age=3600' },
          ],
        },
        {
          source: '/icons/:path*',
          headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
        },
      ];
    },
    images: {
      formats: ['image/avif', 'image/webp'],
      deviceSizes: [360, 414, 640, 750, 828, 1080, 1200, 1920],
      imageSizes: [32, 48, 64, 96, 128, 256, 384],
      qualities: [72, 75],
      remotePatterns: [
        { protocol: 'https', hostname: '**.r2.cloudflarestorage.com', pathname: '/**' },
        { protocol: 'https', hostname: '**.s3.amazonaws.com', pathname: '/**' },
        { protocol: 'https', hostname: '**.backblazeb2.com', pathname: '/**' },
        { protocol: 'https', hostname: '*.convex.cloud', pathname: '/**' },
      ],
    },
  };
};

export default withSentryConfig(nextConfig, {
  silent: true,
  widenClientFileUpload: true,
});
