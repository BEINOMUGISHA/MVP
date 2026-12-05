# Database

The platform uses the **Convex database**. This document describes every
table, its indexes, the relationships between tables and the rules that keep
the data consistent.

Source of truth: [`convex/schema.ts`](./convex/schema.ts).

**51 tables, 224 indexes.**

---

## Conventions

| Convention  | Rule                                                                                                                                            |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Identifiers | Convex document IDs (`Id<'table'>`) are used as foreign keys                                                                                    |
| Timestamps  | Unix milliseconds as numbers (`createdAt`, `updatedAt`)                                                                                         |
| Money       | Whole Ugandan shillings as numbers — UGX has no minor unit                                                                                      |
| Tenancy     | Every table that carries `agencyId` also has a `by_agency` index whose first field is `agencyId`                                                |
| Index order | Where a table is reached through a parent, the parent's index comes first and the tenant is established by the parent's own authorisation check |
| Deletion    | Soft deletes are not used; relationships are removed explicitly                                                                                 |
| Booleans    | Always present, never `undefined` — use `false` for "no"                                                                                        |

### The agency is the tenant boundary

`agencyId` is not decoration. It is the key of every agency-owned index, and
the membership check in [`convex/lib/authorization.ts`](./convex/lib/authorization.ts)
refuses a caller who holds no live membership in the agency that owns the
data — _before_ any permission is evaluated.

The full model is in [`docs/security/architecture.md`](./docs/security/architecture.md).

### Why denormalised counters

`properties` carries `viewCount`, `inquiryCount` and `favoriteCount`. Sorting
a search result by "popular" without reading every inquiry document is the
difference between a fast query and an expensive one. The counters are
maintained inside the same transaction as the event that changes them.

---

## Entity relationships

```
users ──1:1──► profiles
  │
  ├──1:1──► agentProfiles ──► agencies      (public profile, presentation only)
  │
  └──1:N──► agencyMemberships ──► agencies   (the authorisation record)
                │
                └──N:1──► agencies

agencies ──1:N──► properties ──► propertyMedia, propertyDocuments
                    │
                    ├──► inquiries, favorites
                    ├──► maintenanceRequests ──► tenants ──► leases ──► payments
                    ├──► rentInvoices
                    ├──► propertyAssignments ──► users
                    ├──► agreements, offers, commissions, expenses
                    ├──► customers, landlords
                    ├──► viewingPackages ──► passEntitlements ──► viewingCreditLedger
                    ├──► viewingBookings ──► viewingFeedback, viewingFollowUps, viewingReminders
                    ├──► viewingAvailability (an agent's working hours)
                    ├──► viewingMeetingPoints (where an agent meets a customer)
                    └──► subscriptions, auditLogs
```

### The address is not public

The exact address of a listing is released only to the people entitled to it:
the agency's own staff, and a customer who holds a **confirmed** viewing with a
pass that is still valid. Everybody else — another customer, a visitor who is
not signed in, a customer whose pass has expired — is shown an approximate
point, moved a few hundred metres away.

The decision is made on the server, in
[`convex/maps.ts`](./convex/maps.ts), before any coordinate is written into a
response and before any request is made to Google Maps. The browser key is
public, so a route to an exact address could not be protected there; the
server key is secret, and it is only used once the gate has passed.

The rules live in
[`packages/business-logic/src/viewings.ts`](./packages/business-logic/src/viewings.ts)
— `resolveLocationPrecision`, `isEligibleForExactDirections` and
`approximateCoordinate` — so the gate can be tested without a map.

---

## Tables

### `users`

People with an account on the platform.

| Field                     | Type    | Notes                                             |
| ------------------------- | ------- | ------------------------------------------------- |
| `email`                   | string  | Unique in practice; indexed                       |
| `phone`                   | string  | Normalised to `+256XXXXXXXXX`; indexed            |
| `fullName`                | string  | Display name                                      |
| `passwordHash`            | string? | Only when the account uses password auth          |
| `authSubject`             | string? | Subject claim from the identity provider; indexed |
| `role`                    | enum    | Platform role — see below                         |
| `avatarUrl`               | string? | Profile photo                                     |
| `isVerified`              | boolean | Identity confirmed                                |
| `isSuspended`             | boolean | Suspended accounts cannot sign in                 |
| `kycStatus`               | enum    | `unverified`, `pending`, `verified`, `rejected`   |
| `emailVerifiedAt`         | number? | When the email address was confirmed              |
| `phoneVerifiedAt`         | number? | When the phone number was confirmed               |
| `lastLoginAt`             | number? | Last successful sign-in                           |
| `failedLoginCount`        | number? | Consecutive failed sign-in attempts               |
| `lockedUntil`             | number? | Refuses sign-in until this moment                 |
| `passwordChangedAt`       | number? | For "password changed" notices                    |
| `defaultAgencyId`         | string? | The agency the account works in by default        |
| `createdAt` / `updatedAt` | number  | Milliseconds                                      |

**Indexes:** `by_email`, `by_phone`, `by_role`, `by_auth_subject`, `by_default_agency`

`authSubject` is the bridge to the identity provider. A signed-in caller is
resolved to a user document through it, which is why every protected Convex
function starts with `requireUser(ctx)`.

**The platform role is not the authority inside an agency.** It records the
person's standing across the platform. What they may do inside a particular
agency comes from `agencyMemberships`.

| Role                        | Meaning                                                     |
| --------------------------- | ----------------------------------------------------------- |
| `platform-super-admin`      | Runs the platform                                           |
| `platform-support-admin`    | Helps agencies; may not restructure or delete one           |
| `agency-owner`              | Owns an agency                                              |
| `agency-admin`              | Administers an agency                                       |
| `agency-manager`            | Runs an agency's portfolio                                  |
| `property-manager`          | Manages assigned properties                                 |
| `agent`                     | Works for an agency                                         |
| `landlord`                  | Owns a managed property                                     |
| `tenant`                    | Rents a managed property                                    |
| `buyer` / `property-seeker` | Uses the marketplace                                        |
| `customer`                  | The original general role, kept for existing accounts       |
| `platform-admin`            | The original platform role, kept as an alias of super admin |

A person may only **choose** a role that carries no authority inside an
agency when they register themselves. See `SELF_SERVICE_ROLES` in
[`packages/validation/src/user.ts`](./packages/validation/src/user.ts).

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

### `profiles`

