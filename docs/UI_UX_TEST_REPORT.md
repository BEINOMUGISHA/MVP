# UI and responsive test report

**Project:** WEB INFO-NET  
**Audit date:** 19 December 2026  
**Build:** local Next.js production build with `NEXT_PUBLIC_CONVEX_URL` forced to an empty string

## Scope and method

The public site was checked in Chromium desktop and mobile browser profiles.
The exhaustive responsive matrix covers eight public routes at 320, 360, 390,
414, 430, 768, 1024, 1280, 1440 and 1920 CSS pixels. The separate public
journey suite checks anonymous search, browsing a listing gallery, mobile
search, and navigation. Authenticated dashboards were not visually exercised:
isolated accounts for the 13 roles were not available.

The offline build deliberately uses sample listings. Every screenshot and
browser observation is therefore evidence of rendering and interaction with
the sample fixture, not evidence of live inventory or production metrics.

## Findings and corrections

- At 1024px and 1280px, the full desktop header did not fit. The desktop links
  now begin at 1440px; the menu button and drawer remain available below that
  width, and the install action begins at 2xl.
- At 320px, the map layout could exceed its container. The map grid and its
  children now use a single narrow-screen column with `min-w-0` constraints.
- The verified-agency cards had a 331px intrinsic width in a 320px viewport.
  The agency grid, reveal wrapper and card now allow their grid item to shrink.
- The featured listing grid also receives explicit `min-w-0` constraints.
- The anonymous-search browser check now reads the result summary from the
  results region. Its earlier nested text locator timed out despite the page
  showing a non-zero result count.

## Results

The full browser run contained 698 tests. Before the last agency-card fix, 696
passed and two failed on the same 320px homepage overflow (desktop and mobile
profiles). Both exact cases passed after rebuilding and retesting. The other
696 cases passed in the full run. This records complete combined coverage, not
a single 698-test run on the final source.

The focused post-build run passed 18/18 tests for the 320px viewport and
anonymous public journeys. A final focused QA retest passed 2/2 cases for the
320px homepage in desktop and mobile profiles. The complete public-page
performance suite passed 8/8 desktop and mobile-profile checks; measurements
are in [`PERFORMANCE_REPORT.md`](./PERFORMANCE_REPORT.md).

## Actual browser screenshots

Screenshots were captured from the local production build at 1440×1000 desktop
and 390×844 mobile viewport sizes:

- [Public homepage — desktop](./audit-evidence/screenshots/public-home-desktop.png)
- [Public listings — desktop](./audit-evidence/screenshots/public-listings-desktop.png)
- [Property detail — desktop](./audit-evidence/screenshots/public-property-desktop.png)
- [Public homepage — mobile](./audit-evidence/screenshots/public-home-mobile.png)
- [Public listings — mobile](./audit-evidence/screenshots/public-listings-mobile.png)
- [Property detail — mobile](./audit-evidence/screenshots/public-property-mobile.png)

These are first-viewport captures of the actual application, not the inspiration
images. Authenticated role dashboards, payment states, onboarding and native
screenshots remain blocked pending test accounts and Android/iOS devices.

## Remaining visual review

No WCAG audit tool, screen reader, real-device touch test, constrained-network
session or all-role signed-in visual review was run. The responsive checks do
not establish full accessibility conformance or feature parity for every role.

## 20 December 2026 current-HEAD run

The current production build was served at `http://localhost:3120` with
`NEXT_PUBLIC_CONVEX_URL` forced empty. Playwright ran the desktop and mobile
browser projects: 697/698 passed. One desktop homepage search interaction
timed out at 45 seconds while the page remained on `/`. The same mobile-profile
journey passed, and the exact desktop test passed on an isolated one-worker
retry in 4.8 seconds. No form change was made; the full-run timeout was not
reproduced.

Current runtime captures are under
[`audit-evidence/ui-ux/public/web`](audit-evidence/ui-ux/public/web/README.md):
home, listings and property detail at desktop and mobile-web sizes. These show
the current offline sample-fixture state, not authenticated role screens and
not native mobile.

The expanded focused desktop route suite passed 99/99 checks: 86 static routes,
expected signed-out redirects, linked listing/agency/agent detail pages and
selected signed-out privacy checks. Eight public pages also passed responsive
checks at ten widths in both desktop and mobile browser profiles.
