import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The shared packages are published as compiled ESM, but their source maps
  // point back at the workspace TypeScript, so the browser console shows the
  // original file names.
  productionBrowserSourceMaps: false,
};

export default nextConfig;