The public-facing profile of an account, held apart from the account itself:
the account holds the credentials and the authorisation state, the profile
holds what is safe to show to another person. A profile edit therefore can
never touch a credential.

| Field                        | Type      | Notes                |
| ---------------------------- | --------- | -------------------- |
| `userId`                     | string    | The account; indexed |
| `fullName`                   | string    |                      |
| `avatarUrl` / `bio`          | string?   |                      |
| `dateOfBirth`                | string?   | `YYYY-MM-DD`         |
| `addressLine` / `city`       | string?   |                      |
| `district`                   | district? |                      |
| `country`                    | string    |                      |
| `emergencyContactName/Phone` | string?   |                      |
| `preferredCurrency`          | currency? |                      |
| `emailNotifications`         | boolean   |                      |
| `smsNotifications`           | boolean   |                      |
| `pushNotifications`          | boolean   |                      |
| `marketingOptIn`             | boolean   |                      |
| `createdAt` / `updatedAt`    | number    |                      |

**Indexes:** `by_user`

---

### `agencyMemberships`

**The authorisation record.** It says which agency a person belongs to, what
they may do inside it, and whether the membership is still live.

It is the _only_ source of truth for tenant-scoped authority. `agentProfiles`
is presentation, and `users.role` describes the person across the platform.

| Field                     | Type     | Notes                                                                         |
| ------------------------- | -------- | ----------------------------------------------------------------------------- |
| `userId`                  | string   | The member; indexed                                                           |
| `agencyId`                | string   | The agency; indexed — **the tenant key**                                      |
| `agencyRole`              | enum     | `agent`, `property-manager`, `agency-manager`, `agency-admin`, `agency-owner` |
| `scope`                   | enum     | `agency` (the whole portfolio) or `assigned` (named properties only)          |
| `canManageListings`       | boolean  | May publish and feature listings                                              |
| `canManageTeam`           | boolean  | May manage members and agency settings                                        |
| `extraPermissions`        | string[] | Permissions granted on top of the role                                        |
| `deniedPermissions`       | string[] | Permissions withheld — a denial beats every other grant                       |
| `isActive`                | boolean  | A deactivated member loses all agency access                                  |
| `invitedByUserId`         | string?  | Who issued the invitation                                                     |
| `invitedAt` / `joinedAt`  | number?  |                                                                               |
| `createdAt` / `updatedAt` | number   |                                                                               |

**Indexes:** `by_user`, `by_agency`, `by_agency_user`, `by_user_agency`, `by_agency_role`, `by_agency_active`

A user may belong to more than one agency, so `by_user` returns a list. The
composite `by_user_agency` index resolves "is this user a member of this
agency?" in one lookup — which is exactly the question the authorisation
layer asks on every call.

---

### `agencyInvitations`

An invitation to join an agency, used when the person being invited has no
account yet. The invitation carries the role that will be granted, so
accepting it cannot grant anything the agency did not already offer.

| Field               | Type    | Notes                                  |
| ------------------- | ------- | -------------------------------------- |
| `agencyId`          | string  | The agency; indexed                    |
| `email`             | string  | Who it is addressed to; indexed        |
| `phone`             | string? |                                        |
| `fullName`          | string? |                                        |
| `agencyRole`        | enum    | The role that will be granted          |
| `scope`             | enum    | `agency` or `assigned`                 |
| `canManageListings` | boolean |                                        |
| `canManageTeam`     | boolean |                                        |
| `tokenHash`         | string  | The digest — the token is never stored |
| `invitedByUserId`   | string  |                                        |
| `expiresAt`         | number  |                                        |
| `acceptedAt`        | number? |                                        |
| `createdAt`         | number  |                                        |

**Indexes:** `by_agency`, `by_email`, `by_created_at`

---

### `agentProfiles`

The public agent profile — the biography and title shown on the agent's
public page.

| Field                     | Type     | Notes                                       |
| ------------------------- | -------- | ------------------------------------------- |
| `userId`                  | string   | The member; indexed                         |
| `agencyId`                | string   | The agency; indexed                         |
| `slug`                    | string?  | URL identifier; indexed                     |
| `title` / `bio`           | string?  | Shown on the public profile                 |
| `specialisations`         | string[] | Areas of the market                         |
| `roles`                   | string[] | A **mirror** of the membership, for display |
| `canManageListings`       | boolean  | Mirror of the membership                    |
| `canManageTeam`           | boolean  | Mirror of the membership                    |
| `isActive`                | boolean  | A deactivated member is hidden              |
| `createdAt` / `updatedAt` | number   |                                             |

**Indexes:** `by_user`, `by_agency`, `by_agency_user`, `by_slug`

**`roles` here is presentation, not authority.** It mirrors the membership
so the two cannot disagree on screen, but authorisation always reads
`agencyMemberships`.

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

### `landlords`

The owner of a property the agency manages on their behalf.

A landlord is an agency's counterparty, not necessarily a user of the
platform, which is why `userId` is optional.

| Field                     | Type             | Notes                                              |
| ------------------------- | ---------------- | -------------------------------------------------- |
| `agencyId`                | string           | The owning agency; indexed — **the tenant key**    |
| `userId`                  | string?          | The landlord's account, when they have one         |
| `fullName`                | string           |                                                    |
| `companyName`             | string?          |                                                    |
| `email` / `phone`         | string? / string | Contact details                                    |
| `alternativePhone`        | string?          |                                                    |
| `nationalIdNumber`        | string?          | **Sensitive** — redacted outside the owning agency |
| `tinNumber`               | string?          | **Sensitive** — redacted outside the owning agency |
| `bankName`                | string?          | **Sensitive**                                      |
| `bankAccountName`         | string?          | **Sensitive**                                      |
| `bankAccountNumber`       | string?          | **Sensitive** — redacted outside the owning agency |
| `physicalAddress`         | string?          |                                                    |
| `district`                | district?        |                                                    |
| `notes`                   | string?          |                                                    |
| `isVerified`              | boolean          |                                                    |
| `createdAt` / `updatedAt` | number           |                                                    |

**Indexes:** `by_agency`, `by_agency_user`, `by_user`, `by_agency_name`

The sensitive fields are removed — not blanked — for anybody who may not see
them, so a caller cannot tell "no bank details on file" from "you may not
see them".

---

### `customers`

A person the agency is dealing with, kept as a CRM record.

