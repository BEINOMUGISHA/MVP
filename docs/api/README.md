# Convex API reference

The functions defined in [`convex/`](../../convex). Every function validates
its arguments with the shared Zod schemas and checks authorisation before
touching data.

**Status:** these functions are written and type-check, but the deployment has
not been created — running `pnpm --filter @webinfo-net/web convex dev` against
your own account publishes them.

---

## Conventions

| Rule        | Detail                                                                                                   |
| ----------- | -------------------------------------------------------------------------------------------------------- |
| Naming      | `module.action` — `properties.listProperties`, `agencies.createAgency`                                   |
| Errors      | A typed `ConvexError` with `{ code, message }`                                                           |
| Error codes | `unauthenticated`, `forbidden`, `not-found`, `validation-failed`, `conflict`, `rate-limited`, `internal` |
| Auth        | Every mutation requires a signed-in user                                                                 |
| Tenancy     | Every agency-scoped function scopes by `agencyId` from the resource                                      |

---

## `users.ts`

### `users.me` — query

The signed-in user's profile. `passwordHash` is stripped before returning.

**Auth:** required.

### `users.myAgencies` — query

The agencies the signed-in user belongs to.

**Auth:** required.

### `users.updateProfile` — mutation

Update the signed-in user's own name, phone or avatar.

**Arguments**

| Field             | Type   | Required |
| ----------------- | ------ | -------- |
| `input.fullName`  | string | no       |
| `input.phone`     | string | no       |
| `input.avatarUrl` | string | no       |

**Auth:** required.

---

## `properties.ts`

### `properties.listProperties` — query

Public listing search.

**Arguments**

| Field                                    | Type                                 | Notes                                                      |
| ---------------------------------------- | ------------------------------------ | ---------------------------------------------------------- |
| `filters`                                | object                               | Optional; validated by `searchPropertiesSchema`            |
| `filters.district`                       | district                             |                                                            |
| `filters.propertyType`                   | property type                        |                                                            |
| `filters.transactionType`                | `sale`/`rent`/`sale-or-rent`/`lease` |                                                            |
| `filters.minPrice` / `maxPrice`          | number                               | Sale side, in UGX                                          |
| `filters.minRent` / `maxRent`            | number                               | Rent side, in UGX                                          |
| `filters.bedrooms` / `filters.bathrooms` | number                               | Minimum, not exact                                         |
| `filters.amenities`                      | string[]                             | Must all be present                                        |
| `filters.agencyId`                       | string                               |                                                            |
| `filters.sort`                           | enum                                 | `newest`, `price-asc`, `price-desc`, `popular`, `featured` |
| `filters.limit`                          | number                               | 1–60, default 24                                           |
| `cursor`                                 | string                               | Continuation cursor                                        |

**Returns** `{ items, continueCursor, hasMore }`.

**Auth:** optional. Anonymous callers see published listings only. An agency
member filtering by their own agency also sees their unpublished listings.

### `properties.getProperty` — query

One listing. Drafts are visible only to the owning agency.

**Arguments:** `propertyId`.

**Returns:** the property, or `null`.

**Side effect:** increments `viewCount` for a published listing.

### `properties.createProperty` — mutation

Create a listing as a **draft**.

**Arguments:** `agencyId`, `input` (validated by `createPropertySchema`).

**Auth:** required, plus the `property:create` permission in that agency.

**Returns:** the new property id.

### `properties.changePropertyStatus` — mutation

Move a listing through its lifecycle.

**Arguments:** `propertyId`, `status`.

**Auth:** required, plus the `property:publish` permission in that agency.

**Side effect:** stamps `publishedAt` on the first publish.

---

## `agencies.ts`

### `agencies.listAgencies` — query

Active agencies, newest first.

**Arguments:** `limit` (optional).

### `agencies.getAgencyBySlug` — query

One agency by its URL slug.

**Arguments:** `slug`.

### `agencies.createAgency` — mutation

Register an agency. The creator becomes its owner.

**Arguments:** `input` (validated by `createAgencySchema`).

**Auth:** required.

**Side effect:** creates an `agentProfiles` row granting
`agency-owner`, `canManageListings` and `canManageTeam`.

**Note:** a new agency starts with `isVerified: false`. A platform
administrator must approve it before its listings can go live.

---

## `inquiries.ts`

### `inquiries.createInquiry` — mutation

Send an enquiry about a listing.

**Arguments:** `propertyId`, `input` (validated by `createInquirySchema`).

**Auth:** required.

**Side effects:** increments the listing's `inquiryCount` and creates a
notification for the listing agent.

**Rejects:** enquiries against a listing that is not `published`.

### `inquiries.listMyInquiries` — query

The enquiries addressed to the signed-in agent.

**Arguments:** `limit` (optional).

**Auth:** required.

### `inquiries.markInquiryRead` — mutation

Mark an enquiry as read.

**Arguments:** `inquiryId`.

**Auth:** required, and the caller must own the enquiry.

### `inquiries.listMyNotifications` — query

The signed-in user's notifications, newest first.

**Arguments:** `limit` (optional).

**Auth:** optional — returns `[]` for an anonymous caller.

---

## Errors

```ts
import { ConvexError } from 'convex/values';

throw new ConvexError({
  code: 'forbidden',
  message: 'You do not have permission to perform this action.',
});
```

Clients should branch on `code`, not on the message — messages are written
for people and may change.

| Code                | Meaning                                 | Typical client response              |
| ------------------- | --------------------------------------- | ------------------------------------ |
| `unauthenticated`   | Not signed in                           | Send to the sign-in screen           |
| `forbidden`         | Signed in but not allowed               | Show a clear "not permitted" message |
| `not-found`         | The resource does not exist             | Show a not-found state               |
| `validation-failed` | The input is invalid                    | Show field-level errors              |
| `conflict`          | The action conflicts with current state | Refresh and ask again                |
| `rate-limited`      | Too many requests                       | Back off and retry                   |
| `internal`          | Unexpected failure                      | Show a generic error and log it      |

---

## Not implemented yet

These are planned and named so the client can be built against a stable shape:

| Function                   | Purpose                              |
| -------------------------- | ------------------------------------ |
| `agents.invite`            | Invite an agent into an agency       |
| `agents.updatePermissions` | Change an agent's agency permissions |
| `properties.update`        | Edit an existing listing             |
| `properties.delete`        | Remove a listing                     |
| `favorites.toggle`         | Save or unsave a listing             |
| `tenants.*`                | Manage tenants and KYC               |
| `leases.*`                 | Create, renew and terminate leases   |
| `payments.record`          | Record a rent payment                |
| `maintenanceRequests.*`    | Raise and resolve maintenance issues |
| `notifications.markRead`   | Mark a notification as read          |
| `auditLogs.list`           | Review the audit trail               |

See [../../DEVELOPMENT_PLAN.md](../../DEVELOPMENT_PLAN.md) for the milestone
each belongs to.
