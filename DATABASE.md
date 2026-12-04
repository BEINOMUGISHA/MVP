# Database

The platform uses the **Convex database**. This document describes every
table, its indexes, the relationships between tables and the rules that keep
the data consistent.

Source of truth: [`convex/schema.ts`](./convex/schema.ts).

---

## Conventions

| Convention  | Rule                                                             |
| ----------- | ---------------------------------------------------------------- |
| Identifiers | Convex document IDs (`Id<'table'>`) are used as foreign keys     |
| Timestamps  | Unix milliseconds as numbers (`createdAt`, `updatedAt`)          |
| Money       | Whole Ugandan shillings as numbers — UGX has no minor unit       |
| Tenancy     | Every agency-owned table carries `agencyId` and is indexed by it |
| Deletion    | Soft deletes are not used; relationships are removed explicitly  |
| Booleans    | Always present, never `undefined` — use `false` for "no"         |

### Why denormalised counters

`properties` carries `viewCount`, `inquiryCount` and `favoriteCount`. Sorting
a search result by "popular" without reading every inquiry document is the
difference between a fast query and an expensive one. The counters are
maintained inside the same transaction as the event that changes them.

---

## Entity relationships

```
users ──1:1──► agentProfiles ──N:1──► agencies
  │                  │                    │
  │                  │                    │  agencyId (tenant key)
  │                  ▼                    ▼
  │              properties ◄──────────────┤
  │                 │  │                   │
  │                 │  └──► inquiries     │
  │                 │  └──► favorites     │
  │                 │  └──► propertyDocuments
  │                 │  └──► maintenanceRequests ──► tenants ──► leases ──► payments
  │                 ▼
  └──────────────► notifications
```

---

## Tables

### `users`

People with an account on the platform.

| Field                     | Type    | Notes                                                                 |
| ------------------------- | ------- | --------------------------------------------------------------------- |
| `email`                   | string  | Unique in practice; indexed                                           |
| `phone`                   | string  | Normalised to `+256XXXXXXXXX`; indexed                                |
| `fullName`                | string  | Display name                                                          |
| `passwordHash`            | string? | Only when the account uses password auth                              |
| `authSubject`             | string? | Subject claim from the identity provider; indexed                     |
| `role`                    | enum    | `customer`, `agent`, `agency-owner`, `agency-admin`, `platform-admin` |
| `avatarUrl`               | string? | Profile photo                                                         |
| `isVerified`              | boolean | Identity confirmed                                                    |
| `isSuspended`             | boolean | Suspended accounts cannot sign in                                     |
| `kycStatus`               | enum    | `unverified`, `pending`, `verified`, `rejected`                       |
| `createdAt` / `updatedAt` | number  | Milliseconds                                                          |

**Indexes:** `by_email`, `by_phone`, `by_role`, `by_auth_subject`

`authSubject` is the bridge to the identity provider. A signed-in caller is
resolved to a user document through it, which is why every protected Convex
function starts with `requireUser(ctx)`.

---

### `agencies`

The property businesses on the platform. This is the tenant boundary.

| Field                           | Type      | Notes                                         |
| ------------------------------- | --------- | --------------------------------------------- |
| `name`                          | string    | Trading name                                  |
| `slug`                          | string    | URL identifier; indexed and unique            |
| `description`                   | string?   | Public profile copy                           |
| `logoUrl` / `coverUrl`          | string?   | Brand assets                                  |
| `contactEmail` / `contactPhone` | string    | Public contact details                        |
| `address`                       | string?   | Office address                                |
| `district`                      | district? | Where the agency operates                     |
| `isVerified`                    | boolean   | Platform has confirmed the business           |
| `isActive`                      | boolean   | Suspended agencies drop out of listings       |
| `commissionRate`                | number    | Percentage charged on a completed transaction |
| `createdAt` / `updatedAt`       | number    |                                               |

**Indexes:** `by_slug`, `by_district`, `by_active`

---

### `agentProfiles`

Membership of a user in an agency, with agency-scoped permissions.

| Field                     | Type     | Notes                                        |
| ------------------------- | -------- | -------------------------------------------- |
| `userId`                  | string   | The member; indexed                          |
| `agencyId`                | string   | The agency; indexed                          |
| `title`                   | string?  | Job title shown on listings                  |
| `roles`                   | string[] | `agent`, `agency-admin`, `agency-owner`      |
| `canManageListings`       | boolean  | May publish and feature listings             |
| `canManageTeam`           | boolean  | May manage agents and agency settings        |
| `isActive`                | boolean  | A deactivated member loses all agency access |
| `createdAt` / `updatedAt` | number   |                                              |