| Field                     | Type             | Notes                                              |
| ------------------------- | ---------------- | -------------------------------------------------- |
| `agencyId`                | string           | The owning agency; indexed — **the tenant key**    |
| `userId`                  | string?          | The customer's account, when they have one         |
| `fullName`                | string           |                                                    |
| `email` / `phone`         | string? / string | Contact details                                    |
| `type`                    | enum             | `buyer`, `tenant`, `investor`, `landlord`          |
| `budgetMin` / `budgetMax` | number?          |                                                    |
| `currency`                | currency?        |                                                    |
| `preferredDistricts`      | district[]?      |                                                    |
| `preferredPropertyTypes`  | propertyType[]?  |                                                    |
| `requirements`            | string?          | Free text                                          |
| `source`                  | string?          | Where the customer came from                       |
| `assignedAgentId`         | string?          | The agent looking after them                       |
| `stage`                   | string?          | Where they sit in the pipeline                     |
| `nationalIdNumber`        | string?          | **Sensitive** — redacted outside the owning agency |
| `kycStatus`               | enum             | `unverified`, `pending`, `verified`, `rejected`    |
| `isArchived`              | boolean          |                                                    |
| `createdAt` / `updatedAt` | number           |                                                    |

**Indexes:** `by_agency`, `by_agency_user`, `by_user`, `by_agency_type`, `by_agency_agent`

---

### `propertyAssignments`

Who is responsible for a property.

This is what makes an `assigned` membership meaningful: a property manager may
only act on the properties named here, whatever their membership otherwise
allows.

| Field                     | Type    | Notes                                                                         |
| ------------------------- | ------- | ----------------------------------------------------------------------------- |
| `agencyId`                | string  | The owning agency; indexed                                                    |
| `propertyId`              | string  | The property; indexed                                                         |
| `assigneeUserId`          | string  | The staff member; indexed                                                     |
| `role`                    | enum    | `listing-agent`, `property-manager`, `account-manager`, `maintenance-contact` |
| `assignedByUserId`        | string  |                                                                               |
| `startsAt`                | number  |                                                                               |
| `endsAt`                  | number? | An assignment that has ended no longer counts                                 |
| `isPrimary`               | boolean | The default assignee for the role                                             |
| `notes`                   | string? |                                                                               |
| `createdAt` / `updatedAt` | number  |                                                                               |

**Indexes:** `by_property`, `by_property_user`, `by_agency`, `by_agency_user`, `by_user`

---

### `rentInvoices`

A bill raised against a lease for one period.

| Field                       | Type     | Notes                                                     |
| --------------------------- | -------- | --------------------------------------------------------- |
| `agencyId`                  | string   | The owning agency; indexed — **the tenant key**           |
| `leaseId`                   | string   | The lease; indexed                                        |
| `tenantId`                  | string   | The tenant; indexed                                       |
| `invoiceNumber`             | string   | The agency's own reference, unique within the agency      |
| `periodStart` / `periodEnd` | number   | The period the invoice settles                            |
| `amount`                    | number   | Whole shillings                                           |
| `amountPaid`                | number   |                                                           |
| `balance`                   | number   | Kept on the invoice so arrears are one index scan         |
| `currency`                  | currency |                                                           |
| `status`                    | enum     | `draft`, `issued`, `part-paid`, `paid`, `overdue`, `void` |
| `dueDate`                   | number   |                                                           |
| `issuedAt` / `paidAt`       | number?  |                                                           |
| `createdAt` / `updatedAt`   | number   |                                                           |

**Indexes:** `by_agency`, `by_lease`, `by_tenant`, `by_agency_status`, `by_agency_number`, `by_lease_period`

---

### `expenses`

Money the agency spent.

| Field                     | Type     | Notes                                                                                                                  |
| ------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------- |
| `agencyId`                | string   | The owning agency; indexed — **the tenant key**                                                                        |
| `propertyId`              | string?  | The property; indexed                                                                                                  |
| `category`                | enum     | `maintenance`, `utilities`, `transport`, `marketing`, `salaries`, `rent`, `tax`, `licence`, `commission-paid`, `other` |
| `description`             | string   |                                                                                                                        |
| `amount`                  | number   | Whole shillings                                                                                                        |
| `currency`                | currency |                                                                                                                        |
| `incurredOn`              | number   |                                                                                                                        |
| `vendor`                  | string?  |                                                                                                                        |
| `receiptUrl`              | string?  |                                                                                                                        |
| `recordedByUserId`        | string   |                                                                                                                        |
| `status`                  | enum     | `pending`, `approved`, `rejected`                                                                                      |
| `approvedByUserId`        | string?  |                                                                                                                        |
| `createdAt` / `updatedAt` | number   |                                                                                                                        |

**Indexes:** `by_agency`, `by_agency_category`, `by_property`, `by_status`, `by_agency_incurred`

---

### `agreements`

A contract the agency is party to.

| Field                     | Type     | Notes                                                                            |
| ------------------------- | -------- | -------------------------------------------------------------------------------- |
| `agencyId`                | string   | The owning agency; indexed — **the tenant key**                                  |
| `propertyId`              | string?  | The property; indexed                                                            |
| `type`                    | enum     | `purchase`, `sale`, `rent`, `lease`, `management`, `mandate`, `viewing`, `other` |
| `title`                   | string   |                                                                                  |
| `status`                  | enum     | `draft`, `sent`, `signed`, `executed`, `void`, `expired`                         |
| `landlordId`              | string?  | The counterparty; indexed                                                        |
| `tenantId`                | string?  | The tenant; indexed                                                              |
| `customerId`              | string?  | The customer; indexed                                                            |
| `propertyAmount`          | number?  |                                                                                  |
| `commissionAmount`        | number?  |                                                                                  |
| `currency`                | currency |                                                                                  |
| `documentUrl`             | string?  | **Sensitive** — the owning agency only                                           |
| `signedAt` / `expiresAt`  | number?  |                                                                                  |
| `createdByUserId`         | string   |                                                                                  |
| `createdAt` / `updatedAt` | number   |                                                                                  |

**Indexes:** `by_agency`, `by_property`, `by_agency_status`, `by_customer`, `by_landlord`, `by_tenant`

---

### `offers`

An offer made on a listing. A counter-offer points at the offer it answers,
which keeps the chain of negotiation intact without nesting documents.

