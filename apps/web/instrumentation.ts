import * as Sentry from '@sentry/nextjs';

/**
 * Start the server error monitoring.
 *
 * Next.js calls `register` once when the server runtime boots, before any
 * request is handled. The runtime decides which SDK build to load, because the
 * node and edge runtimes need different ones.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('./sentry.server.config');
  }

  if (process.env.NEXT_RUNTIME === 'edge') {
    await import('./sentry.edge.config');
  }
}

/**
 * Report an error that happened while a request was being handled.
 *
 * Next.js calls this for every uncaught error in a server component, a route
 * handler or a middleware — the ones that would otherwise vanish into the
 * server log. The error monitoring SDK provides the handler, and it scrubs the
 * request before it is sent, so the report carries the route and the failure
 * but not the customer.
 */
export const onRequestError = Sentry.captureRequestError;
