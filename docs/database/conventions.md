# Database conventions

Rules that keep the Convex database consistent as it grows.

---

## Naming

| Element     | Rule                                 | Example                                |
| ----------- | ------------------------------------ | -------------------------------------- |
| Table       | Plural, snake_case                   | `agentProfiles`, `maintenanceRequests` |
| Field       | camelCase                            | `rentAmount`, `paymentPeriod`          |
| Index       | `by_<field>` or `by_<field>_<field>` | `by_agency_status`                     |
| Boolean     | `is`/`has`/`can` prefix              | `isVerified`, `canManageListings`      |
| Timestamp   | `createdAt`, `updatedAt`             | —                                      |
| Foreign key | Singular of the referenced table     | `agencyId`, `propertyId`               |

---

## Types

| Data                | Convex type               | Note                                    |
| ------------------- | ------------------------- | --------------------------------------- |
| Money               | `v.number()`              | Whole Ugandan shillings — see ADR-010   |
| Timestamp           | `v.number()`              | Unix milliseconds                       |
| Enum                | `v.union(v.literal(...))` | Closed sets only                        |
| Text                | `v.string()`              | Always bounded by the validation schema |
| Optional            | `v.optional(...)`         | Only for genuinely absent values        |
| Structured metadata | `v.any()`                 | Restricted to `auditLogs.metadata`      |

**Never** use `v.any()` for user input. It appears once, for audit metadata,
and that is deliberate.

---

## Required versus optional

A field is optional (`v.optional`) only when the absence is meaningful:

- `price` — absent on a rental listing.
- `publishedAt` — absent until the listing goes live.
- `nationalIdNumber` — absent until KYC is completed.

A field that is simply "not set yet" should be `false`, `0` or `''` rather
than optional, so a missing value never has to be distinguished from a zero.

---

## Consistency rules

1. **Timestamps are written on every mutation.** A document that says
   `updatedAt` must have it set to the time of the last write.
2. **Counters are updated in the same operation as the event.** A counter that
   can drift from its source is worse than no counter.
3. **`agencyId` is copied, not derived at read time.** Storing it makes the
   index possible.
4. **Status changes go through a dedicated mutation**, never a generic patch.
   A status transition often has side effects — `publishedAt`, notifications,
   audit rows — that a generic patch would skip.

---

## Adding a table

1. Add the table to `convex/schema.ts` with validators for every field.
2. Add indexes for the filters it will be queried by.
3. Add the matching type to `packages/shared/src/types/domain.ts`.
4. Add validation to `packages/validation` if it accepts user input.
5. Write the queries in the owning module — `convex/properties.ts`,
   `convex/agencies.ts`, and so on.
6. Document it in [../../DATABASE.md](../../DATABASE.md).

---

## Adding an index

An index is not free — it costs storage and write time. Add one when a filter
will run on that table, and add it in the same change as the filter.

```
by_agency_status  →  agencyId, status
```

The field order matters: the first field is the one that scopes the query.
A filter on `status` alone needs a different index.