**Indexes:** `by_user`, `by_agency`, `by_agency_user`

A user may belong to more than one agency, so `by_user` returns a list. The
composite `by_agency_user` index resolves "is this user a member of this
agency?" in one lookup.

---

### `properties`

The listing table — the centre of the product.

| Field                                          | Type     | Notes                                                                               |
| ---------------------------------------------- | -------- | ----------------------------------------------------------------------------------- |
| `agencyId`                                     | string   | Owning agency; indexed                                                              |
| `agentId`                                      | string   | Listing agent; indexed                                                              |
| `title`                                        | string   | Public headline                                                                     |
| `slug`                                         | string?  | The shareable public identifier; indexed                                            |
| `reference`                                    | string?  | The agency's own reference, e.g. `WIN-KLA-00421`; unique within the agency          |
| `description`                                  | string   | Long-form copy                                                                      |
| `propertyType`                                 | enum     | `apartment`, `flat`, `house`, `hotel`, `hostel`, `warehouse`, `land`, … (16 values) |
| `transactionType`                              | enum     | `sale`, `rent`, `sale-or-rent`, `lease`                                             |
| `status`                                       | enum     | `draft`, `pending-review`, `published`, `rejected`, `expired`, `rented`, `sold`     |
| `price`                                        | number?  | Sale price                                                                          |
| `rentAmount`                                   | number?  | Rent per payment period                                                             |
| `currency`                                     | enum     | `UGX`, `USD`, `EUR`, `GBP`, `KES`, `TZS`                                            |
| `paymentPeriod`                                | enum?    | `monthly`, `quarterly`, `semi-annual`, `annual`                                     |
| `negotiability`                                | enum     | `negotiable`, `fixed`                                                               |
| `bedrooms` / `bathrooms`                       | number   | Whole numbers                                                                       |
| `sizeSqm` / `plotSizeSqm`                      | number?  | Areas in square metres                                                              |
| `parkingSpaces`                                | number   | Parking spaces included with the property                                           |
| `furnishing`                                   | enum     | `unfurnished`, `semi-furnished`, `furnished`                                        |
| `district`                                     | district | Indexed with `status`                                                               |
| `city`                                         | string?  | The city or town; indexed with the district                                         |
| `area`                                         | string?  | Neighbourhood, e.g. "Ntinda"                                                        |
| `address`                                      | string?  | Street address                                                                      |
| `latitude` / `longitude`                       | number?  | Geo coordinates; indexed together                                                   |
| `availabilityStatus`                           | enum     | `available-now`, `available-from`, `occupied`, `let-agreed`                         |
| `availableFrom`                                | number?  | When the property becomes available                                                 |
| `landlord`                                     | object?  | `{ name, phone, email? }` — the owner behind the listing                            |
| `amenities`                                    | string[] | From the fixed amenity vocabulary                                                   |
| `imageUrls`                                    | string[] | Up to 20 images, kept in step with `propertyMedia`                                  |
| `videoUrls`                                    | string[] | Up to 5 video tours                                                                 |
| `viewCount` / `inquiryCount` / `favoriteCount` | number   | Denormalised counters                                                               |
| `isFeatured`                                   | boolean  | Promoted placement                                                                  |
| `isVerified`                                   | boolean  | Agency or listing verified by the platform                                          |
| `verificationStatus`                           | enum     | `unverified`, `pending`, `verified`, `rejected`                                     |
| `isArchived`                                   | boolean  | Withdrawn by the agency; leaves the public search but stays in the portfolio        |
| `archivedAt`                                   | number?  | When the listing was archived                                                       |
| `publishedAt`                                  | number?  | Set when the listing first goes live                                                |
| `expiresAt`                                    | number?  | When the listing lapses                                                             |
| `createdAt` / `updatedAt`                      | number   |                                                                                     |

**Indexes**

