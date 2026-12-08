/**
 * Shared waiting for the browser tests.
 */

/**
 * How long a navigation may take.
 *
 * The first request for a route is paid for by the server: it loads that
 * route's modules and renders the page for the first time. On a cold server
 * that is seconds rather than milliseconds, and on a busy machine — a laptop
 * running a build, a bundler and a test suite at the same time — it is more.
 *
 * These tests are about *where* the visitor lands and *what they can see*, not
 * about how quickly the page arrives. Waiting fifteen seconds for a URL that
 * the server is still compiling is a flaky test, not a strict one.
 *
 * The speed of the site is measured by the performance spec, against a warmed
 * route, against a stated budget. That is where a number about time belongs.
 */
export const NAVIGATION_TIMEOUT = 30_000;