| Field                     | Type     | Notes                                                                             |
| ------------------------- | -------- | --------------------------------------------------------------------------------- |
| `agencyId`                | string   | The owning agency; indexed — **the tenant key**                                   |
| `propertyId`              | string   | The listing; indexed                                                              |
| `customerId`              | string?  | The buyer as a CRM record; indexed                                                |
| `userId`                  | string?  | The account that made the offer; indexed                                          |
| `offeredBy`               | enum     | `buyer`, `agent`, `landlord`                                                      |
| `amount`                  | number   | Whole shillings                                                                   |
| `currency`                | currency |                                                                                   |
| `paymentPeriod`           | period?  |                                                                                   |
| `depositAmount`           | number?  |                                                                                   |
| `conditions`              | string?  |                                                                                   |
| `status`                  | enum     | `draft`, `submitted`, `countered`, `accepted`, `rejected`, `withdrawn`, `expired` |
| `expiresAt`               | number?  |                                                                                   |
| `parentOfferId`           | string?  | The offer this one counters; indexed                                              |
| `respondedByUserId`       | string?  |                                                                                   |
| `respondedAt`             | number?  |                                                                                   |
| `createdAt` / `updatedAt` | number   |                                                                                   |

**Indexes:** `by_agency`, `by_property`, `by_agency_status`, `by_customer`, `by_user`, `by_parent`

---

### `commissions`

A commission earned, owed or paid. The agency's money.

| Field                     | Type     | Notes                                                   |
| ------------------------- | -------- | ------------------------------------------------------- |
| `agencyId`                | string   | The owning agency; indexed — **the tenant key**         |
| `propertyId`              | string?  | The listing; indexed                                    |
| `agreementId`             | string?  | The agreement; indexed                                  |
| `agentId`                 | string?  | Whose commission it is; indexed                         |
| `landlordId`              | string?  | The landlord; indexed                                   |
| `type`                    | enum     | `agency`, `agent`, `referral`, `landlord`, `deduction`  |
| `basis`                   | enum     | `sale`, `rent`, `lease`, `service`                      |
| `amount`                  | number   | Whole shillings                                         |
| `rate`                    | number   | The percentage it was worked out from                   |
| `currency`                | currency |                                                         |
| `status`                  | enum     | `projected`, `pending`, `approved`, `paid`, `cancelled` |
| `dueDate` / `paidAt`      | number?  |                                                         |
| `notes`                   | string?  |                                                         |
| `createdAt` / `updatedAt` | number   |                                                         |

**Indexes:** `by_agency`, `by_property`, `by_agent`, `by_agreement`, `by_agency_status`

---

### `subscriptions`

The agency's subscription to the platform. Only an agency owner may change
it, and every change is audited.

| Field                                     | Type     | Notes                                                    |
| ----------------------------------------- | -------- | -------------------------------------------------------- |
| `agencyId`                                | string   | The agency; indexed — **the tenant key**                 |
| `plan`                                    | enum     | `starter`, `growth`, `enterprise`                        |
| `status`                                  | enum     | `trialing`, `active`, `past-due`, `cancelled`, `expired` |
| `billingCycle`                            | enum     | `monthly`, `annual`                                      |
| `amount`                                  | number   | Whole shillings                                          |
| `currency`                                | currency |                                                          |
| `listingLimit`                            | number?  |                                                          |
| `teamLimit`                               | number?  |                                                          |
| `currentPeriodStart` / `currentPeriodEnd` | number   |                                                          |
| `providerCustomerId`                      | string?  | The gateway's customer                                   |
| `providerSubscriptionId`                  | string?  | The gateway's subscription                               |
| `cancelledAt`                             | number?  |                                                          |
| `createdAt` / `updatedAt`                 | number   |                                                          |

**Indexes:** `by_agency`, `by_agency_status`

---

### `viewingPackages`

A bundle of viewing credits an agency — or the platform — sells: "three
viewings for 50,000 shillings, valid for sixty days".

**Every configurable part of the offer lives on the row.** The price, the number
of credits, the validity period, the agencies and listings the pass reaches,
and the three policies are administrator-configured values, so nothing about a
package is hard-coded in the application. The `packageType` is a _label_ for the
interface: a package whose kind is `five-property` may be sold with any number
of credits at any price.

| Field                     | Type      | Notes                                                                                                 |
| ------------------------- | --------- | ----------------------------------------------------------------------------------------------------- |
| `agencyId`                | string    | The selling agency; indexed — **the tenant key**                                                      |
| `packageType`             | enum      | `three-property`, `five-property`, `ten-property`, `custom`, `promotional`, `agency`, `platform-wide` |
| `scope`                   | enum      | `agency`, `participating`, `platform-wide`; indexed                                                   |
| `name`                    | string    |                                                                                                       |
| `description`             | string?   |                                                                                                       |
| `price`                   | number    | Whole shillings                                                                                       |
| `currency`                | currency  |                                                                                                       |
| `credits`                 | number    | How many credits the package grants                                                                   |
| `validityDays`            | number    | How long they stay valid                                                                              |
| `participatingAgencyIds`  | string[]? | The agencies whose listings the pass may reach                                                        |
| `eligiblePropertyIds`     | string[]? | The listings the pass may reach; empty means every listing in scope                                   |
| `cancellationPolicy`      | string?   | Shown to the customer, in the operator's own words                                                    |
| `reschedulingPolicy`      | string?   |                                                                                                       |
| `refundPolicy`            | string?   |                                                                                                       |
| `promoLabel`              | string?   | A short badge on the package card                                                                     |
| `isActive`                | boolean   |                                                                                                       |
| `isPublished`             | boolean   | Whether it appears in the public catalogue                                                            |
| `createdAt` / `updatedAt` | number    |                                                                                                       |

**Indexes:** `by_agency`, `by_agency_active`, `by_scope`, `by_type`

---

### `passPayments`

A payment for a viewing pass.

**The gateway's `paymentReference` is the idempotency key.** One reference
issues credits exactly once, however many times the confirmation is delivered.
Only a payment whose status is `verified` has ever issued credits, and a failed
payment is final: the customer buys again with a new reference.

