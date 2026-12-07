import { scrubEvent, scrubSpan } from './src/lib/monitoring/scrub';

/**
 * The browser half of the error monitoring.
 *
 * The DSN is public — it is a write-only key for one project, and it is
 * already in the client bundle of every monitoring product. What must never
 * be public is a *secret*, and none is used here.
 *
 * Every event is scrubbed before it leaves the browser, so a customer's
 * details never reach the monitoring vendor, even if an error happens to
 * carry a request body.
 */
export const sentryClientConfig = {
  /** The project to report to. Without it, monitoring stays off. */
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,

  /** Monitoring is off until a DSN is configured. */
  enabled: Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN),

  /** Which deployment this is — `production`, `preview` or `development`. */
  environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ?? process.env.NODE_ENV,

  /** The release the error belongs to, so a regression can be found. */
  release: process.env.NEXT_PUBLIC_SENTRY_RELEASE,

  /**
   * How much traffic is traced.
   *
   * A tenth is enough to see the shape of the site's performance without
   * paying for every request.
   */
  tracesSampleRate: 0.1,

  /**
   * Which origins may receive the trace header.
   *
   * The Convex deployment is included so a browser trace and the backend call
   * it made can be read as one journey.
   */
  tracePropagationTargets: [/^https:\/\/[a-z0-9-]+\.convex\.cloud/],

  /**
   * Do not attach the signed-in person to an event.
   *
   * The monitoring SDK does not collect personal data unless it is told to,
   * and it is not told to here. The platform holds identity documents, so the
   * default is the one that is wanted.
   */

  /** Scrub every event before it is sent. */
  beforeSend: scrubEvent,

  /** Scrub every span's attributes before it is sent. */
  beforeSendSpan: scrubSpan,
};
