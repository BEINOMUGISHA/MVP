import { NextResponse } from 'next/server';

/**
 * Is the platform healthy?
 *
 * This is the endpoint an uptime monitor watches. It answers one question:
 * *can this deployment serve traffic?*
 *
 * It reports three things:
 *
 *  - the deployment itself is alive — this route answered at all;
 *  - the backend is configured and answering;
 *  - which release this is, so a report from a monitor can be tied to a
 *    deployment.
 *
 * What it deliberately does not do is describe the configuration. The payment
 * gateway's mode, which providers are live, what the deployment's environment
 * holds — none of that is public information, and a health endpoint is the
 * last place that would leak it.
 */

/** How long the backend is given to answer before it is called unreachable. */
const BACKEND_TIMEOUT_MS = 4000;

export const dynamic = 'force-dynamic';

export async function GET() {
  const release =
    process.env.SENTRY_RELEASE ??
    process.env.VERCEL_GIT_COMMIT_SHA ??
    process.env.NEXT_PUBLIC_SENTRY_RELEASE ??
    'unknown';

  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;

  if (!convexUrl) {
    // The site runs on its fixtures when no backend is configured, so this is
    // a degraded state rather than a broken one. It is reported as such.
    return NextResponse.json(
      {
        status: 'degraded',
        release,
        backend: { configured: false, reachable: false },
        reason: 'No Convex deployment is configured; the site is serving fixtures.',
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), BACKEND_TIMEOUT_MS);

  let reachable = false;

  try {
    const response = await fetch(`${convexUrl}/version`, {
      signal: controller.signal,
      cache: 'no-store',
    });

    reachable = response.ok;
  } catch {
    reachable = false;
  } finally {
    clearTimeout(timer);
  }

  const status = reachable ? 'ok' : 'degraded';

  return NextResponse.json(
    {
      status,
      release,
      backend: { configured: true, reachable },
      checkedAt: new Date().toISOString(),
    },
    {
      // A degraded backend is reported as such, but the route itself answered,
      // so it is not a 503 — an uptime monitor should keep watching rather
      // than treat this as a hard outage.
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}