| Field                     | Type     | Notes                                                    |
| ------------------------- | -------- | -------------------------------------------------------- |
| `agencyId`                | string   | The issuing agency; indexed — **tenant key**             |
| `packageId`               | string   | The package bought; indexed                              |
| `userId`                  | string   | Who paid; indexed                                        |
| `paymentReference`        | string   | The gateway's reference; **indexed, unique in practice** |
| `amount`                  | number   | Whole shillings                                          |
| `currency`                | currency |                                                          |
| `method`                  | enum     | `mobile-money`, `card`, `bank-transfer`, `cash`          |
| `status`                  | enum     | `pending`, `verified`, `failed`, `refunded`              |
| `verifiedAt`              | number?  |                                                          |
| `entitlementId`           | string?  | The entitlement it created; indexed                      |
| `failureReason`           | string?  |                                                          |
| `refundedAt`              | number?  |                                                          |
| `createdAt` / `updatedAt` | number   |                                                          |

**Indexes:** `by_reference`, `by_user`, `by_agency`, `by_status`, `by_entitlement`

---

### `paymentProviders`

**This table does not exist.** Which providers are live is read from the
deployment's environment every time it is asked for, so the answer can never
be stale and there is no second source of truth to drift. A payment records
for itself whether it moved real money, in `paymentTransactions.mode`.

---

### `paymentTransactions`

One payment, whatever it was for. Every use of the gateway — a viewing pass,
rent, an agency subscription, a property management fee, an authorised
transaction — is a row in this table.

**The `reference` is the idempotency key.** One reference is one payment, no
matter how many times the request is repeated. A row only reaches `succeeded`
when the _server_ has confirmed it with the provider; nothing a browser says
can move it there.

| Field                     | Type     | Notes                                                                                                              |
| ------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------ |
| `reference`               | string   | The gateway's reference; **indexed, unique in practice**                                                           |
| `idempotencyKey`          | string   | The key the request carried; indexed                                                                               |
| `purpose`                 | enum     | `viewing-pass`, `rent`, `agency-subscription`, `property-management-fee`, `authorized-transaction`; indexed        |
| `provider`                | string   | The provider that took the money; indexed                                                                          |
| `method`                  | enum     | `mobile-money`, `bank-transfer`, `card`                                                                            |
| `mode`                    | enum     | `live` or `sandbox` — whether this payment moved real money                                                        |
| `status`                  | enum     | `pending`, `processing`, `succeeded`, `failed`, `cancelled`, `refunded`, `partially-refunded`, `reversed`; indexed |
| `amount`                  | number   | Whole units of the currency                                                                                        |
| `currency`                | currency |                                                                                                                    |
| `userId`                  | string?  | Who paid; indexed                                                                                                  |
| `agencyId`                | string?  | The agency the money is for; indexed                                                                               |
| `payerName`               | string?  | For the receipt                                                                                                    |
| `payerPhone`              | string?  | For mobile money and the receipt                                                                                   |
| `relatedType`             | string?  | The kind of thing paid for                                                                                         |
| `relatedId`               | string?  | The thing paid for                                                                                                 |
| `providerReference`       | string?  | The provider's own identifier                                                                                      |
| `instruction`             | any?     | What the payer was told to do                                                                                      |
| `failureReason`           | string?  | Why it failed                                                                                                      |
| `entitlementId`           | string?  | The entitlement a settled viewing pass created                                                                     |
| `refundedAmount`          | number   | How much has been returned                                                                                         |
| `reconciled`              | boolean  | Whether an administrator signed it off; indexed                                                                    |
| `reconciledAt`            | number?  |                                                                                                                    |
| `reconciledByUserId`      | string?  |                                                                                                                    |
| `initiatedAt`             | number   |                                                                                                                    |
| `settledAt`               | number?  | When the money arrived                                                                                             |
| `expiresAt`               | number?  | When the payment stops being payable                                                                               |
| `createdAt` / `updatedAt` | number   |                                                                                                                    |

**Indexes:** `by_reference`, `by_idempotency_key`, `by_user`, `by_agency`,
`by_status`, `by_provider`, `by_purpose`, `by_related`, `by_reconciled`,
`by_created`

---

### `paymentEvents`

One thing a provider told us. The log is append-only and never edited: it is
the record of what the provider claimed, what the gateway did about it, and —
crucially — what it refused to do.

**The `eventKey` is the duplicate detector.** It is the digest of the raw
callback body, so a provider that delivers the same notification twice is
recognised as a repeat and the second delivery changes nothing.

| Field             | Type    | Notes                                                                                       |
| ----------------- | ------- | ------------------------------------------------------------------------------------------- |
| `transactionId`   | string? | The payment the event is about; indexed                                                     |
| `reference`       | string  | The payment reference the event carries; indexed                                            |
| `provider`        | string  | The provider that sent it                                                                   |
| `type`            | enum    | `initiation`, `callback`, `status-check`, `refund`, `settlement`, `reconciliation`; indexed |
| `providerEventId` | string? | The provider's own identifier, for the record                                               |
| `eventKey`        | string? | The duplicate detector; indexed                                                             |
| `outcome`         | enum    | `accepted`, `rejected`, `duplicate`, `ignored`                                              |
| `reason`          | string? | Why it was not accepted                                                                     |
| `status`          | string? | The status the event carried                                                                |
| `payload`         | any?    | The event as it arrived                                                                     |
| `receivedAt`      | number  |                                                                                             |

**Indexes:** `by_transaction`, `by_reference`, `by_event_key`, `by_type`,
`by_received_at`

---

### `paymentSettlements`

A line in the provider's books. A settlement says the provider took the money;
reconciliation compares these lines against the payments the platform
recorded, and every difference between the two is a discrepancy somebody has
to look at.

**The `settlementKey` refuses the same line being imported twice.**

| Field               | Type     | Notes                                             |
| ------------------- | -------- | ------------------------------------------------- |
| `transactionId`     | string?  | The payment the line belongs to; indexed          |
| `reference`         | string   | The payment reference the line carries; indexed   |
| `provider`          | string   | The provider that took the money; indexed         |
| `settlementKey`     | string   | The duplicate detector; indexed                   |
| `providerReference` | string?  |                                                   |
| `amount`            | number   | What the provider says it took                    |
| `currency`          | currency |                                                   |
| `settledAt`         | number   | When the provider says the money arrived          |
| `source`            | enum     | `callback`, `status-check`, `statement`, `manual` |
| `recordedByUserId`  | string?  | Who recorded it, when a person did                |
| `createdAt`         | number   |                                                   |

**Indexes:** `by_transaction`, `by_reference`, `by_settlement_key`, `by_provider`

---

### `paymentRefunds`

