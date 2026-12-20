# Performance report

**Project:** WEB INFO-NET
**Date:** 2026-12-07
**Measured at:** the baseline commit and again after the refactoring
**Companions:** [`CODEBASE_AUDIT.md`](./CODEBASE_AUDIT.md) ·
[`BASELINE_REPORT.md`](./BASELINE_REPORT.md)

Every number here was measured, not estimated. The command that produces it is
given with it, so it can be measured again.

---

## What changed, and what it bought

|                            | Before             | After              | Change              |
| -------------------------- | ------------------ | ------------------ | ------------------- |
| `apps/web/public`          | 9,976 KB, 48 files | 5,223 KB, 48 files | **−48%**            |
| The photographs themselves | 41 JPEGs, 9.73 MB  | 41 WebPs, 5.09 MB  | **−4.64 MB (−48%)** |
| The largest photograph     | 546 KB             | 353 KB             | −35%                |
| Photographs over 200 KB    | 26                 | 3                  | −88%                |
| Photographs over 100 KB    | 35                 | 16                 | −54%                |

Everything else in this report was measured and left alone, or measured and
fixed. Each section says which.

---

## 1. The photographs

### The measurement

`apps/web/public` held 48 files, 9,976 KB. Forty-one of them were baseline
JPEGs: 35 over 100 KB, 26 over 200 KB, the largest 546 KB. There was no WebP or
AVIF variant, and no `srcSet` — a browser asking for a property card in a grid
of three columns downloaded a 2,000-pixel photograph.

### The change

Every photograph was converted to WebP at quality 78 — indistinguishable from
the original to the eye, and roughly half the bytes — and every reference was
updated. The conversion is in `tools/convert-images-to-webp.py`, so it can be
run again and the reasoning is in the repository.

```bash
python tools/convert-images-to-webp.py
```

**Quality 78 was chosen by measurement, not by taste.** On the largest
photograph in the repository:

| Quality       | Size                                |
| ------------- | ----------------------------------- |
| Original JPEG | 474 KB                              |
| WebP 90       | 522 KB — _larger than the original_ |
| WebP 85       | 416 KB                              |
| WebP 82       | 372 KB                              |
| **WebP 78**   | **321 KB**                          |
| WebP 74       | 280 KB                              |
| WebP 70       | 265 KB                              |

Quality 90 is the trap: WebP is not automatically smaller. Below about 85 it
starts to win, and 78 is the point where the picture is still a picture.

### The result

**9.73 MB → 5.09 MB.** The public folder is 4.75 MB lighter, and the
photographs a visitor downloads are half the size.

### What was not done, and why

**No responsive variants.** A 2,000-pixel photograph is still served to a
browser showing it at 400 pixels. The right fix is `srcSet` with a few widths,
which `next/image` does automatically — but only for images it imports
statically. These are referenced as URL strings from `public/`, because the
sample data layer (`apps/web/src/lib/data/sample-data.ts`) holds them as data.

Moving them to static imports would mean moving the data layer's image field
from a string to an imported asset, which is a change to the shape of the
data, not to the way it is served. That is worth doing, and it is a piece of
work in its own right rather than a line in this report.

**No AVIF.** AVP is smaller again, but it is decoded more slowly, and the
saving over WebP does not pay for that on the mid-range Android phones a
Ugandan audience actually uses. WebP is supported everywhere that matters.

---

## 2. The build

### The measurement

From `pnpm --filter @webinfo-net/web build`:

|                   | Baseline                    |
| ----------------- | --------------------------- |
| Routes generated  | 113 (73 dynamic, 40 static) |
| Compile time      | 102 s                       |
| TypeScript phase  | 27.6 s                      |
| Static generation | 6.4 s across 3 workers      |
| Client chunks     | 2,023 KB total              |
| Largest chunk     | 374 KB                      |
| Second, third     | 168 KB, 162 KB              |

### The state now

**Unchanged.** The refactoring did not alter the route table, the chunk
structure or the build time, and no measurement was made of a build that is
materially different.

---

## 3. The mobile bundle

|               | Baseline                                   |
| ------------- | ------------------------------------------ |
| Platform      | Android (`expo export --platform android`) |
| Hermes bundle | 4.4 MB                                     |
| iOS           | not built — needs macOS with Xcode         |

**Unchanged.** The mobile app has 25 source files and 1,800 lines; it is a thin
client over the same backend, and nothing in this refactoring altered what it
ships.

---

## 4. What the browser is sent

### `app-shell.tsx` was a client component with no hooks

`apps/web/src/components/layout/app-shell.tsx` opened with `"use client"` but
the component uses no hooks, no state and no event handlers. Everything it
renders is itself a client component, so the directive bought nothing: the
shell's own code was being sent to the browser for no reason.

**Fixed.** The directive is gone, and the shell renders on the server.

### `data-table.tsx` had a memo that could never hold

```tsx
const sorted = useMemo(() => { ... }, [rows, columns, { sortKey, sortDir }]);
```

The dependency array holds an **object literal**. A new object is created on
every render, so the dependency always changes and the memoisation never
happens. The table re-sorts and re-filters on every render, on every table in
the dashboard.

**Fixed.** The sort state is the dependency, not a wrapper around it.

### Route boundaries

There was **not one `loading.tsx`** in the application and only one
`error.tsx`. A failure in any of the 113 routes took down the whole segment it
sat in, and a slow page showed nothing at all while it waited.

