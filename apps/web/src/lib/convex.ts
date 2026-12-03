import { ConvexReactClient } from 'convex/react';

/**
 * The Convex client used by the web app.
 *
 * `NEXT_PUBLIC_CONVEX_URL` is injected by `convex dev` once the project has
 * been created. When it is missing the app still renders — it simply has no
 * backend to talk to yet.
 */
const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;

export const convexClient = convexUrl ? new ConvexReactClient(convexUrl) : null;

export const hasConvexBackend = Boolean(convexUrl);