A refund, or a reversal the provider made on its own. A refund the provider
cannot make itself is recorded as `pending`, because the customer is owed the
money either way and an administrator still has to finish it.

| Field               | Type     | Notes                                |
| ------------------- | -------- | ------------------------------------ |
| `transactionId`     | string   | The payment being refunded; indexed  |
| `reference`         | string   | The payment reference; indexed       |
| `provider`          | string   | The provider that returned the money |
| `refundReference`   | string   | The gateway's reference; indexed     |
| `providerReference` | string?  |                                      |
| `amount`            | number   | The amount returned                  |
| `currency`          | currency |                                      |
| `status`            | enum     | `pending`, `succeeded`, `failed`     |
| `kind`              | enum     | `refund` or `reversal`               |
| `reason`            | string?  |                                      |
| `requestedByUserId` | string?  | Who asked for it                     |
| `initiatedAt`       | number   |                                      |
| `settledAt`         | number?  | When the money got back              |
| `createdAt`         | number   |                                      |

**Indexes:** `by_transaction`, `by_reference`, `by_refund_reference`

---

### `paymentReceipts`

A receipt for a payment that settled. The receipt number is derived from the
payment reference, so the same payment always produces the same receipt
number — downloading it twice cannot create two receipts that disagree.

| Field           | Type     | Notes                             |
| --------------- | -------- | --------------------------------- |
| `transactionId` | string   | The payment; indexed              |
| `receiptNumber` | string   | The receipt's own number; indexed |
| `reference`     | string   | The payment reference; indexed    |
| `purpose`       | string   | What the payment was for          |
| `provider`      | string   | The provider that took the money  |
| `amount`        | number   |                                   |
| `currency`      | currency |                                   |
| `payerName`     | string?  |                                   |
| `payerPhone`    | string?  |                                   |
| `paidAt`        | number   | When the money arrived            |
| `issuedAt`      | number   | When the receipt was produced     |
| `createdAt`     | number   |                                   |

**Indexes:** `by_transaction`, `by_number`, `by_reference`

---

### `passEntitlements`

The right to use a number of viewing credits, granted by a verified payment.
The entitlement is the only thing that authorises a viewing.

The three counters are the authoritative balance, and they always satisfy
`creditsTotal = available + reserved + creditsConsumed`. Every change to them
is accompanied by an immutable ledger entry recording the same movement, so
the balance can always be re-derived from the ledger alone.

| Field                     | Type    | Notes                                        |
| ------------------------- | ------- | -------------------------------------------- |
| `agencyId`                | string  | The issuing agency; indexed — **tenant key** |
| `packageId`               | string? | The package it was bought from; indexed      |
| `userId`                  | string? | The holder; indexed                          |
| `passId`                  | string? | The viewing pass; indexed                    |
| `creditsTotal`            | number  | Every credit bought                          |
| `creditsReserved`         | number  | Held by a booking that has not happened yet  |
| `creditsConsumed`         | number  | Spent on completed viewings                  |
| `status`                  | enum    | `active`, `exhausted`, `expired`, `revoked`  |
| `issuedAt`                | number  |                                              |
| `expiresAt`               | number  |                                              |
| `issuedByUserId`          | string? |                                              |
| `createdAt` / `updatedAt` | number  |                                              |

**Indexes:** `by_agency`, `by_user`, `by_package`, `by_pass`, `by_agency_status`, `by_user_status`, `by_user_expiry`

---

### `viewingCreditLedger`

One movement on the viewing credit ledger.

**The ledger is append-only.** A correction is a new entry that reverses an
old one, never an edit — so the balance of an entitlement can always be
re-derived from its entries, and a disputed charge can be traced to the exact
moment it was made.

Each entry records the movement of all three balances rather than a single net
figure, because a credit moving from "available" to "reserved" is not a spend —
the customer still owns it, it is simply spoken for.

| Field               | Type    | Notes                                                                      |
| ------------------- | ------- | -------------------------------------------------------------------------- |
| `agencyId`          | string  | The issuing agency; indexed — **tenant key**                               |
| `entitlementId`     | string  | The entitlement; indexed                                                   |
| `userId`            | string? | The holder; indexed                                                        |
| `bookingId`         | string? | The booking it was reserved for; indexed                                   |
| `paymentId`         | string? | The payment behind it; indexed                                             |
| `availableDelta`    | number  | Credits added to the available balance                                     |
| `reservedDelta`     | number  | Credits moved into the reserved balance                                    |
| `consumedDelta`     | number  | Credits moved into the consumed balance                                    |
| `availableAfter`    | number  | The available balance after this entry                                     |
| `reservedAfter`     | number  | The reserved balance after this entry                                      |
| `consumedAfter`     | number  | The consumed balance after this entry                                      |
| `reason`            | enum    | `issue`, `reserve`, `release`, `consume`, `refund`, `expire`, `adjustment` |
| `reference`         | string? |                                                                            |
| `performedByUserId` | string  |                                                                            |
| `createdAt`         | number  |                                                                            |

**Indexes:** `by_entitlement`, `by_agency`, `by_user`, `by_booking`, `by_payment`, `by_entitlement_created`

---

### `viewingBookings`

A booked slot for a viewing. A booking and the ledger entry that reserves its
credit are written in the same mutation, so a booking can never exist without
holding a credit.

The credit moves through three states: `reserved` while the viewing is
pending, `consumed` once it has happened, and `released` if the booking was
cancelled and the credit came back.

The status is the lifecycle of the appointment:

```
requested ──► confirmed ──► in-progress ──► completed
    │             │                             │
    │             └──► rescheduled ──► confirmed │
    ▼                     │                       ▼
cancelled ◄───────────────┘                   no-show
```

The rules live in [`packages/business-logic/src/viewings.ts`](./packages/business-logic/src/viewings.ts),
so a query, a mutation and a test all reach the same answer.

