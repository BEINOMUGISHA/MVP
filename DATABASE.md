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
                    ├──► rentSchedules ──► leases
                    ├──► leaseRenewals ──► leases
                    ├──► deposits ──► leases
                    ├──► rentReminders ──► leases
                    ├──► propertyOwnerships ──► landlords
                    ├──► landlordStatements ──► landlords
                    ├──► propertyAssignments ──► users
                    ├──► agreements, offers, commissions, expenses
                    ├──► transactions ──► offerThreads ──► offers, offerEvents
                    │              ├──► agreements ──► agreementDocuments, agreementSignatures
                    │              ├──► transactionPayments
                    │              └──► commissions ──► commissionCalculations
                    │                                   └──► commissionApprovals
                    │                                   └──► commissionSettlements ──► commissionPayments
                    ├──► commissionRules, referralPartners
                    ├──► customers, landlords
                    ├──► viewingPackages ──► passEntitlements ──► viewingCreditLedger
                    ├──► viewingBookings ──► viewingFeedback, viewingFollowUps, viewingReminders
                    ├──► viewingAvailability (an agent's working hours)
                    ├──► viewingMeetingPoints (where an agent meets a customer)
                    └──► subscriptions, auditLogs
```

### Invoices are not payments

The rent ledger keeps two records apart, and the distinction runs through
every financial report on the platform.

A **`rentInvoices`** row says what was _owed_ for a period. A **`payments`**
row says what was _received_, and is the record of money that actually changed
hands. They are reconciled, never merged: the balance on an invoice is the
difference between the two, and an income statement reports both side by side
so that money the agency has been billed for is never mistaken for money it
has been paid.

Only a `completed` payment reduces a balance. A `pending` payment is a
promise, a `failed` one never happened, and a `reversed` one has been taken
back. A payment of `kind: 'deposit'` is money held against the lease and does
not reduce the rent owed.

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
| `termsAcceptedAt`         | number? | When terms and privacy were accepted at sign-up   |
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
| `preferredLanguage`          | string?   | Stable locale ID     |
| `emailNotifications`         | boolean   |                      |
| `smsNotifications`           | boolean   |                      |
| `pushNotifications`          | boolean   |                      |
| `marketingOptIn`             | boolean   |                      |
| `createdAt` / `updatedAt`    | number    |                      |

**Indexes:** `by_user`

`preferredLanguage` uses `en`, `sw`, `lg`, `nyn`, `xog`, `ach`, `laj`, `teo`
or `lgg`. It is a display preference, not a translated database value. A
client falls back to English whenever the selected locale has no reviewed
translation catalog.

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
| `imageThumbnailUrls`                           | string[]? | Small real previews aligned with `imageUrls`; absent on legacy records              |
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

Media lives in its own table so ordering, captions and the actual thumbnail
file are kept alongside it. The `properties` table carries denormalised image
and thumbnail URL arrays so a card renders without a second round trip.

| Field              | Type    | Notes                                            |
| ------------------ | ------- | ------------------------------------------------ |
| `agencyId`         | string  | Owning agency; indexed                           |
| `propertyId`       | string  | The listing; indexed                             |
| `kind`             | enum    | `image`, `video`                                 |
| `storageId`        | string? | The file in Convex storage; indexed              |
| `url`              | string  | Where the file is served from                    |
| `thumbnailUrl`     | string? | Actual small preview file; old records may not have one |
| `thumbnailStorageId` | id?   | Convex storage object for the generated preview   |
| `thumbnailSizeBytes` | number? | Stored preview size in bytes                    |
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
| `occupation`              | string? | What they do for a living                                        |
| `emergencyContactName`    | string? | Who to call in an emergency                                      |
| `emergencyContactPhone`   | string? |                                                                  |
| `kycStatus`               | enum    | `unverified`, `pending`, `verified`                              |
| `status`                  | enum    | `onboarding`, `active`, `notice-given`, `moved-out`              |
| `notes`                   | string? |                                                                  |
| `onboardedAt`             | number? | When the agency took them on                                     |
| `createdAt` / `updatedAt` | number  |                                                                  |

**Indexes:** `by_agency`, `by_property`, `by_user`, `by_agency_status`

A tenant record is not the person's account. `userId` is filled in only when
the tenant has signed up, and it is what lets them see their own lease,
invoices and balance — and nobody else's.

---

### `leases`

Rental agreements between an agency and a tenant.

| Field                     | Type    | Notes                                           |
| ------------------------- | ------- | ----------------------------------------------- |
| `agencyId`                | string  | Managing agency; indexed                        |
| `propertyId`              | string  | The property; indexed                           |
| `tenantId`                | string  | The tenant; indexed                             |
| `rentAmount`              | number  | Rent per payment period, in UGX                 |
| `paymentPeriod`           | enum    | `monthly`, `quarterly`, `semi-annual`, `annual` |
| `securityDeposit`         | number  | In UGX                                          |
| `startDate` / `endDate`   | number  | Lease term                                      |
| `escalationPercent`       | number  | Applied at each renewal                         |
| `status`                  | enum    | `draft`, `active`, `expired`, `terminated`      |
| `renewedFromLeaseId`      | string? | The lease this one continues                    |
| `renewedToLeaseId`        | string? | The lease this one became                       |
| `terminatedAt`            | number? | When the lease was ended early                  |
| `terminationReason`       | string? | Why                                             |
| `createdAt` / `updatedAt` | number  |                                                 |

**Indexes:** `by_agency`, `by_property`, `by_tenant`, `by_status`,
`by_agency_status`, `by_end_date`, `by_agency_end_date`

A lease is never deleted. One that has ended is kept, because the record of
who lived in a property and when is part of the property's history. The terms
of _collection_ — the day rent falls due, the grace period, the late fee —
live on the `rentSchedules` row rather than here, so that they can be changed
without rewriting the agreement.

---

### `payments`

Rent collected against a lease. This is the **transaction**: money that
actually changed hands.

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
| `invoiceId`                 | string? | The invoice this settles                          |
| `kind`                      | enum    | `rent`, `deposit`, `late-fee`, `utility`, `other` |
| `lateFee`                   | number? | The late fee the payment carried                  |
| `daysLate`                  | number? | How late it was, in days                          |
| `periodKey`                 | string? | The `YYYY-MM` period the payment settles          |
| `recordedByUserId`          | string  | Who entered it                                    |
| `createdAt`                 | number  |                                                   |

**Indexes:** `by_lease`, `by_agency`, `by_tenant`, `by_lease_period`,
`by_agency_status`, `by_agency_created`

`by_lease_period` supports arrears calculation: load the lease's payments,
keep only `completed` ones, and match them against the billing periods
generated by `generateBillingPeriods`.

A payment is kept apart from the invoice it settles. The invoice says what
was owed; the payment says what was received; the balance is the difference.
A deposit does not reduce rent owed — it is money held against the lease, and
it is not income for the landlord until it is applied.

---

### `rentSchedules`

The terms on which rent is charged on one lease.

| Field                   | Type    | Notes                                                |
| ----------------------- | ------- | ---------------------------------------------------- |
| `agencyId`              | string  | Agency; indexed                                      |
| `leaseId`               | string  | The lease; indexed                                   |
| `amount`                | number  | The amount charged each period                       |
| `currency`              | enum    |                                                      |
| `frequency`             | enum    | `monthly`, `quarterly`, `semi-annual`, `annual`      |
| `dueDayOfMonth`         | number  | The day rent falls due, 1–31                         |
| `gracePeriodDays`       | number  | Days after the due date that rent is still accepted  |
| `lateFeeType`           | enum    | `none`, `percent`, `flat`                            |
| `lateFeeValue`          | number  | The fee, as a percentage of rent or as a flat amount |
| `startsOn`              | number  | When the schedule starts                             |
| `endsOn`                | number? | When it stops, for a superseded schedule             |
| `isActive`              | boolean | Whether this is the schedule in force                |
| `createdAt`/`updatedAt` | number  |                                                      |

**Indexes:** `by_lease`, `by_agency`, `by_agency_active`

Changing the terms of a lease closes the old schedule off and opens a new
one, so the terms that applied to each period are still on record. The most
recently started active schedule is the one in force.

---

### `leaseRenewals`

A proposed renewal of a lease.

| Field                       | Type    | Notes                                                      |
| --------------------------- | ------- | ---------------------------------------------------------- |
| `agencyId`                  | string  | Agency; indexed                                            |
| `leaseId`                   | string  | The lease; indexed                                         |
| `tenantId`                  | string  | The tenant; indexed                                        |
| `proposedEndDate`           | number  | The end date the renewal would run to                      |
| `proposedRent`              | number  | The rent the renewal would charge                          |
| `proposedEscalationPercent` | number  | The escalation it would apply                              |
| `status`                    | enum    | `proposed`, `accepted`, `declined`, `withdrawn`, `expired` |
| `proposedByUserId`          | string  | Who offered it                                             |
| `respondedAt`               | number? | When the tenant answered                                   |
| `newLeaseId`                | string? | The lease the renewal produced                             |
| `notes`                     | string? |                                                            |
| `createdAt` / `updatedAt`   | number  |                                                            |

**Indexes:** `by_agency`, `by_lease`, `by_tenant`, `by_agency_status`

A renewal is agreed before it becomes a lease, so the offer and the lease it
turns into are separate records. Only one renewal may be live on a lease at a
time; a second proposal withdraws the first.

---

### `deposits`

The security deposit held against a lease.

| Field                   | Type    | Notes                                                    |
| ----------------------- | ------- | -------------------------------------------------------- |
| `agencyId`              | string  | Agency; indexed                                          |
| `leaseId`               | string  | The lease; indexed                                       |
| `tenantId`              | string  | The tenant; indexed                                      |
| `amount`                | number  | What the lease says the deposit is                       |
| `amountHeld`            | number  | What is actually being held                              |
| `amountDeducted`        | number  | What has been taken off for damage or unpaid rent        |
| `amountRefunded`        | number  | What has gone back to the tenant                         |
| `currency`              | enum    |                                                          |
| `status`                | enum    | `owed`, `held`, `part-refunded`, `refunded`, `forfeited` |
| `deductions`            | array   | What each deduction was for, and how much                |
| `receivedAt`            | number? | When the money was received                              |
| `refundedAt`            | number? | When it was given back                                   |
| `notes`                 | string? |                                                          |
| `createdAt`/`updatedAt` | number  |                                                          |

**Indexes:** `by_lease`, `by_agency`, `by_tenant`, `by_agency_status`

Held as its own record so that what was taken, what has been deducted and
what has gone back are three separate numbers rather than one figure that has
to be re-derived. A deposit that is not returned in full has to say why: any
deduction puts it in `part-refunded`, whatever else happened.

---

### `rentReminders`

A reminder the platform owes a tenant about rent.

| Field                   | Type    | Notes                                            |
| ----------------------- | ------- | ------------------------------------------------ |
| `agencyId`              | string  | Agency; indexed                                  |
| `leaseId`               | string  | The lease; indexed                               |
| `tenantId`              | string  | The tenant; indexed                              |
| `invoiceId`             | string? | The invoice the reminder is about                |
| `kind`                  | enum    | `due-soon`, `due-today`, `overdue`, `escalation` |
| `channel`               | enum    | `email`, `sms`, `in-app`                         |
| `scheduledFor`          | number  | When the reminder is due to go out               |
| `sentAt`                | number? | When it actually went out                        |
| `status`                | enum    | `scheduled`, `sent`, `cancelled`, `failed`       |
| `message`               | string  | What it says                                     |
| `createdAt`/`updatedAt` | number  |                                                  |

**Indexes:** `by_agency`, `by_lease`, `by_tenant`, `by_agency_status`

The row is written when the reminder is _scheduled_, so the platform always
has a record of what it meant to tell somebody. A reminder that was never
scheduled cannot be sent by accident, and one that was scheduled is never
silently dropped.

---

### `landlordStatements`

A statement of what a landlord earned on their property.

| Field                     | Type    | Notes                                                  |
| ------------------------- | ------- | ------------------------------------------------------ |
| `agencyId`                | string  | Agency; indexed                                        |
| `landlordId`              | string  | The landlord; indexed                                  |
| `propertyId`              | string? | The property it covers, when it covers one             |
| `periodStart`/`periodEnd` | number  | The period it covers                                   |
| `grossIncome`             | number  | The rent collected, less the agency's fee              |
| `totalExpenses`           | number  | The costs charged to the landlord in the period        |
| `managementFee`           | number  | The agency's own fee on the rent                       |
| `netIncome`               | number  | What is left over                                      |
| `currency`                | enum    |                                                        |
| `status`                  | enum    | `draft`, `finalised`                                   |
| `lines`                   | array   | The statement's lines, as they were when it was issued |
| `generatedAt`             | number  |                                                        |
| `generatedByUserId`       | string  | Who generated it                                       |
| `createdAt`/`updatedAt`   | number  |                                                        |

**Indexes:** `by_agency`, `by_landlord`, `by_agency_landlord`,
`by_landlord_period`

The totals are stored rather than recomputed, because a statement is a
document the landlord is given: the figures it carries must stay as they were
when it was issued, even if the underlying records are corrected afterwards.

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
| `actualCost`              | number? | In UGX — what the work actually cost                                         |
| `resolvedAt`              | number? | Set when resolved                                                            |
| `assignedToUserId`        | string? | Who the job was handed to                                                    |
| `assignedAt`              | number? | When it was handed over                                                      |
| `reportedByUserId`        | string? | The account that raised it                                                   |
| `photoUrls`               | array   | Photographs of the fault and of the finished work                            |
| `scheduledFor`            | number? | When the work is planned for                                                 |
| `resolutionNotes`         | string? | What was done                                                                |
| `completedByUserId`       | string? | Who signed the work off                                                      |
| `completedAt`             | number? | When it was signed off                                                       |
| `landlordId`              | string? | The owner to tell about the work                                             |
| `createdAt` / `updatedAt` | number  |                                                                              |

**Indexes:** `by_agency`, `by_property`, `by_tenant`, `by_status`,
`by_agency_status`, `by_assignee`, `by_agency_priority`

The estimate and the actual cost are kept apart deliberately. The difference
between the two is worth reporting: an agency that keeps underestimating
repairs is a signal about how the estimates are being set, and about how much
the landlord should be told to expect.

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

A bill raised against a lease for one period. This is what a tenant **owes** —
not what they have paid, which is a `payments` row.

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
| `periodKey`                 | string?  | The `YYYY-MM` period the invoice bills                    |
| `lateFee`                   | number?  | The late fee added to the invoice                         |
| `daysLate`                  | number?  | How late it is, in days                                   |
| `lineItems`                 | array    | What the invoice bills for, broken down                   |
| `issuedByUserId`            | string?  | Who raised it                                             |
| `createdAt` / `updatedAt`   | number   |                                                           |

**Indexes:** `by_agency`, `by_lease`, `by_tenant`, `by_agency_status`,
`by_agency_number`, `by_lease_period`, `by_agency_due_date`

A late fee is added to the invoice once, and only once: it is part of
`amount`, and `lateFee` says how much of the total it is. The arrears
calculation reads the invoice rather than working the fee out again, so a
period that has been billed is never charged twice for the same lateness.

---

### `propertyOwnerships`

Who owns a property, and on what terms.

| Field                   | Type    | Notes                                              |
| ----------------------- | ------- | -------------------------------------------------- |
| `agencyId`              | string  | Agency; indexed                                    |
| `propertyId`            | string  | The property; indexed                              |
| `landlordId`            | string  | The owner; indexed                                 |
| `ownershipType`         | enum    | `freehold`, `leasehold`, `rental`, `other`         |
| `sharePercent`          | number  | The owner's share of the property, as a percentage |
| `isPrimary`             | boolean | The owner the rent is dealt with through           |
| `acquiredOn`            | number? | When the ownership began                           |
| `endedOn`               | number? | When it ended, for an owner who has since sold     |
| `notes`                 | string? |                                                    |
| `createdAt`/`updatedAt` | number  |                                                    |

**Indexes:** `by_property`, `by_landlord`, `by_agency`,
`by_agency_landlord`, `by_property_landlord`

A landlord may own several properties and a property may be co-owned, so this
is a link rather than a column on either side. The agency's `landlords` record
says who the landlord _is_; this says what they own. Only one owner of a
property is the primary one, so the rent and the statement are dealt with
through a single name.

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
| `threadId`                | string?  | The negotiation it came from; indexed                                            |
| `offerId`                 | string?  | The accepted offer; indexed                                                      |
| `transactionId`           | string?  | The transaction it belongs to; indexed                                           |
| `type`                    | enum     | `purchase`, `sale`, `rent`, `lease`, `management`, `mandate`, `viewing`, `other` |
| `title`                   | string   |                                                                                  |
| `status`                  | enum     | `draft`, `sent`, `signed`, `executed`, `void`, `expired`                         |
| `signatureStatus`         | enum?    | `not-required`, `awaiting-signatures`, `partially-signed`, `signed`, `declined`  |
| `terms`                   | array?   | The terms it was generated from                                                  |
| `version`                 | number?  | Which version of the document                                                    |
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

**Indexes:** `by_agency`, `by_property`, `by_agency_status`, `by_customer`, `by_landlord`, `by_tenant`, `by_thread`, `by_offer`, `by_transaction`

---

### `offerThreads`

A negotiation on one listing. The conversation, rather than any single offer
in it.

| Field                   | Type    | Notes                                                                      |
| ----------------------- | ------- | -------------------------------------------------------------------------- |
| `agencyId`              | string  | The owning agency; indexed — **the tenant key**                            |
| `propertyId`            | string  | The listing; indexed                                                       |
| `customerId`            | string? | The buyer; indexed                                                         |
| `kind`                  | enum    | `rental`, `purchase`                                                       |
| `status`                | enum    | `negotiating`, `accepted`, `rejected`, `withdrawn`, `expired`, `completed` |
| `currentOfferId`        | string? | The most recent offer                                                      |
| `acceptedOfferId`       | string? | The offer that was accepted                                                |
| `leadAgentId`           | string? | The agent running the negotiation                                          |
| `createdByUserId`       | string  |                                                                            |
| `createdAt`/`updatedAt` | number  |                                                                            |

**Indexes:** `by_agency`, `by_property`, `by_agency_status`, `by_customer`

---

### `offerEvents`

One event in the history of a negotiation. The rows are append-only: an event
says what happened and when, and nothing ever rewrites one.

| Field         | Type      | Notes                                                                                                     |
| ------------- | --------- | --------------------------------------------------------------------------------------------------------- |
| `agencyId`    | string    | The owning agency; indexed — **the tenant key**                                                           |
| `threadId`    | string    | The negotiation; indexed                                                                                  |
| `offerId`     | string?   | The offer the event is about; indexed                                                                     |
| `type`        | enum      | `created`, `submitted`, `countered`, `revised`, `accepted`, `rejected`, `withdrawn`, `expired`, `comment` |
| `amount`      | number?   | The amount the event was about                                                                            |
| `currency`    | currency? |                                                                                                           |
| `actorUserId` | string    | Who caused the event                                                                                      |
| `note`        | string?   |                                                                                                           |
| `createdAt`   | number    |                                                                                                           |

**Indexes:** `by_agency`, `by_thread`, `by_offer`, `by_created`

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
| `threadId`                | string?  | The negotiation it belongs to; indexed                                            |
| `kind`                    | enum?    | `rental`, `purchase` — worked out from the listing when it is left out            |
| `offeredBy`               | enum     | `buyer`, `agent`, `landlord`                                                      |
| `amount`                  | number   | Whole shillings                                                                   |
| `currency`                | currency |                                                                                   |
| `paymentPeriod`           | period?  |                                                                                   |
| `termMonths`              | number?  | How many months the tenancy runs for                                              |
| `depositAmount`           | number?  |                                                                                   |
| `conditions`              | string?  |                                                                                   |
| `status`                  | enum     | `draft`, `submitted`, `countered`, `accepted`, `rejected`, `withdrawn`, `expired` |
| `sequence`                | number?  | Where it sits in the negotiation, counting from one                               |
| `rejectionReason`         | string?  |                                                                                   |
| `notes`                   | string?  |                                                                                   |
| `expiresAt`               | number?  |                                                                                   |
| `parentOfferId`           | string?  | The offer this one counters; indexed                                              |
| `respondedByUserId`       | string?  |                                                                                   |
| `respondedAt`             | number?  |                                                                                   |
| `acceptedAt`              | number?  |                                                                                   |
| `createdAt` / `updatedAt` | number   |                                                                                   |

**Indexes:** `by_agency`, `by_property`, `by_agency_status`, `by_customer`, `by_user`, `by_parent`, `by_thread`

---

### `transactions`

A deal, from the first offer to the last payment. The spine of the module:
the negotiation, the agreement, the documents, the signatures, the payments
and the commissions all hang off it.

| Field                        | Type     | Notes                                                                                           |
| ---------------------------- | -------- | ----------------------------------------------------------------------------------------------- |
| `agencyId`                   | string   | The owning agency; indexed — **the tenant key**                                                 |
| `propertyId`                 | string?  | The listing; indexed                                                                            |
| `threadId`                   | string?  | The negotiation; indexed                                                                        |
| `offerId`                    | string?  | The accepted offer                                                                              |
| `agreementId`                | string?  | The agreement                                                                                   |
| `kind`                       | enum     | `rental`, `purchase`                                                                            |
| `title`                      | string   |                                                                                                 |
| `reference`                  | string?  | The agency's own reference                                                                      |
| `stage`                      | enum     | `negotiating`, `agreed`, `documenting`, `signing`, `awaiting-payment`, `completed`, `cancelled` |
| `dealValue`                  | number   | The whole term for a rental, the price for a purchase                                           |
| `currency`                   | currency |                                                                                                 |
| `periodRent`                 | number?  | The rent for one month                                                                          |
| `termMonths` / `periodCount` | number?  | How long the tenancy runs                                                                       |
| `paymentPeriod`              | period?  |                                                                                                 |
| `leadAgentId`                | string?  | The agent running the deal; indexed                                                             |
| `coAgentIds`                 | array?   | The agents sharing the deal                                                                     |
| `customerId`                 | string?  |                                                                                                 |
| `landlordId`                 | string?  |                                                                                                 |
| `completedAt`                | number?  |                                                                                                 |
| `cancelledAt`                | number?  |                                                                                                 |
| `cancellationReason`         | string?  |                                                                                                 |
| `createdByUserId`            | string   |                                                                                                 |
| `createdAt` / `updatedAt`    | number   |                                                                                                 |

**Indexes:** `by_agency`, `by_property`, `by_agency_stage`, `by_thread`, `by_lead_agent`

---

### `agreementDocuments`

A document belonging to an agreement. Every version is kept, so the version
that was signed is still there after a newer draft is generated.

| Field                   | Type    | Notes                                                                                      |
| ----------------------- | ------- | ------------------------------------------------------------------------------------------ |
| `agencyId`              | string  | The owning agency; indexed — **the tenant key**                                            |
| `agreementId`           | string  | The agreement; indexed                                                                     |
| `transactionId`         | string? |                                                                                            |
| `version`               | number  | Counting from one                                                                          |
| `name`                  | string  |                                                                                            |
| `kind`                  | enum    | `agreement`, `addendum`, `receipt`, `identity`, `valuation`, `receipt-of-payment`, `other` |
| `status`                | enum    | `draft`, `awaiting-signature`, `signed`, `superseded`, `void`                              |
| `fileName`              | string? |                                                                                            |
| `mimeType`              | string? |                                                                                            |
| `sizeBytes`             | number? |                                                                                            |
| `documentUrl`           | string? |                                                                                            |
| `storageId`             | string? |                                                                                            |
| `content`               | string? | The document as it was generated                                                           |
| `uploadedByUserId`      | string  |                                                                                            |
| `createdAt`/`updatedAt` | number  |                                                                                            |

**Indexes:** `by_agreement`, `by_agency`, `by_agreement_version`, `by_status`

---

### `agreementSignatures`

One party's signature on an agreement.

| Field                   | Type    | Notes                                                                                      |
| ----------------------- | ------- | ------------------------------------------------------------------------------------------ |
| `agencyId`              | string  | The owning agency; indexed — **the tenant key**                                            |
| `agreementId`           | string  | The agreement; indexed                                                                     |
| `documentId`            | string? |                                                                                            |
| `party`                 | enum    | `buyer`, `seller`, `landlord`, `tenant`, `agent`, `agency`, `referral-partner`, `platform` |
| `order`                 | number  | The order the signatures are collected in                                                  |
| `signerUserId`          | string? |                                                                                            |
| `signerName`            | string  |                                                                                            |
| `signerEmail`           | string? |                                                                                            |
| `signerRole`            | string? |                                                                                            |
| `status`                | enum    | `pending`, `signed`, `declined`, `expired`, `void`                                         |
| `method`                | enum    | `electronic`, `wet-ink`, `one-time-code`                                                   |
| `signedAt`              | number? |                                                                                            |
| `declinedAt`            | number? |                                                                                            |
| `declineReason`         | string? |                                                                                            |
| `ipAddress`/`userAgent` | string? |                                                                                            |
| `requestedByUserId`     | string  |                                                                                            |
| `createdAt`/`updatedAt` | number  |                                                                                            |

**Indexes:** `by_agreement`, `by_agency`, `by_status`, `by_signer`

---

### `transactionPayments`

A payment made on a deal. The deposit, the instalments and the final payment
are all tracked here, so the last one can be waited for rather than assumed.

| Field                   | Type     | Notes                                                                                       |
| ----------------------- | -------- | ------------------------------------------------------------------------------------------- |
| `agencyId`              | string   | The owning agency; indexed — **the tenant key**                                             |
| `transactionId`         | string   | The deal; indexed                                                                           |
| `agreementId`           | string?  | The agreement; indexed                                                                      |
| `kind`                  | enum     | `deposit`, `first-payment`, `instalment`, `final-payment`, `balance`, `commission`, `other` |
| `amount`                | number   | Whole shillings                                                                             |
| `currency`              | currency |                                                                                             |
| `status`                | enum     | `scheduled`, `due`, `partially-paid`, `paid`, `overdue`, `failed`, `refunded`               |
| `dueDate`               | number?  |                                                                                             |
| `amountPaid`            | number   | How much has been received                                                                  |
| `paidAt`                | number?  |                                                                                             |
| `method`                | string?  |                                                                                             |
| `reference`             | string?  |                                                                                             |
| `recordedByUserId`      | string?  |                                                                                             |
| `notes`                 | string?  |                                                                                             |
| `createdAt`/`updatedAt` | number   |                                                                                             |

**Indexes:** `by_transaction`, `by_agency`, `by_agency_status`, `by_agreement`

---

### `commissions`

A commission earned, owed or paid — one row is one beneficiary's share of one
calculation. The agency's money.

| Field                             | Type              | Notes                                                                                                                                      |
| --------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `agencyId`                        | string            | The owning agency; indexed — **the tenant key**                                                                                            |
| `propertyId`                      | string?           | The listing; indexed                                                                                                                       |
| `agreementId`                     | string?           | The agreement; indexed                                                                                                                     |
| `transactionId`                   | string?           | The deal; indexed                                                                                                                          |
| `calculationId`                   | string?           | The calculation that produced this row; indexed                                                                                            |
| `ruleId`                          | string?           | The rule it was worked out from; indexed                                                                                                   |
| `settlementId`                    | string?           | The settlement that paid it; indexed                                                                                                       |
| `agentId`                         | string?           | The agent who receives it; indexed                                                                                                         |
| `partnerId`                       | string?           | The referral partner who receives it; indexed                                                                                              |
| `landlordId`                      | string?           | The landlord; indexed                                                                                                                      |
| `type`                            | enum              | `agency`, `agent`, `referral`, `landlord`, `deduction`, `platform`, `lead-agent`, `co-agent`                                               |
| `beneficiaryType`                 | enum?             | `platform`, `agency`, `lead-agent`, `co-agent`, `referral-partner`                                                                         |
| `beneficiaryLabel`                | string?           | A label to show on a statement                                                                                                             |
| `basis`                           | enum              | `sale`, `rent`, `lease`, `service`, `purchase`, `rental`, `percentage-of-deal`, `percentage-of-rent`, `fixed`                              |
| `amount`                          | number            | Whole shillings                                                                                                                            |
| `rate`                            | number            | The percentage it was worked out from                                                                                                      |
| `share` / `shareType`             | number? / enum?   | The share as it was configured                                                                                                             |
| `currency`                        | currency          |                                                                                                                                            |
| `status`                          | enum              | `calculated`, `pending-approval`, `approved`, `payable`, `settled`, `reversed` (and the older `projected`, `pending`, `paid`, `cancelled`) |
| `submittedAt`                     | number?           |                                                                                                                                            |
| `approvedAt` / `approvedByUserId` | number? / string? |                                                                                                                                            |
| `payableAt`                       | number?           |                                                                                                                                            |
| `settledAt`                       | number?           |                                                                                                                                            |
| `reversedAt` / `reversedByUserId` | number? / string? |                                                                                                                                            |
| `reversalReason`                  | string?           |                                                                                                                                            |
| `dueDate` / `paidAt`              | number?           |                                                                                                                                            |
| `notes`                           | string?           |                                                                                                                                            |
| `createdAt` / `updatedAt`         | number            |                                                                                                                                            |

**Indexes:** `by_agency`, `by_property`, `by_agent`, `by_agreement`, `by_agency_status`, `by_transaction`, `by_calculation`, `by_rule`, `by_settlement`, `by_partner`

---

### `referralPartners`

A partner the agency refers deals to, and who refers deals to it.

| Field                   | Type    | Notes                                           |
| ----------------------- | ------- | ----------------------------------------------- |
| `agencyId`              | string  | The owning agency; indexed — **the tenant key** |
| `name`                  | string  |                                                 |
| `contactName`           | string? |                                                 |
| `email` / `phone`       | string? |                                                 |
| `status`                | enum    | `active`, `paused`, `ended`                     |
| `defaultShare`          | number? | The share they are usually given                |
| `notes`                 | string? |                                                 |
| `createdByUserId`       | string  |                                                 |
| `createdAt`/`updatedAt` | number  |                                                 |

**Indexes:** `by_agency`, `by_agency_status`

---

### `commissionRules`

A rule: how much a kind of deal is worth, and who gets it. A rule with no
agency is a platform rule — the default every agency works to. An agency's
own rule overrides it.

| Field                     | Type    | Notes                                                            |
| ------------------------- | ------- | ---------------------------------------------------------------- |
| `agencyId`                | string? | The agency it belongs to; indexed — **the tenant key**           |
| `scope`                   | enum    | `platform`, `agency`; indexed                                    |
| `name`                    | string  |                                                                  |
| `transactionKind`         | enum    | `rental`, `purchase`; indexed                                    |
| `basis`                   | enum    | `percentage-of-deal`, `percentage-of-rent`, `fixed`              |
| `rate`                    | number  | The rate, as a percentage                                        |
| `fixedAmount`             | number? | The total, for a fixed basis                                     |
| `minAmount` / `maxAmount` | number? | The bounds on the figure                                         |
| `payoutDays`              | number  | How long after approval a commission stays payable               |
| `priority`                | number  | Which rule wins when more than one matches — higher wins         |
| `isActive`                | boolean |                                                                  |
| `effectiveFrom`           | number  |                                                                  |
| `effectiveTo`             | number? |                                                                  |
| `beneficiaries`           | array?  | Who gets what: type, share type, share, and the agent or partner |
| `createdByUserId`         | string  |                                                                  |
| `createdAt`/`updatedAt`   | number  |                                                                  |

**Indexes:** `by_agency`, `by_scope`, `by_kind`

---

### `commissionCalculations`

One calculation of a commission, and the record of how it was reached. The
rule and the inputs are both kept as they were, so the figure can be
reproduced years later even after the rule has been changed.

| Field                | Type     | Notes                                               |
| -------------------- | -------- | --------------------------------------------------- |
| `agencyId`           | string   | The owning agency; indexed — **the tenant key**     |
| `propertyId`         | string?  |                                                     |
| `transactionId`      | string?  | The deal; indexed                                   |
| `agreementId`        | string?  |                                                     |
| `ruleId`             | string?  | The rule; indexed                                   |
| `ruleSnapshot`       | string   | The rule as it stood, as JSON                       |
| `inputSnapshot`      | string   | The inputs as they were, as JSON                    |
| `grossAmount`        | number   | The total before it was split                       |
| `retainedAmount`     | number   | What was left after every beneficiary had been paid |
| `currency`           | currency |                                                     |
| `lines`              | array    | Each beneficiary's share, as it was worked out      |
| `status`             | enum     | `recorded`, `reversed`                              |
| `reversedAt`         | number?  |                                                     |
| `reversalReason`     | string?  |                                                     |
| `calculatedByUserId` | string   |                                                     |
| `createdAt`          | number   |                                                     |

**Indexes:** `by_agency`, `by_transaction`, `by_rule`

---

### `commissionApprovals`

A request for a commission to be approved.

| Field               | Type    | Notes                                           |
| ------------------- | ------- | ----------------------------------------------- |
| `agencyId`          | string  | The owning agency; indexed — **the tenant key** |
| `commissionId`      | string  | The commission; indexed                         |
| `calculationId`     | string? |                                                 |
| `requestedByUserId` | string  |                                                 |
| `requestedAt`       | number  |                                                 |
| `decision`          | enum    | `pending`, `approved`, `rejected`; indexed      |
| `decidedByUserId`   | string? |                                                 |
| `decidedAt`         | number? |                                                 |
| `decisionNotes`     | string? |                                                 |
| `createdAt`         | number  |                                                 |

**Indexes:** `by_commission`, `by_agency`, `by_agency_decision`

---

### `commissionSettlements`

A settlement statement: the money that is about to move. A settlement is the
only thing that can make a commission `settled`.

| Field                       | Type     | Notes                                                                       |
| --------------------------- | -------- | --------------------------------------------------------------------------- |
| `agencyId`                  | string   | The owning agency; indexed — **the tenant key**                             |
| `beneficiaryType`           | enum     | `platform`, `agency`, `lead-agent`, `co-agent`, `referral-partner`; indexed |
| `agentId`                   | string?  | The agent it is for; indexed                                                |
| `partnerId`                 | string?  | The partner it is for; indexed                                              |
| `label`                     | string?  |                                                                             |
| `periodStart` / `periodEnd` | number   | The period the statement covers                                             |
| `status`                    | enum     | `draft`, `authorized`, `paid`, `void`; indexed                              |
| `lineItems`                 | array    | The commissions it covers                                                   |
| `totalAmount`               | number   | Whole shillings                                                             |
| `currency`                  | currency |                                                                             |
| `authorizedByUserId`        | string?  |                                                                             |
| `authorizedAt`              | number?  |                                                                             |
| `paidAt`                    | number?  |                                                                             |
| `paidByUserId`              | string?  |                                                                             |
| `reference`                 | string?  |                                                                             |
| `notes`                     | string?  |                                                                             |
| `createdByUserId`           | string   |                                                                             |
| `createdAt`/`updatedAt`     | number   |                                                                             |

**Indexes:** `by_agency`, `by_agency_status`, `by_beneficiary`, `by_agent`, `by_partner`

---

### `commissionPayments`

A payment made against a settlement.

| Field                   | Type     | Notes                                                              |
| ----------------------- | -------- | ------------------------------------------------------------------ |
| `agencyId`              | string   | The owning agency; indexed — **the tenant key**                    |
| `settlementId`          | string   | The settlement; indexed                                            |
| `commissionId`          | string?  | The commission it settles; indexed                                 |
| `beneficiaryType`       | enum     | `platform`, `agency`, `lead-agent`, `co-agent`, `referral-partner` |
| `agentId` / `partnerId` | string?  | The recipient                                                      |
| `label`                 | string?  |                                                                    |
| `amount`                | number   | Whole shillings                                                    |
| `currency`              | currency |                                                                    |
| `status`                | enum     | `scheduled`, `sent`, `received`, `failed`, `reversed`; indexed     |
| `method`                | string?  |                                                                    |
| `reference`             | string?  |                                                                    |
| `requestedByUserId`     | string?  |                                                                    |
| `paidAt` / `receivedAt` | number?  |                                                                    |
| `failureReason`         | string?  |                                                                    |
| `createdAt`/`updatedAt` | number   |                                                                    |

**Indexes:** `by_settlement`, `by_agency`, `by_agency_status`, `by_commission`

---

### `plans`

A plan the platform sells. Plans are **configuration, not code**: the price,
the allowances and the capabilities are all values here, so a platform
administrator can change what is sold without a deployment — and can add a plan
the platform has never heard of.

The three plans the platform ships with — Starter, Professional and
Enterprise — are rows in this table, installed by `plans.seedDefaultPlans`.

| Field                   | Type     | Notes                                                              |
| ----------------------- | -------- | ------------------------------------------------------------------ |
| `code`                  | string   | The stable identifier, e.g. `professional`; indexed, unique in use |
| `name`                  | string   | The name shown in the interface                                    |
| `description`           | string   | One line describing who the plan is for                            |
| `features`              | string[] | The bullet points shown on the pricing page                        |
| `rank`                  | number   | The plan's place in the ladder; indexed                            |
| `isActive`              | boolean  | Whether the plan may be bought; indexed                            |
| `isPublic`              | boolean  | Whether the plan appears on the public pricing page                |
| `monthlyPrice`          | number   | Whole shillings                                                    |
| `annualPrice`           | number   | Whole shillings                                                    |
| `currency`              | currency |                                                                    |
| `trialDays`             | number   | How long a trial on this plan lasts; `0` means no trial            |
| `gracePeriodDays`       | number   | How long a lapsed subscription stays read-only before it expires   |
| `limits`                | object   | The countable allowances — see below                               |
| `capabilities`          | string[] | The product capabilities this plan unlocks                         |
| `createdAt`/`updatedAt` | number   |                                                                    |

**`limits`** — each is a whole number or `null`. A `null` means _unlimited_,
which is a real setting and not the same as a limit of zero — a limit of zero
means the capability is not bought at all.

| Field                      | Notes                                  |
| -------------------------- | -------------------------------------- |
| `maxProperties`            | Listings the agency may hold in total  |
| `maxActiveListings`        | Listings published at the same time    |
| `maxTeamMembers`           | People employed, counting the owner    |
| `maxBranches`              | Branches the agency may operate        |
| `maxLandlords`             | Landlord records the agency may hold   |
| `maxViewingsPerMonth`      | Viewings booked in a calendar month    |
| `maxReportExportsPerMonth` | Report exports run in a calendar month |

**`capabilities`** — the product features a plan buys. These are separate from
the platform's permissions: a permission says _who_ inside an agency may do
something, and a capability says whether the agency's plan pays for it at all.

`property-management`, `listings` and `reports` are granted by every plan
whatever the row says. The rest are optional: `advanced-reports`,
`viewing-management`, `landlord-management`, `branding`, `multiple-branches`,
`advanced-permissions`, `advanced-analytics`, `priority-support`,
`advanced-integrations`, `custom-limits`.

**Indexes:** `by_code`, `by_rank`, `by_active`

---

### `subscriptions`

The agency's subscription to the platform. Only an agency owner may change it,
and every change is audited and written to `subscriptionEvents`.

The plan's price and allowances are **copied onto the subscription** when it is
taken, so that a later change to the plan's catalogue cannot rewrite what an
agency was sold. The copies are what the subscription is judged against; the
plan is what the catalogue shows.

| Field                                     | Type     | Notes                                                                      |
| ----------------------------------------- | -------- | -------------------------------------------------------------------------- |
| `agencyId`                                | string   | The agency; indexed — **the tenant key**                                   |
| `planId`                                  | string   | The plan; indexed                                                          |
| `planCode` / `planName`                   | string   | Kept for readability and for reporting                                     |
| `status`                                  | enum     | `trialing`, `active`, `past-due`, `grace`, `cancelled`, `expired`; indexed |
| `billingCycle`                            | enum     | `monthly`, `annual`                                                        |
| `amount`                                  | number   | The price paid for the current period                                      |
| `currency`                                | currency |                                                                            |
| `limits`                                  | object   | The allowances in force, copied from the plan                              |
| `capabilities`                            | string[] | The capabilities in force, copied from the plan                            |
| `currentPeriodStart` / `currentPeriodEnd` | number   |                                                                            |
| `trialEndsAt`                             | number?  | Absent when the plan has no trial                                          |
| `gracePeriodEndsAt`                       | number?  | Absent while the subscription is healthy                                   |
| `providerCustomerId`                      | string?  | The gateway's customer                                                     |
| `providerSubscriptionId`                  | string?  | The gateway's subscription                                                 |
| `cancelledAt`                             | number?  |                                                                            |
| `cancelAtPeriodEnd`                       | boolean  | Whether the cancellation waits for the period to end                       |
| `scheduledChange`                         | object?  | A plan change waiting for the end of the period                            |
| `renewalCount`                            | number   | How many times it has been renewed                                         |
| `lastPaymentAt`                           | number?  | When the last confirmed payment landed                                     |
| `createdAt` / `updatedAt`                 | number   |                                                                            |

**`scheduledChange`** — `{ planId, planCode, kind, effectiveAt, amount,
currency, billingCycle }`. A downgrade waits for the end of the period already
paid for, so the agency keeps what it bought.

**The stored status is not the truth.** The stored `status` says what was
_done_; the status in force is _derived_ from the dates on every read, by the
rules in `packages/business-logic/src/subscriptions.ts`. A subscription whose
period has run out is not `active` any more, whatever the row says.

**Indexes:** `by_agency`, `by_agency_status`, `by_plan`, `by_status`,
`by_period_end`

---

### `subscriptionInvoices`

A bill for one period of a subscription. The invoice says what is owed; it is
kept apart from the payment that settles it, for the same reason the rent
invoices are kept apart from the rent payments.

| Field                           | Type     | Notes                                                         |
| ------------------------------- | -------- | ------------------------------------------------------------- |
| `agencyId`                      | string   | The agency; indexed — **the tenant key**                      |
| `subscriptionId`                | string   | The subscription; indexed                                     |
| `invoiceNumber`                 | string   | The platform's own reference, e.g. `SUB-2026-000042`; indexed |
| `planId`                        | string   | The plan billed                                               |
| `planCode`/`planName`           | string   | Kept so a renamed plan does not rewrite history               |
| `billingCycle`                  | enum     | `monthly`, `annual`                                           |
| `periodStart` / `periodEnd`     | number   | The period the invoice covers                                 |
| `amount`                        | number   | Whole shillings                                               |
| `currency`                      | currency |                                                               |
| `status`                        | enum     | `draft`, `issued`, `paid`, `void`, `uncollectible`; indexed   |
| `lineItems`                     | object[] | `{ description, amount, quantity? }`                          |
| `issuedAt` / `dueAt` / `paidAt` | number?  |                                                               |
| `paymentId`                     | string?  | The payment that settled it                                   |
| `createdAt`/`updatedAt`         | number   |                                                               |

**Indexes:** `by_agency`, `by_subscription`, `by_agency_status`, `by_number`,
`by_period_end`

---

### `subscriptionPayments`

A payment made against a subscription invoice. The payment starts life as
`pending`; it settles the invoice only when the provider's own confirmation
arrives.

| Field                   | Type     | Notes                                                   |
| ----------------------- | -------- | ------------------------------------------------------- |
| `agencyId`              | string   | The agency; indexed — **the tenant key**                |
| `subscriptionId`        | string   | The subscription; indexed                               |
| `invoiceId`             | string?  | The invoice it settles; indexed                         |
| `amount`                | number   | Whole shillings                                         |
| `currency`              | currency |                                                         |
| `provider`              | string   | e.g. `mtn-momo`                                         |
| `providerReference`     | string   | The provider's own reference; indexed with the provider |
| `method`                | enum     | `mobile-money`, `bank-transfer`, `card`, `manual`       |
| `status`                | enum     | `pending`, `verified`, `failed`, `refunded`; indexed    |
| `verification`          | object?  | The evidence — see below                                |
| `callbackDigest`        | string?  | The digest of the provider callback; indexed            |
| `paidAt` / `verifiedAt` | number?  |                                                         |
| `failureReason`         | string?  |                                                         |
| `createdAt`/`updatedAt` | number   |                                                         |

**`verification`** — `{ provider, providerReference, digest, signatureValid,
verifiedAt }`. Kept so that an operator can prove a subscription was paid for
without trusting the row that says it was.

**`callbackDigest`** is what makes the provider's callback safe to receive
twice: the same callback arriving again settles nothing new, and a digest
already used against a different payment is refused outright.

**Indexes:** `by_agency`, `by_subscription`, `by_invoice`,
`by_provider_reference`, `by_digest`, `by_status`

---

### `subscriptionEvents`

What happened to a subscription. The subscription's own row says where it is
now; this table says how it got there. It is append-only, and every entry
names the plan and the status on both sides of the change.

| Field                         | Type      | Notes                                                |
| ----------------------------- | --------- | ---------------------------------------------------- |
| `agencyId`                    | string    | The agency; indexed — **the tenant key**             |
| `subscriptionId`              | string    | The subscription; indexed                            |
| `type`                        | enum      | See below; indexed                                   |
| `fromPlanCode` / `toPlanCode` | string?   | The plans on either side of the change               |
| `fromStatus` / `toStatus`     | enum?     | The statuses on either side of the change            |
| `amount`                      | number?   | Whole shillings                                      |
| `currency`                    | currency? |                                                      |
| `actorUserId`                 | string?   | The account that caused the event, when a person did |
| `metadata`                    | object?   | Any detail worth keeping, free of secrets            |
| `createdAt`                   | number    |                                                      |

**`type`** — `registered`, `trial-started`, `trial-ended`, `renewed`,
`upgraded`, `downgraded`, `change-scheduled`, `change-applied`, `cancelled`,
`resumed`, `payment-recorded`, `payment-verified`, `payment-failed`,
`entered-grace`, `expired`, `invoice-issued`.

**Indexes:** `by_agency`, `by_subscription`, `by_agency_created`, `by_type`

---

### `agencyBranches`

A branch of an agency. An agency starts with one branch — its head office —
and an Enterprise agency may run more. The branch is where an agency's people
sit and which listings belong to, so it is a record rather than a setting.

| Field                   | Type    | Notes                                     |
| ----------------------- | ------- | ----------------------------------------- |
| `agencyId`              | string  | The agency; indexed — **the tenant key**  |
| `name`                  | string  |                                           |
| `code`                  | string? | The branch's own reference, e.g. `KLA-01` |
| `address`               | string? |                                           |
| `district`              | enum?   |                                           |
| `phone` / `email`       | string? |                                           |
| `isHeadOffice`          | boolean | Whether this is the agency's head office  |
| `isActive`              | boolean |                                           |
| `createdAt`/`updatedAt` | number  |                                           |

**Indexes:** `by_agency`, `by_agency_active`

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

| Field                                      | Type    | Notes                                                                                       |
| ------------------------------------------ | ------- | ------------------------------------------------------------------------------------------- |
| `agencyId`                                 | string  | The hosting agency; indexed — **tenant key**                                                |
| `propertyId`                               | string  | The listing; indexed                                                                        |
| `passId`                                   | string? |                                                                                             |
| `entitlementId`                            | string? | The entitlement that holds the credit; indexed                                              |
| `creditState`                              | enum    | `reserved`, `consumed`, `released`, `none`                                                  |
| `agentId`                                  | string? | Who hosts it; indexed                                                                       |
| `userId`                                   | string? | The holder; indexed                                                                         |
| `guestName`                                | string  |                                                                                             |
| `guestPhone`                               | string  |                                                                                             |
| `guestEmail`                               | string? |                                                                                             |
| `scheduledFor`                             | number  | The start of the slot the booking holds                                                     |
| `slotStart` / `slotEnd`                    | number? | The exact window; used for the conflict check                                               |
| `slot`                                     | enum    | `morning`, `afternoon`, `evening`                                                           |
| `status`                                   | enum    | `requested`, `confirmed`, `in-progress`, `completed`, `cancelled`, `no-show`, `rescheduled` |
| `notes`                                    | string? |                                                                                             |
| `agentConfirmedAt`                         | number? | When the agent agreed the slot                                                              |
| `confirmedAt`                              | number? | When the customer acknowledged the appointment                                              |
| `requestId`                                | string? | A client-supplied idempotency key; indexed                                                  |
| `reservedAt` / `completedAt` / `startedAt` | number  |                                                                                             |
| `rescheduledAt` / `previousScheduledFor`   | number  | Where the slot moved from                                                                   |
| `attendanceRecordedAt` / `attended`        | —       | Whether the customer turned up                                                              |
| `cancelledAt` / `cancellationReason`       | —       |                                                                                             |
| `createdAt` / `updatedAt`                  | number  |                                                                                             |

**Indexes:** `by_agency`, `by_property`, `by_agency_scheduled`, `by_agency_status`, `by_user`, `by_agent`, `by_agent_scheduled`, `by_entitlement`, `by_request`

One appointment may cover several listings: the customer picks a set of
properties and one slot, and a booking is written per property — each holding
its own credit, all sharing the slot and the agent.

---

### `viewingAvailability`

The hours an agent offers viewings, per weekday.

The slots a customer may choose are generated from this template and then have
the taken ones removed, so the template only needs to say _when_ an agent
works, not which particular slot is taken.

| Field                       | Type     | Notes                                 |
| --------------------------- | -------- | ------------------------------------- |
| `agencyId`                  | string   | The agency; indexed                   |
| `agentId`                   | string   | Whose hours these are; indexed        |
| `weekday`                   | number   | 0 is Sunday, 6 is Saturday            |
| `startMinute` / `endMinute` | number   | Minutes after local midnight          |
| `slotMinutes`               | number   | How long one slot runs                |
| `propertyIds`               | string[] | The listings this availability covers |
| `isActive`                  | boolean  |                                       |
| `createdAt` / `updatedAt`   | number   |                                       |

**Indexes:** `by_agent`, `by_agency`, `by_agent_weekday`

---

### `viewingMeetingPoints`

Where an agent meets a customer for a viewing.

The meeting point is what a customer is given when they are not cleared for
the exact address of the listing, so it is held to the same gate as the
listing itself.

| Field                   | Type    | Notes                               |
| ----------------------- | ------- | ----------------------------------- |
| `agencyId`              | string  | The agency; indexed                 |
| `propertyId`            | string  | The listing; indexed                |
| `agentId`               | string? | Who owns the meeting point; indexed |
| `label`                 | string  | e.g. "Kampala Road gate"            |
| `instructions`          | string? | What to do on arrival               |
| `latitude`/`longitude`  | number  |                                     |
| `createdAt`/`updatedAt` | number  |                                     |

**Indexes:** `by_property`, `by_agency`, `by_agent`

---

### `viewingFeedback`

What a customer said after a viewing.

The feedback is tied to the booking, so a rating always has a viewing behind
it — and it may only be left by the customer who booked it, once the viewing
has been completed.

| Field        | Type    | Notes                                          |
| ------------ | ------- | ---------------------------------------------- |
| `agencyId`   | string  | The agency; indexed                            |
| `bookingId`  | string  | The viewing; indexed                           |
| `propertyId` | string  | The listing; indexed                           |
| `agentId`    | string? | Who hosted it                                  |
| `userId`     | string? | Who rated it; indexed                          |
| `rating`     | number  | One to five stars                              |
| `sentiment`  | enum    | `positive`, `neutral`, `negative`              |
| `comment`    | string? |                                                |
| `nextStep`   | enum?   | `interested`, `more-info`, `offer`, `declined` |
| `createdAt`  | number  |                                                |

**Indexes:** `by_booking`, `by_property`, `by_agency`, `by_user`

---

### `viewingFollowUps`

A task an agent owns after a viewing.

A follow-up is what turns a viewing into a decision: call the customer back,
send the pack, price the offer.

| Field                   | Type    | Notes                      |
| ----------------------- | ------- | -------------------------- |
| `agencyId`              | string  | The agency; indexed        |
| `bookingId`             | string  | The viewing; indexed       |
| `agentId`               | string  | Who owns the task; indexed |
| `note`                  | string  | What needs doing           |
| `outcome`               | string? | What came of it            |
| `status`                | enum    | `pending`, `done`          |
| `dueAt`                 | number? | When it is due             |
| `createdAt`/`updatedAt` | number  |                            |

**Indexes:** `by_booking`, `by_agent`, `by_agency`, `by_agent_status`

---

### `viewingReminders`

A reminder queued for a viewing.

The reminder is written when the booking is confirmed and fired later by the
scheduled job, so a customer is told the evening before and again on the
morning of the viewing.

| Field          | Type    | Notes                    |
| -------------- | ------- | ------------------------ |
| `agencyId`     | string  | The agency               |
| `bookingId`    | string  | The viewing; indexed     |
| `userId`       | string  | Who to remind; indexed   |
| `kind`         | enum    | `day-before`, `one-hour` |
| `scheduledFor` | number  | When it is due to fire   |
| `sentAt`       | number? | When it actually fired   |
| `createdAt`    | number  |                          |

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

| Field            | Type    | Notes                                                                        |
| ---------------- | ------- | ---------------------------------------------------------------------------- |
| `userId`         | string  | Recipient; indexed                                                           |
| `agencyId`       | string? | Agency context                                                               |
| `type`           | enum    | `inquiry`, `listing`, `payment`, `lease`, `maintenance`, `viewing`, `system` |
| `title` / `body` | string  | Rendered copy                                                                |
| `href`           | string? | Deep link, e.g. `/dashboard/inquiries/abc`                                   |
| `isRead`         | boolean | Read flag                                                                    |
| `createdAt`      | number  |                                                                              |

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

## The assistants and the automation

Seven tables hold the threads, the costs, the decisions and the workflows.

### `aiConversations`

A thread with one of the assistants. The customer assistant and the agency
assistant share the table because they share a shape.

| Field       | Type      | Notes                                                                           |
| ----------- | --------- | ------------------------------------------------------------------------------- |
| `surface`   | enum      | `customer` or `agency`                                                          |
| `agencyId`  | string?   | Whose agency it is; for agency conversations                                    |
| `userId`    | string?   | Who started it; indexed                                                         |
| `title`     | string    | Written from the first question                                                 |
| `recordIds` | string[]? | The records the thread was about                                                |
| `task`      | string?   | What the assistant is doing — `customer-search`, `lead-qualification` and so on |
| `createdAt` | number    |                                                                                 |
| `updatedAt` | number    |                                                                                 |

**Indexes:** `by_agency`, `by_user`, `by_surface`

A conversation belongs to the person having it. A caller who supplies
somebody else's conversation id gets a new one rather than theirs.

### `aiMessages`

One turn of a conversation.

| Field             | Type      | Notes                                                  |
| ----------------- | --------- | ------------------------------------------------------ |
| `conversationId`  | string    | Indexed                                                |
| `role`            | enum      | `user` or `assistant`                                  |
| `content`         | string    | What was said                                          |
| `interpretation`  | any?      | How the question was read, for a customer turn         |
| `recordIds`       | string[]? | The records the answer was built from                  |
| `wasGenerated`    | boolean?  | Whether a model wrote this turn                        |
| `wasGrounded`     | boolean?  | Whether it was checked against the records and held up |
| `groundingIssues` | string[]? | What the check found, when it found something          |
| `createdAt`       | number    |                                                        |

**Indexes:** `by_conversation`, `by_created_at`

The answer composed from the records is written **before** any model is
called, so the thread always holds a true answer. A later step may replace it
with a generated one that passed the check.

A generated turn that failed the check is kept, with the failure recorded. A
silent correction hides a problem that somebody needs to see.

### `aiUsage`

What a model call cost. One row per call.

| Field                | Type     | Notes                                      |
| -------------------- | -------- | ------------------------------------------ |
| `agencyId`           | string?  | Who it was billed to                       |
| `userId`             | string?  | Who made the call                          |
| `feature`            | string   | Which job the call did                     |
| `provider` / `model` | string   | Who answered                               |
| `inputTokens`        | number   |                                            |
| `outputTokens`       | number   |                                            |
| `costUsd`            | number   | What it cost                               |
| `wasLive`            | boolean? | Whether a model was called at all          |
| `wasGrounded`        | boolean? | Whether the answer was checked and held up |
| `createdAt`          | number   |                                            |

**Indexes:** `by_agency_created`, `by_feature_created`, `by_created_at`

Append-only. A cost report that can be edited is not a cost report. A failed
call is written too, because a failed call still costs money.

### `aiCostControls`

The limits on what may be spent.

| Field                      | Type     | Notes                                           |
| -------------------------- | -------- | ----------------------------------------------- |
| `agencyId`                 | string?  | Whose budget this is; absent for the deployment |
| `dailyLimitUsd`            | number   |                                                 |
| `monthlyLimitUsd`          | number   |                                                 |
| `perCallLimitUsd`          | number   |                                                 |
| `maxOutputTokens`          | number   |                                                 |
| `isPaused`                 | boolean? |                                                 |
| `providerId` / `model`     | string?  |                                                 |
| `inputPricePerMillionUsd`  | number?  |                                                 |
| `outputPricePerMillionUsd` | number?  |                                                 |
| `updatedAt`                | number   |                                                 |

**Indexes:** `by_agency`

The limits live in the database so they can be changed without a redeployment.
The deployment's budget applies to everyone, and where an agency has set its
own the tighter of the two wins.

**No key is stored here.** The model credential is read from the deployment's
environment inside the action that makes the call, and it is never written
down anywhere.

### `aiApprovals`

A decision a person has to sign off.

| Field               | Type      | Notes                                                      |
| ------------------- | --------- | ---------------------------------------------------------- |
| `agencyId`          | string    | Indexed                                                    |
| `kind`              | enum      | `financial`, `legal`, `customer-message`, `listing-change` |
| `title` / `detail`  | string    | What is being asked for                                    |
| `payload`           | any?      | The machine-readable proposal                              |
| `recordIds`         | string[]? | The records it touches                                     |
| `source`            | enum      | `assistant`, `automation` or `agency`                      |
| `runId`             | string?   | The workflow run that raised it                            |
| `requestedByUserId` | string?   | Who raised it                                              |
| `status`            | enum      | `pending`, `approved`, `rejected`, `expired`               |
| `decidedByUserId`   | string?   | Who decided                                                |
| `decidedAt`         | number?   | When                                                       |
| `decisionNote`      | string?   | Why                                                        |
| `createdAt`         | number    |                                                            |

**Indexes:** `by_agency_status`, `by_agency_created`, `by_status`

A price change is applied to the listing when it is approved, because a price
is a field on a record and it can be changed back. A message is cleared for
the agent to send, because a sent message cannot be unsent. A lease is
recorded and handed over, because words put into a contract bind two parties
and the platform will not do that on the strength of a draft.

### `automationWorkflows`

A configurable workflow.

| Field                     | Type    | Notes                                           |
| ------------------------- | ------- | ----------------------------------------------- |
| `agencyId`                | string  | Indexed                                         |
| `kind`                    | enum    | The trigger — see below                         |
| `isEnabled`               | boolean |                                                 |
| `config`                  | any?    | How far it looks and whether a person signs off |
| `delayMinutes`            | number? |                                                 |
| `lastRunAt`               | number? |                                                 |
| `createdAt` / `updatedAt` | number  |                                                 |

**Indexes:** `by_agency`, `by_agency_kind`

The seven triggers are `new-enquiry`, `viewing-reminder`,
`payment-confirmation`, `rent-reminder`, `lease-expiry`, `follow-up` and
`subscription-renewal`.

### `automationRuns`

One run of a workflow.

| Field                      | Type      | Notes                                       |
| -------------------------- | --------- | ------------------------------------------- |
| `workflowId`               | string    | Indexed                                     |
| `agencyId`                 | string    | Indexed                                     |
| `recordIds`                | string[]? | What it looked at                           |
| `status`                   | enum      | `running`, `completed`, `skipped`, `failed` |
| `actionsTaken`             | string[]? | What it did                                 |
| `approvalIds`              | string[]? | The approvals it raised                     |
| `notificationIds`          | string[]? | The notifications it wrote                  |
| `error`                    | string?   | Why it stopped early                        |
| `startedAt` / `finishedAt` | number    |                                             |

**Indexes:** `by_workflow`, `by_agency_started`, `by_status`

Every run is recorded, including the ones that did nothing. A workflow that
quietly stopped running is the kind of thing nobody notices until a customer
complains.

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
- **Scheduled function** that expires entitlements and closes finished
  viewing bookings. Lease expiry has its own sweep today
  (`leases:expireLeases`); a scheduled function would run it, and flag the
  leases expiring within sixty days, without anybody having to remember to.
- **Envelope encryption** for `landlords.bankAccountNumber` at rest, with the
  key held in the deployment environment rather than in the database.
- **Per-day property view records** rather than a counter, when analytics
  need per-day granularity.