| Index                     | Fields                         | Used by                     |
| ------------------------- | ------------------------------ | --------------------------- |
| `by_agency`               | `agencyId`                     | An agency's whole portfolio |
| `by_agency_status`        | `agencyId`, `status`           | Agency dashboard            |
| `by_agency_archived`      | `agencyId`, `isArchived`       | The agency's portfolio      |
| `by_agency_reference`     | `agencyId`, `reference`        | Looking up a reference      |
| `by_status`               | `status`                       | Public search               |
| `by_district_status`      | `district`, `status`           | District-filtered search    |
| `by_district_city_status` | `district`, `city`, `status`   | City-filtered search        |
| `by_type_status`          | `propertyType`, `status`       | Type-filtered search        |
| `by_transaction_status`   | `transactionType`, `status`    | Rent/sale tabs              |
| `by_agent`                | `agentId`                      | An agent's own listings     |
| `by_featured`             | `isFeatured`                   | Promoted placements         |
| `by_created_at`           | `createdAt`                    | Newest-first sorting        |
| `by_price`                | `price`                        | Price-range search          |
| `by_rent`                 | `rentAmount`                   | Rent-range search           |
| `by_slug`                 | `slug`                         | The public listing page     |
| `by_furnishing_status`    | `furnishing`, `status`         | Furnishing filter           |
| `by_availability_status`  | `availabilityStatus`, `status` | Availability filter         |
| `by_verification_status`  | `verificationStatus`, `status` | Verified-only filter        |
| `by_location`             | `latitude`, `longitude`        | Map search                  |

Indexes are defined for the filters that actually run. A filter without an
index is a full scan, so adding a filter means adding an index too.

---

### `propertyMedia`

The photographs and video tours attached to a listing.

Media lives in its own table so the ordering, the captions and the derived
thumbnail are kept alongside it. The `properties` table still carries a
denormalised `imageUrls` array so a card renders without a second round trip.

| Field              | Type    | Notes                                            |
| ------------------ | ------- | ------------------------------------------------ |
| `agencyId`         | string  | Owning agency; indexed                           |
| `propertyId`       | string  | The listing; indexed                             |
| `kind`             | enum    | `image`, `video`                                 |
| `storageId`        | string? | The file in Convex storage; indexed              |
| `url`              | string  | Where the file is served from                    |
| `thumbnailUrl`     | string? | A low-resolution copy shown while the full loads |
| `width` / `height` | number? | The dimensions of the original                   |
| `sizeBytes`        | number? | The size of the original file                    |
| `mimeType`         | string? |                                                  |
| `caption`          | string? |                                                  |
| `position`         | number  | Position in the gallery; lower comes first       |
| `isCover`          | boolean | The photograph shown on cards                    |
| `createdAt`        | number  |                                                  |

**Indexes:** `by_property`, `by_property_position`, `by_agency`, `by_storage`

---

### `propertyComparisons`

The listings a visitor is comparing side by side. The comparison is stored so
it survives a page reload and follows the visitor between devices.

| Field                     | Type     | Notes                                        |
| ------------------------- | -------- | -------------------------------------------- |
| `userId`                  | string   | The owner; indexed                           |
| `propertyIds`             | string[] | The listings, in the order they were added   |
| `name`                    | string?  | A short name the visitor gave the comparison |
| `createdAt` / `updatedAt` | number   |                                              |

**Indexes:** `by_user`, `by_user_updated`

---

### `propertyViews`

The listings a visitor opened. One row per visitor and listing — the row is
updated rather than duplicated, so the table stays small however much a visitor
browses.

| Field        | Type   | Notes                   |
| ------------ | ------ | ----------------------- |
| `userId`     | string | The owner; indexed      |
| `propertyId` | string | The listing; indexed    |
| `viewedAt`   | number | When it was last opened |

**Indexes:** `by_user`, `by_user_viewed`, `by_property`

---

### `savedSearches`

A search the visitor asked the platform to remember.

| Field                     | Type    | Notes                          |
| ------------------------- | ------- | ------------------------------ |
| `userId`                  | string  | The owner; indexed             |
| `name`                    | string  | The name the visitor gave it   |
| `filters`                 | any     | The filters that were in force |
| `resultCount`             | number? | How many listings matched      |
| `createdAt` / `updatedAt` | number  |                                |

**Indexes:** `by_user`, `by_user_updated`

---

### `inquiries`

Customer conversations about a listing.

| Field                     | Type    | Notes                        |
| ------------------------- | ------- | ---------------------------- |
| `propertyId`              | string  | The listing; indexed         |
| `agencyId`                | string  | Owning agency; indexed       |
| `agentId`                 | string  | Listing agent; indexed       |
| `userId`                  | string  | The enquirer; indexed        |
| `message`                 | string  | What the customer asked      |
| `contactPreference`       | enum    | `phone`, `email`, `whatsapp` |
| `isRead`                  | boolean | Agent-side unread flag       |
| `isResolved`              | boolean | Closed by the agent          |
| `createdAt` / `updatedAt` | number  |                              |

