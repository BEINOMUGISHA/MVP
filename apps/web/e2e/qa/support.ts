/**
 * Shared helpers for the system-wide QA browser suite.
 *
 * These tests are the QA department's own, not the product's. They exist to
 * answer one question per route, per control and per breakpoint: does the
 * thing actually work when a stranger is the one using it?
 */
import type { Page, Request } from '@playwright/test';

/** Every page the application serves, discovered from the source tree. */
export const QA_ROUTES = [
  '/',
  '/about',
  '/admin',
  '/admin/agencies',
  '/admin/agents',
  '/admin/analytics',
  '/admin/approvals',
  '/admin/audit',
  '/admin/billing',
  '/admin/commissions',
  '/admin/disputes',
  '/admin/fraud',
  '/admin/landlords',
  '/admin/listings',
  '/admin/payments',
  '/admin/plans',
  '/admin/refunds',
  '/admin/revenue',
  '/admin/security',
  '/admin/settings',
  '/admin/subscriptions',
  '/admin/users',
  '/admin/viewing-passes',
  '/admin/trust',
  '/agencies',
  '/assistant',
  '/account',
  '/account/landlord',
  '/account/tenancy',
  '/compare',
  '/contact',
  '/dashboard',
  '/dashboard/agents',
  '/dashboard/ai',
  '/dashboard/approvals',
  '/dashboard/automation',
  '/dashboard/commissions',
  '/dashboard/commissions/rules',
  '/dashboard/customers',
  '/dashboard/enquiries',
  '/dashboard/financials',
  '/dashboard/landlords',
  '/dashboard/leads',
  '/dashboard/leases',
  '/dashboard/maintenance',
  '/dashboard/payments',
  '/dashboard/properties',
  '/dashboard/properties/new',
  '/dashboard/rent',
  '/dashboard/reports',
  '/dashboard/settings',
  '/dashboard/subscription',
  '/dashboard/team',
  '/dashboard/tenants',
  '/dashboard/transactions',
  '/dashboard/viewing-passes',
  '/dashboard/viewings',
  '/dashboard/workspace',
  '/deals',
  '/design-system',
  '/forgot-password',
  '/getting-started',
  '/landlord',
  '/landlord/tenants',
  '/listings',
  '/login',
  '/map',
  '/messages',
  '/notifications',
  '/offline',
  '/passes',
  '/payment/return',
  '/pricing',
  '/privacy',
  '/profile',
  '/register',
  '/reset-password',
  '/saved',
  '/support',
  '/tenant',
  '/terms',
  '/viewing-pass',
  '/viewings',
  '/viewings/access',
  '/viewings/book',
  '/wallet',
] as const;

/** The routes whose parameter has to be filled in with a real record. */
export const QA_DYNAMIC_ROUTES = [
  '/agencies/:slug',
  '/agents/:id',
  '/listings/:id',
  '/listings/:id/book',
  '/viewings/:id',
] as const;

/** Signed-out route destinations that are part of the expected experience. */
export const QA_ROUTE_DESTINATIONS: Partial<Record<(typeof QA_ROUTES)[number], string>> = {
  '/getting-started': '/login',
  '/landlord': '/login',
  '/landlord/tenants': '/login',
  '/messages': '/notifications',
  '/tenant': '/login',
};

/** The API surface: every route handler the application exposes. */
export const QA_API_ROUTES = [
  '/api/admin/subscriptions',
  '/api/agency/branding',
  '/api/agency/commission-settings',
  '/api/agency/profile',
  '/api/agency/verification',
  '/api/ai/agency',
  '/api/ai/approvals',
  '/api/ai/compare',
  '/api/ai/search',
  '/api/ai/viewing',
  '/api/auth/sign-in',
  '/api/auth/sign-out',
  '/api/auth/sign-up',
  '/api/automation/run',
  '/api/automation/workflows',
  '/api/commissions',
  '/api/commissions/partners',
  '/api/commissions/rules',
  '/api/commissions/settlements',
  '/api/comparisons',
  '/api/contact',
  '/api/cron/reminders',
  '/api/cron/sweeps',
  '/api/favorites',
  '/api/health',
  '/api/inquiries',
  '/api/listings',
  '/api/payments/reconcile',
  '/api/payments/settlements',
  '/api/payments/simulate',
  '/api/properties',
  '/api/subscription/cancel',
  '/api/subscription/change-plan',
  '/api/subscription/payment',
  '/api/subscription/register',
  '/api/subscription/renew',
  '/api/subscription/resume',
  '/api/transactions',
  '/api/viewing-passes',
  '/api/viewing-passes/packages',
  '/api/viewing-passes/purchase',
  '/api/viewings/access',
  '/api/viewings/book',
  '/api/viewings/directions',
  '/api/viewings/journey',
  '/api/viewings/map',
  '/api/viewings/navigation',
  '/api/viewings/slots',
] as const;