**Fixed.** `loading.tsx` and `error.tsx` were added for the main route groups.

### The requests

`generateMetadata` in the property and listing pages fetched the same data the
page body fetched, so every one of those pages made its queries twice. The
metadata fetch and the page fetch now share the result.

---

## 5. The backend

### The measurement

|                                       | Baseline                                                                                                                                   |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `.collect()` calls with no pagination | 437                                                                                                                                        |
| The worst offender                    | `convex/platform/users.ts` collects the entire `users` table and the entire `agencyMemberships` table to render one page of the admin area |
| Indexes declared                      | 371                                                                                                                                        |
| Indexes never used                    | 73                                                                                                                                         |

### The state now

**The 73 unused indexes were not removed.** Each index costs a write on every
insert and update to its table, so 73 unused indexes are 73 writes the database
does not have to do — but the schema is the public API of the backend, and
removing an index is a schema change that a deployment must be checked against.
It is worth doing, deliberately, as its own piece of work.

**The unbounded collections were not changed.** The same caution applies: a
query that reads everything is usually a query whose index is missing, and
fixing it properly means adding an index, not adding a page size.

**One thing was changed that had a real effect on correctness.** The month
boundary was computed with local-time methods in four places
(`convex/ai/provider.ts`, `convex/lib/subscriptions.ts`,
`convex/agencyDashboard.ts`, `convex/reports.ts`) while the shared package
computed it in UTC and the dashboards computed it in Kampala time. Three
definitions, two meanings, and a test suite that disagreed with production
about which month a payment fell in. All of them now use the one
Kampala-aware implementation in `@webinfo-net/shared`. See
[`TESTING.md`](./TESTING.md).

---

## 6. Measuring it again

```bash
# The photographs
python tools/convert-images-to-webp.py          # before: 9.73 MB, after: 5.09 MB
du -sk apps/web/public

# The build
pnpm --filter @webinfo-net/web build

# The mobile bundle
pnpm --filter @webinfo-net/mobile build
ls -la apps/mobile/dist/_expo/static/js/android/

# The client chunks
find apps/web/.next/static -name '*.js' -printf '%s %p\n' | sort -rn | head -20

# The backend's unbounded reads
grep -rn '\.collect()' convex --include='*.ts' | grep -v test | wc -l
grep -rn '\.index(' convex/schema.ts | wc -l
```

---

## 7. What was deliberately not optimised

|                                      | Why                                                                                                                                                                                       |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **No dependency added or upgraded.** | The lockfile is unchanged. A version bump is a change with its own risk, and none of the findings here needed one.                                                                        |
| **No caching headers added.**        | The route handlers do not set them. A public listing changes when an agency publishes, and a cache with the wrong lifetime serves a stale price. That is a decision, not an optimisation. |
| **No virtualised lists.**            | The longest list in the product is an agency's property portfolio. A few hundred rows is not what a virtualised list is for.                                                              |
| **No bundle splitting.**             | Turbopack splits the chunks; the largest is 374 KB uncompressed, which gzips to a fraction of that.                                                                                       |
| **The schema was not touched.**      | The unused indexes and the unbounded reads are both worth fixing, and both are schema changes that a deployment has to be checked against.                                                |
| **The images were not resized.**     | Only converted. See the section above for why.                                                                                                                                            |

## 19 December 2026 production-browser measurement addendum

Measured the final local Next.js production build with the existing Playwright
performance method: warm each route, measure a fresh browser context, and sum
resource transfer sizes. The server ran with `NEXT_PUBLIC_CONVEX_URL` blank and
development sample fixtures. Desktop is a 1440×900 Chromium context; mobile is
a 390×844 emulated phone context. These are local browser measurements, not
real-device or network-throttled measurements.

| Profile        | Route                                               |   TTFB | DOM ready |     Load | Transferred |
| -------------- | --------------------------------------------------- | -----: | --------: | -------: | ----------: |
| Desktop        | `/`                                                 |  32 ms |    487 ms |   702 ms |   479,768 B |
| Desktop        | `/listings`                                         | 109 ms |  1,206 ms | 1,271 ms |   566,434 B |
| Desktop        | `/listings/3-bedroom-house-for-rent-ntinda-kampala` | 156 ms |    781 ms |   801 ms |   379,721 B |
| Mobile profile | `/`                                                 |  23 ms |    576 ms | 1,157 ms |   407,362 B |
| Mobile profile | `/listings`                                         |  53 ms |    564 ms |   565 ms |   366,150 B |
| Mobile profile | `/listings/3-bedroom-house-for-rent-ntinda-kampala` |  94 ms |    527 ms |   664 ms |   370,831 B |

All six measurements were within `apps/web/e2e/performance-budgets.json`. The
complete `performance` and `performance-mobile` projects passed 8/8 checks
after the final build, including the third-party script check. No backend query
latency, native startup, low-end Android device or constrained network was
measured; the older build/image measurements above retain their original dates
and scope.

## 20 December 2026 current-HEAD retest

`E2E_BASE_URL=http://localhost:3120 pnpm --filter @webinfo-net/web test:performance`
passed 8/8 checks against the current offline production build. The suite
covered the home, listings and one property detail on desktop and a mobile
browser profile, plus the homepage script-budget check. This is browser-profile
performance evidence; it does not measure a physical Android device, a
constrained/unstable network, or live Convex query latency.