**Indexes:** `by_property`, `by_agency`, `by_agent`, `by_user`

---

### `favorites`

Saved listings.

| Field        | Type   | Notes                |
| ------------ | ------ | -------------------- |
| `userId`     | string | The owner; indexed   |
| `propertyId` | string | The listing; indexed |
| `createdAt`  | number |                      |

**Indexes:** `by_user`, `by_property`, `by_user_property`

The composite index makes "is this listing already saved?" a single lookup and
guarantees one row per user/listing pair.

---

### `tenants`

People occupying a managed property.

| Field                     | Type    | Notes                                                            |
| ------------------------- | ------- | ---------------------------------------------------------------- |
| `agencyId`                | string  | Managing agency; indexed                                         |
| `propertyId`              | string  | The property; indexed                                            |
| `userId`                  | string? | Platform account, when the tenant has one                        |
| `fullName`                | string  | Legal name                                                       |
| `phone`                   | string  | Contact number                                                   |
| `email`                   | string? | Contact email                                                    |
| `nationalIdNumber`        | string? | Uganda national ID; sensitive — see [SECURITY.md](./SECURITY.md) |
| `createdAt` / `updatedAt` | number  |                                                                  |

**Indexes:** `by_agency`, `by_property`, `by_user`

---

### `leases`

Rental agreements between an agency and a tenant.

| Field                     | Type   | Notes                                           |
| ------------------------- | ------ | ----------------------------------------------- |
| `agencyId`                | string | Managing agency; indexed                        |
| `propertyId`              | string | The property; indexed                           |
| `tenantId`                | string | The tenant; indexed                             |
| `rentAmount`              | number | Rent per payment period, in UGX                 |
| `paymentPeriod`           | enum   | `monthly`, `quarterly`, `semi-annual`, `annual` |
| `securityDeposit`         | number | In UGX                                          |
| `startDate` / `endDate`   | number | Lease term                                      |
| `escalationPercent`       | number | Applied at each renewal                         |
| `status`                  | enum   | `draft`, `active`, `expired`, `terminated`      |
| `createdAt` / `updatedAt` | number |                                                 |

**Indexes:** `by_agency`, `by_property`, `by_tenant`, `by_status`, `by_agency_status`

---

### `payments`

Rent collected against a lease.

| Field                       | Type    | Notes                                             |
| --------------------------- | ------- | ------------------------------------------------- |
| `agencyId`                  | string  | Agency; indexed                                   |
| `leaseId`                   | string  | The lease; indexed                                |
| `tenantId`                  | string  | The tenant; indexed                               |
| `amount`                    | number  | In UGX                                            |
| `periodStart` / `periodEnd` | number  | The period the payment settles                    |
| `method`                    | enum    | `cash`, `bank-transfer`, `mobile-money`, `cheque` |
| `reference`                 | string? | Bank or mobile-money reference                    |
| `status`                    | enum    | `pending`, `completed`, `failed`, `reversed`      |
| `recordedByUserId`          | string  | Who entered it                                    |
| `createdAt`                 | number  |                                                   |

**Index:** `by_lease`, `by_agency`, `by_tenant`, `by_lease_period`

`by_lease_period` supports arrears calculation: load the lease's payments,
keep only `completed` ones, and match them against the billing periods
generated by `generateBillingPeriods`.

---

### `maintenanceRequests`

Issues raised against a managed property.

| Field                     | Type    | Notes                                                                        |
| ------------------------- | ------- | ---------------------------------------------------------------------------- |
| `agencyId`                | string  | Managing agency; indexed                                                     |
| `propertyId`              | string  | The property; indexed                                                        |
| `tenantId`                | string  | The reporter; indexed                                                        |
| `title`                   | string  | Short summary                                                                |
| `description`             | string  | Detail                                                                       |
| `category`                | enum    | `plumbing`, `electrical`, `structural`, `appliance`, `pest-control`, `other` |
| `priority`                | enum    | `low`, `medium`, `high`, `urgent`                                            |
| `status`                  | enum    | `open`, `in-progress`, `resolved`, `cancelled`                               |
| `estimatedCost`           | number? | In UGX                                                                       |
| `resolvedAt`              | number? | Set when resolved                                                            |
| `createdAt` / `updatedAt` | number  |                                                                              |

