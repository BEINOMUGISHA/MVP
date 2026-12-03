# Query patterns

How to write Convex queries that stay fast as the data grows.

---

## Always use an index

```ts
// ✅ Index scan
await ctx.db
  .query('properties')
  .withIndex('by_agency_status', (q) =>
    q.eq('agencyId', agencyId).eq('status', 'published'),
  )
  .paginate({ numItems: 24, cursor });

// ❌ Full table scan, then filter in JavaScript
await ctx.db
  .query('properties')
  .filter((q) => q.eq(q.field('agencyId'), agencyId))
  .collect();
```

`.filter()` after `.query()` scans every document in the table. It is only
acceptable for tables that stay small — `users`, `agencies`, `agentProfiles` —
and even then an index is better.

---

## Filter on the index

Convex applies `.filter()` **after** the index scan. To keep the scan narrow,
push as much of the filter into the index as possible:

```ts
// Scans every published listing, then narrows to one district
await ctx.db
  .query('properties')
  .withIndex('by_status', (q) => q.eq('status', 'published'))
  .filter((q) => q.eq(q.field('district'), 'Kampala'))
  .collect();

// Scans only Kampala's published listings
await ctx.db
  .query('properties')
  .withIndex('by_district_status', (q) =>
    q.eq('district', 'Kampala').eq('status', 'published'),
  )
  .collect();
```

The second query touches a fraction of the rows. When a filter becomes common
enough to matter, add an index that covers it.

---

## Always paginate

```ts
.paginate({ numItems: 24, cursor })
```

`.collect()` on a table that grows with the business will eventually time out.
Return `continueCursor` and `hasMore` to the client.

**Page size limits.** The search schema caps a page at 60 items and a generic
cursor query at 100. Larger pages mean larger responses and slower renders on
low-end Android devices — which is a large share of the target market.

---

## Scope to one agency first

```ts
// ✅ The agency is the first filter
.withIndex('by_agency', (q) => q.eq('agencyId', agencyId))

// ❌ Reading everything and filtering afterwards
.collect().then((rows) => rows.filter((r) => r.agencyId === agencyId))
```

The second form reads other tenants' data into memory. It is also a
correctness risk: the moment someone forgets the filter, it becomes a data
leak. See [../../SECURITY.md](../../SECURITY.md).

---

## Sort on an indexed field

| Sort            | Index to use    |
| --------------- | --------------- |
| Newest first    | `by_created_at` |
| Price ascending | `by_price`      |
| Rent ascending  | `by_rent`       |
| Featured first  | `by_featured`   |

A sort on a field without an index forces a full scan plus an in-memory sort.

For a multi-key sort — "featured first, then newest" — use
`.order('desc')` on the primary index and apply the secondary key in
JavaScript over the page, as
`@webinfo-net/business-logic`'s `sortProperties` does.

---

## Use `.unique()` when the result must be singular

```ts
const user = await ctx.db
  .query('users')
  .withIndex('by_auth_subject', (q) => q.eq('authSubject', subject))
  .unique();
```

`.unique()` throws when there is more than one match, which surfaces a data
integrity problem immediately instead of silently taking the first row.

---

## Do not call an external service from a query

Queries must be fast and must not depend on a third party's uptime. External
calls belong in **actions**:

```ts
// ✅ Action — may call an external API
export const createUploadUrl = actionGeneric({ ... });

// ❌ Query — blocks on the network
export const listProperties = queryGeneric({ ... });
```

---

## Measure before optimising

```ts
import { performance } from 'node:perf_hooks';

const start = performance.now();
// ... the query ...
console.log(`listProperties took ${performance.now() - start}ms`);
```

Convex's dashboard also reports per-function latency. Fix the slowest
functions first, and add an index before reaching for a cache.