| Field                                                | Type    | Notes                                                         |
| ---------------------------------------------------- | ------- | ------------------------------------------------------------- |
| `agencyId`                                           | string  | The hosting agency; indexed — **tenant key**                  |
| `propertyId`                                         | string  | The listing; indexed                                          |
| `passId`                                             | string? |                                                               |
| `entitlementId`                                      | string? | The entitlement that holds the credit; indexed                |
| `creditState`                                        | enum    | `reserved`, `consumed`, `released`, `none`                    |
| `agentId`                                            | string? | Who hosts it; indexed                                         |
| `userId`                                             | string? | The holder; indexed                                           |
| `guestName`                                          | string  |                                                               |
| `guestPhone`                                         | string  |                                                               |
| `guestEmail`                                         | string? |                                                               |
| `scheduledFor`                                       | number  | The start of the slot the booking holds                       |
| `slotStart` / `slotEnd`                              | number? | The exact window; used for the conflict check                |
| `slot`                                               | enum    | `morning`, `afternoon`, `evening`                             |
| `status`                                             | enum    | `requested`, `confirmed`, `in-progress`, `completed`, `cancelled`, `no-show`, `rescheduled` |
| `notes`                                              | string? |                                                               |
| `agentConfirmedAt`                                   | number? | When the agent agreed the slot                                |
| `confirmedAt`                                        | number? | When the customer acknowledged the appointment                |
| `requestId`                                          | string? | A client-supplied idempotency key; indexed                    |
| `reservedAt` / `completedAt` / `startedAt`           | number  |                                                               |
| `rescheduledAt` / `previousScheduledFor`             | number  | Where the slot moved from                                     |
| `attendanceRecordedAt` / `attended`                  | —       | Whether the customer turned up                                |
| `cancelledAt` / `cancellationReason`                 | —       |                                                               |
| `createdAt` / `updatedAt`                            | number  |                                                               |

**Indexes:** `by_agency`, `by_property`, `by_agency_scheduled`, `by_agency_status`, `by_user`, `by_agent`, `by_agent_scheduled`, `by_entitlement`, `by_request`

One appointment may cover several listings: the customer picks a set of
properties and one slot, and a booking is written per property — each holding
its own credit, all sharing the slot and the agent.

---

### `viewingAvailability`

The hours an agent offers viewings, per weekday.

The slots a customer may choose are generated from this template and then have
the taken ones removed, so the template only needs to say *when* an agent
works, not which particular slot is taken.

| Field                       | Type     | Notes                                             |
| --------------------------- | -------- | ------------------------------------------------- |
| `agencyId`                  | string   | The agency; indexed                               |
| `agentId`                   | string   | Whose hours these are; indexed                    |
| `weekday`                   | number   | 0 is Sunday, 6 is Saturday                        |
| `startMinute` / `endMinute` | number   | Minutes after local midnight                      |
| `slotMinutes`               | number   | How long one slot runs                            |
| `propertyIds`               | string[] | The listings this availability covers             |
| `isActive`                  | boolean  |                                                   |
| `createdAt` / `updatedAt`   | number   |                                                   |

**Indexes:** `by_agent`, `by_agency`, `by_agent_weekday`

---

### `viewingMeetingPoints`

Where an agent meets a customer for a viewing.

The meeting point is what a customer is given when they are not cleared for
the exact address of the listing, so it is held to the same gate as the
listing itself.

| Field                   | Type    | Notes                                    |
| ----------------------- | ------- | ---------------------------------------- |
| `agencyId`              | string  | The agency; indexed                      |
| `propertyId`            | string  | The listing; indexed                     |
| `agentId`               | string? | Who owns the meeting point; indexed      |
| `label`                 | string  | e.g. "Kampala Road gate"                 |
| `instructions`          | string? | What to do on arrival                    |
| `latitude`/`longitude`  | number  |                                         |
| `createdAt`/`updatedAt` | number  |                                         |

**Indexes:** `by_property`, `by_agency`, `by_agent`

---

### `viewingFeedback`

What a customer said after a viewing.

The feedback is tied to the booking, so a rating always has a viewing behind
it — and it may only be left by the customer who booked it, once the viewing
has been completed.

| Field                   | Type    | Notes                                          |
| ----------------------- | ------- | ---------------------------------------------- |
| `agencyId`              | string  | The agency; indexed                            |
| `bookingId`             | string  | The viewing; indexed                           |
| `propertyId`            | string  | The listing; indexed                           |
| `agentId`               | string? | Who hosted it                                  |
| `userId`                | string? | Who rated it; indexed                          |
| `rating`                | number  | One to five stars                              |
| `sentiment`             | enum    | `positive`, `neutral`, `negative`              |
| `comment`               | string? |                                                |
| `nextStep`              | enum?   | `interested`, `more-info`, `offer`, `declined` |
| `createdAt`             | number  |                                                |

**Indexes:** `by_booking`, `by_property`, `by_agency`, `by_user`

---

### `viewingFollowUps`

A task an agent owns after a viewing.

A follow-up is what turns a viewing into a decision: call the customer back,
send the pack, price the offer.

| Field                   | Type    | Notes                                |
| ----------------------- | ------- | ------------------------------------ |
| `agencyId`              | string  | The agency; indexed                  |
| `bookingId`             | string  | The viewing; indexed                 |
| `agentId`               | string  | Who owns the task; indexed           |
| `note`                  | string  | What needs doing                     |
| `outcome`               | string? | What came of it                      |
| `status`                | enum    | `pending`, `done`                    |
| `dueAt`                 | number? | When it is due                        |
| `createdAt`/`updatedAt` | number  |                                      |

**Indexes:** `by_booking`, `by_agent`, `by_agency`, `by_agent_status`

---

### `viewingReminders`

A reminder queued for a viewing.

The reminder is written when the booking is confirmed and fired later by the
scheduled job, so a customer is told the evening before and again on the
morning of the viewing.

| Field                    | Type   | Notes                        |
| ------------------------ | ------ | ---------------------------- |
| `agencyId`               | string | The agency                   |
| `bookingId`              | string | The viewing; indexed         |
| `userId`                 | string | Who to remind; indexed       |
| `kind`                   | enum   | `day-before`, `one-hour`     |
| `scheduledFor`           | number | When it is due to fire       |
| `sentAt`                 | number? | When it actually fired      |
| `createdAt`              | number |                              |

**Indexes:** `by_booking`, `by_due`, `by_user`

---

### `sessions`

A signed-in session. The token is opaque; the session id never leaves the
server as a credential.

| Field           | Type     | Notes                                    |
| --------------- | -------- | ---------------------------------------- |
| `token`         | string   | Opaque random value; indexed             |
| `userId`        | string   | The account; indexed                     |
| `createdAt`     | number   |                                          |
| `expiresAt`     | number   | Thirty days                              |
| `lastSeenAt`    | number   | For the "signed in devices" list         |
| `ipAddress`     | string?  | Where it was opened                      |
| `userAgent`     | string?  | The client                               |
| `deviceLabel`   | string?  | A human-readable name for the device     |
| `revokedAt`     | number?  | A revoked session is kept, not deleted   |
| `revokedReason` | string?  | e.g. `password-changed`                  |
| `mfaVerified`   | boolean? | Set once a second factor has been passed |

