/**
 * The old name for the scheduled sweep.
 *
 * The sweep used to fire only the viewing reminders. It now runs the whole
 * platform sweep — reminders, unpaid viewings, subscriptions, pass
 * entitlements, leases and agency workflows — so the work lives in
 * `../sweeps/route`.
 *
 * This route is kept for one release cycle so that a deployment which still
 * has the old schedule configured keeps working. It is the same handler, so
 * there is only one implementation to reason about.
 */
export { GET } from '../sweeps/route';

/** The route reads the request, so it is never cached. */
export const dynamic = 'force-dynamic';