**Indexes:** `by_agency`, `by_property`, `by_tenant`, `by_status`

---

### `propertyDocuments`

Title deeds, agreements, receipts and valuations.

| Field              | Type   | Notes                                                                                  |
| ------------------ | ------ | -------------------------------------------------------------------------------------- |
| `agencyId`         | string | Owning agency; indexed                                                                 |
| `propertyId`       | string | The property; indexed                                                                  |
| `kind`             | enum   | `title-deed`, `purchase-agreement`, `lease-agreement`, `receipt`, `valuation`, `other` |
| `name`             | string | File name                                                                              |
| `fileUrl`          | string | Storage URL                                                                            |
| `mimeType`         | string | MIME type                                                                              |
| `sizeBytes`        | number | File size                                                                              |
| `uploadedByUserId` | string | Uploader                                                                               |
| `createdAt`        | number |                                                                                        |

**Indexes:** `by_property`, `by_agency`

---

### `notifications`

In-app notifications.

| Field            | Type    | Notes                                                             |
| ---------------- | ------- | ----------------------------------------------------------------- |
| `userId`         | string  | Recipient; indexed                                                |
| `agencyId`       | string? | Agency context                                                    |
| `type`           | enum    | `inquiry`, `listing`, `payment`, `lease`, `maintenance`, `system` |
| `title` / `body` | string  | Rendered copy                                                     |
| `href`           | string? | Deep link, e.g. `/dashboard/inquiries/abc`                        |
| `isRead`         | boolean | Read flag                                                         |
| `createdAt`      | number  |                                                                   |

**Indexes:** `by_user`, `by_user_read`

---

### `auditLogs`

An immutable trail of privileged actions.

| Field                     | Type    | Notes                   |
| ------------------------- | ------- | ----------------------- |
| `agencyId`                | string? | Agency context; indexed |
| `actorUserId`             | string  | Who acted; indexed      |
| `action`                  | string  | e.g. `property.publish` |
| `entityType` / `entityId` | string  | What was acted on       |
| `metadata`                | any?    | Structured detail       |
| `ipAddress`               | string? | Request IP              |
| `createdAt`               | number  |                         |

**Indexes:** `by_agency`, `by_actor`, `by_entity`, `by_created_at`

Audit rows are written, never updated and never deleted.

---

## Data lifecycle

1. **Draft** — the agent creates a listing. Not visible to the public.
2. **Pending review** — submitted for moderation.
3. **Published** — live in search. `publishedAt` is stamped on first publish.
4. **Rented / Sold** — closed by the agency; still visible as "let" or "sold".
5. **Expired / Rejected** — removed from search by the platform.

Rent collection moves a property from `published` to `rented` only once a
lease is active, and `property:publish` permission is required for the change.

---

## Seeding

The public site ships with development fixtures
([`apps/web/src/lib/data/sample-data.ts`](./apps/web/src/lib/data/sample-data.ts))
so it can be built and reviewed before a backend exists. The same fixtures are
written into a real deployment by:

```bash
SEED_TOKEN=<token> pnpm seed:convex           # writes the fixtures
SEED_TOKEN=<token> pnpm seed:convex --replace # rewrites them from scratch
```

The write goes through the `seed:seedDemoData` mutation in
[`convex/seed.ts`](./convex/seed.ts), which creates 6 agencies, 10 agent
accounts with their profiles, 24 published listings and their gallery media.

The mutation is closed to the public. It refuses to run unless the deployment
carries a `SEED_TOKEN` environment variable that matches the one the caller
sends, so a stranger cannot write agency-owner accounts into the database. Set
it with:

```bash
npx convex env set SEED_TOKEN <token>            # dev deployment
npx convex env set SEED_TOKEN <token> --prod     # production deployment
```

Re-running without `--replace` is refused once the database holds agencies,
so an accidental second run cannot duplicate the demo data.

---

## Planned changes

These are not implemented yet — they are listed so the data model can evolve
deliberately:

- **Review and rating table** for agencies and agents.
- **View-tracking table** rather than a counter, when analytics need
  per-day granularity.
- **Saved-search table** for alerts like "email me when a 2-bed in Ntinda
  drops below UGX 900,000".
- **Split `nationalIdNumber` out of `tenants`** into a dedicated
  `tenantVerifications` table so the most sensitive field can be encrypted and
  access-logged independently.