**Indexes:** `by_token`, `by_user`, `by_user_created`

---

### `authOtpCodes`

A one-time code sent to an email address or a phone number. **Only the digest
of the code is stored**, so a read of the table cannot reveal a code that is
still valid.

| Field         | Type    | Notes                                                                     |
| ------------- | ------- | ------------------------------------------------------------------------- |
| `userId`      | string  | The account; indexed                                                      |
| `purpose`     | enum    | `email-verification`, `phone-verification`, `password-reset`, `login-2fa` |
| `channel`     | enum    | `email` or `sms`                                                          |
| `destination` | string  | Where it was sent; indexed                                                |
| `codeHash`    | string  | The digest — the code itself is never stored                              |
| `attempts`    | number  | Wrong guesses so far; five burns the code                                 |
| `expiresAt`   | number  | Ten minutes                                                               |
| `consumedAt`  | number? | Set the moment it works — a code is single-use                            |
| `createdAt`   | number  |                                                                           |

**Indexes:** `by_user`, `by_user_purpose`, `by_destination`, `by_expires_at`

---

### `passwordResetTokens`

A token that lets its holder set a new password. Only the digest is stored;
the token is single-use and expires.

| Field       | Type    | Notes                                  |
| ----------- | ------- | -------------------------------------- |
| `userId`    | string  | The account; indexed                   |
| `tokenHash` | string  | The digest — the token is never stored |
| `expiresAt` | number  | Thirty minutes                         |
| `usedAt`    | number? |                                        |
| `ipAddress` | string? | Where the request came from            |
| `createdAt` | number  |                                        |

**Indexes:** `by_user`, `by_expires_at`

---

### `authEvents`

A security event on an account — a sign-in, a reset request, a lockout.

Written for every attempt, successful or not, so a pattern of probing shows
up even when nothing was gained.

| Field        | Type    | Notes                                                                                                                                                                                                                                   |
| ------------ | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `userId`     | string? | Absent when the identifier matches no account                                                                                                                                                                                           |
| `event`      | enum    | `sign-up`, `sign-in`, `sign-out`, `sign-in-failed`, `account-locked`, `otp-requested`, `otp-verified`, `otp-failed`, `password-reset-requested`, `password-reset-completed`, `password-changed`, `session-revoked`, `account-suspended` |
| `identifier` | string? | What the attempt was made with; indexed                                                                                                                                                                                                 |
| `channel`    | enum?   | `email`, `sms` or `password`                                                                                                                                                                                                            |
| `success`    | boolean |                                                                                                                                                                                                                                         |
| `ipAddress`  | string? |                                                                                                                                                                                                                                         |
| `userAgent`  | string? |                                                                                                                                                                                                                                         |
| `agencyId`   | string? |                                                                                                                                                                                                                                         |
| `createdAt`  | number  |                                                                                                                                                                                                                                         |

**Indexes:** `by_user`, `by_event`, `by_identifier`, `by_created_at`, `by_ip`

---

### `loginAttempts`

One sign-in attempt, used to throttle brute force. The counter is keyed by
the identifier the caller supplied **and** the address the request came
from, so neither one account nor one host can be hammered without limit.

| Field        | Type    | Notes                                      |
| ------------ | ------- | ------------------------------------------ |
| `identifier` | string  | The email address or number tried; indexed |
| `ipAddress`  | string? | The address; indexed                       |
| `success`    | boolean |                                            |
| `createdAt`  | number  |                                            |

**Indexes:** `by_identifier`, `by_ip`, `by_created_at`

---

### `notifications`

In-app notifications.

| Field            | Type    | Notes                                                             |
| ---------------- | ------- | ----------------------------------------------------------------- |
| `userId`         | string  | Recipient; indexed                                                |
| `agencyId`       | string? | Agency context                                                    |
| `type`           | enum    | `inquiry`, `listing`, `payment`, `lease`, `maintenance`, `viewing`, `system` |
| `title` / `body` | string  | Rendered copy                                                     |
| `href`           | string? | Deep link, e.g. `/dashboard/inquiries/abc`                        |
| `isRead`         | boolean | Read flag                                                         |
| `createdAt`      | number  |                                                                   |

**Indexes:** `by_user`, `by_user_read`

---

### `auditLogs`

An immutable trail of privileged actions.

| Field                     | Type    | Notes                                            |
| ------------------------- | ------- | ------------------------------------------------ |
| `agencyId`                | string? | Whose data it was; indexed                       |
| `actorUserId`             | string  | Who acted; indexed                               |
| `action`                  | string  | e.g. `property.publish`                          |
| `entityType` / `entityId` | string  | What was acted on                                |
| `metadata`                | any?    | Structured detail — credentials are stripped out |
| `ipAddress`               | string? | Request IP                                       |
| `severity`                | enum?   | `info`, `notice`, `warning`, `critical`          |
| `targetUserId`            | string? | Whom it affected; indexed                        |
| `outcome`                 | enum?   | `success`, `failure`, `denied`                   |
| `userAgent`               | string? |                                                  |
| `createdAt`               | number  |                                                  |

**Indexes:** `by_agency`, `by_actor`, `by_entity`, `by_created_at`, `by_agency_created`, `by_actor_created`, `by_outcome`, `by_target_user`

Audit rows are written, never updated and never deleted.

**A refused attempt is recorded too**, with `outcome: 'denied'`. A pattern of
them is exactly what an operator needs to see.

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
- **Split `nationalIdNumber` out** of `tenants`, `landlords` and `customers`
  into a dedicated `tenantVerifications` table so the most sensitive field
  can be encrypted and access-logged independently.
- **A second factor** — a TOTP secret on the account, checked against the
  `login-2fa` purpose that `authOtpCodes` already carries.
- **Scheduled function** that expires entitlements, closes finished viewing
  bookings and flags leases expiring within sixty days.
- **Envelope encryption** for `landlords.bankAccountNumber` at rest, with the
  key held in the deployment environment rather than in the database.
- **Per-day property view records** rather than a counter, when analytics
  need per-day granularity.
