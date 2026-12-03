import { ConvexReactClient } from 'convex/react';

/**
 * The Convex client used by the mobile app.
 *
 * `EXPO_PUBLIC_CONVEX_URL` is exposed to the app bundle by Expo, so it must
 * only ever hold a public deployment URL — never a secret.
 */
const convexUrl = process.env.EXPO_PUBLIC_CONVEX_URL;

export const convexClient = convexUrl ? new ConvexReactClient(convexUrl) : null;

export const hasConvexBackend = Boolean(convexUrl);
