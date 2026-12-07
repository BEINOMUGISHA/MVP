import * as Sentry from '@sentry/nextjs';

import { sentryClientConfig } from './sentry.client.config';

/**
 * Start the browser error monitoring.
 *
 * Next.js loads this file once, before the application mounts, so an error
 * thrown while the first page is rendering is still reported.
 */
Sentry.init(sentryClientConfig);
