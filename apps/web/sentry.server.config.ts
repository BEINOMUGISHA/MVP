import * as Sentry from '@sentry/nextjs';

import { scrubEvent, scrubSpan } from './src/lib/monitoring/scrub';

/**
 * The server half of the error monitoring.
 *
 * This file is imported by `instrumentation.ts` when the server runtime
 * starts, and it initialises the SDK as a side effect of being loaded — which
 * is how the Next.js instrumentation hook is meant to be used.
 *
 * The DSN may be set separately for the server (`SENTRY_DSN`) or shared with
 * the browser (`NEXT_PUBLIC_SENTRY_DSN`). The server never sends anything
 * that has not been scrubbed: the request that failed carries a customer's
 * details, and that request is exactly what would be reported.
 */
Sentry.init({
  /** The project to report to. Without it, monitoring stays off. */
  dsn: process.env.SENTRY_DSN ?? process.env.NEXT_PUBLIC_SENTRY_DSN,

  /** Monitoring is off until a DSN is configured. */
  enabled: Boolean(process.env.SENTRY_DSN ?? process.env.NEXT_PUBLIC_SENTRY_DSN),

  /** Which deployment this is. */
  environment: process.env.SENTRY_ENVIRONMENT ?? process.env.NODE_ENV,

  /** The release the error belongs to. */
  release: process.env.SENTRY_RELEASE,

  /** A tenth of the traffic is traced. */
  tracesSampleRate: 0.1,

  /**
   * The person who was signed in is not attached to an event. The monitoring
   * SDK does not collect personal data unless it is told to, and it is not
   * told to here.
   */

  /** Scrub every event before it is sent. */
  beforeSend: scrubEvent,

  /** Scrub every span's attributes before it is sent. */
  beforeSendSpan: scrubSpan,
});
