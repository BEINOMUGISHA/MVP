import * as Sentry from '@sentry/nextjs';

import { scrubEvent, scrubSpan } from './src/lib/monitoring/scrub';

/**
 * The edge half of the error monitoring.
 *
 * The edge runtime has its own SDK build, so it is configured separately from
 * the server. The scrubbing is the same: an edge function that fails has the
 * same request behind it as a server function that fails.
 */
Sentry.init({
  dsn: process.env.SENTRY_DSN ?? process.env.NEXT_PUBLIC_SENTRY_DSN,
  enabled: Boolean(process.env.SENTRY_DSN ?? process.env.NEXT_PUBLIC_SENTRY_DSN),
  environment: process.env.SENTRY_ENVIRONMENT ?? process.env.NODE_ENV,
  release: process.env.SENTRY_RELEASE,
  tracesSampleRate: 0.1,
  beforeSend: scrubEvent,
  beforeSendSpan: scrubSpan,
});