/**
 * Third-party hosts whose failure is not this application's failure.
 *
 * The map, the fonts and the error reporting are all outside the boundary of
 * the code under test, and the test machine has no route to some of them.
 * Their absence is recorded, not asserted on.
 */
const THIRD_PARTY = [
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'maps.googleapis.com',
  'maps.gstatic.com',
  'www.google.com',
  'google.com/maps',
  'sentry.io',
  'vercel.app',
  'googletagmanager.com',
  // The Vercel analytics script is served by the Vercel edge, not by the
  // application. It is absent on a self-hosted or local server, and its
  // absence says nothing about the application.
  '/_vercel/insights',
];

export function isThirdParty(url: string): boolean {
  return THIRD_PARTY.some((host) => url.includes(host));
}

export interface PageProblems {
  consoleErrors: string[];
  pageErrors: string[];
  failedRequests: string[];
  badResponses: string[];
}

/**
 * Watch a page for the four ways a browser says something is wrong.
 *
 * - a console error the page itself raised;
 * - an uncaught exception;
 * - a request that never completed;
 * - a response the server answered with an error status.
 */
export function watchForProblems(page: Page): PageProblems {
  const problems: PageProblems = {
    consoleErrors: [],
    pageErrors: [],
    failedRequests: [],
    badResponses: [],
  };

  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    if (isThirdParty(text)) return;
    // A failed resource is reported by the response handler, with its
    // status and its URL. Repeating it here would only make the list
    // longer without making it clearer.
    if (text.startsWith('Failed to load resource')) return;
    problems.consoleErrors.push(text.slice(0, 300));
  });

  page.on('pageerror', (error) => {
    problems.pageErrors.push(String(error.message).slice(0, 300));
  });

  page.on('requestfailed', (request: Request) => {
    if (isThirdParty(request.url())) return;
    const failure = request.failure()?.errorText ?? '';
    if (failure.includes('ERR_ABORTED')) return;
    problems.failedRequests.push(failure + ' ' + request.url().slice(0, 250));
  });

  page.on('response', (response) => {
    if (response.status() < 400) return;
    if (isThirdParty(response.url())) return;
    problems.badResponses.push(response.status() + ' ' + response.url().slice(0, 250));
  });

  return problems;
}

/** How far the page may scroll sideways before it counts as broken. */
export async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => {
    const root = document.documentElement;
    return root.scrollWidth - root.clientWidth;
  });
}

/** The text a page actually shows, with the framework's own markup removed. */
export async function visibleText(page: Page): Promise<string> {
  const text = await page.evaluate(() => document.body?.innerText ?? '');
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Wait for a page to finish streaming.
 *
 * The application answers with its shell first and sends the real content in
 * a later stream, so the document briefly holds nothing but the loading
 * placeholder ("Loading\u2026"). Measuring the page in that window records
 * the placeholder instead of the page, which is a fault in the measurement
 * rather than in the product. This waits for the placeholder to be replaced
 * and gives up quietly, so that the assertion after it reports what was
 * really on the screen.
 */
export async function waitForRendered(page: Page): Promise<void> {
  await page
    .waitForFunction(
      () => {
        const text = (document.body?.innerText ?? '').replace(/\s+/g, ' ').trim();
        return text.length > 0 && !/^Loading\u2026?$/.test(text);
      },
      undefined,
      { timeout: 20_000 },
    )
    .catch(() => undefined);
}

/**
 * Pages that deliberately show the states the product defines.
 *
 * The design system page is a gallery: it renders every component in every
 * state, including the error state, as a specimen. A detector that looks
 * for the words of a crash will therefore read that page as a crash, when
 * the page is in fact a catalogue of them. These pages are still checked
 * for the route answering, the layout holding and the browser staying
 * quiet; only the crash-marker reading is set aside for them.
 */
export const DEMO_ROUTES = ['/design-system'] as const;

/** The markers that mean the page crashed rather than rendered. */
export const CRASH_MARKERS = [
  'Application error: a server-side exception has occurred',
  'Internal Server Error',
  'This page could not be found.',
  'Something went wrong',
];
