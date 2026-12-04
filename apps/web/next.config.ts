import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The shared packages are published as compiled ESM, but their source maps
  // point back at the workspace TypeScript, so the browser console shows the
  // original file names.
  productionBrowserSourceMaps: false,
  // The development overlay sits on top of the interface and would appear in
  // every design review screenshot.
  devIndicators: false,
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

export default nextConfig;
