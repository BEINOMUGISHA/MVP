# Security architecture

How WEB INFO-NET keeps one agency's data away from every other agency, and
how it proves that it does.

This document describes the architecture **as implemented**. It is the
reference for anyone adding a backend function, and the specification the
test suite is written against.

---

## 1. The threat model

The platform hosts the commercial data of many independent agencies in one
database. The people who use it fall into two very different groups: the
**agency staff** who run a business through it, and the **public** who browse
listings, make enquiries and arrange viewings.

The threats that shaped the design, in order of seriousness:

| Threat                    | What it would mean                                                  | Control                                                          |
| ------------------------- | ------------------------------------------------------------------- | ---------------------------------------------------------------- |
| **Cross-tenant read**     | Agency A reads agency B's customers, leases or commissions          | Membership check on every agency-scoped read                     |
| **Cross-tenant write**    | Agency A edits or deletes agency B's listings                       | Membership check on every agency-scoped write                    |
| **Privilege escalation**  | A manager promotes somebody to owner, or a user promotes themselves | Roles can only be granted at or below the caller's own role      |
| **Credential theft**      | A password or one-time code is read out of the database             | Salted, peppered PBKDF2 digests; SHA-256 for codes and tokens    |
| **Session hijacking**     | A stolen session token is reused                                    | Opaque tokens, expiry, revocation, visible device list           |
| **Account enumeration**   | A form is used to discover who is registered                        | Identical refusals for unknown accounts and wrong passwords      |
| **Brute force**           | Passwords or codes are guessed at scale                             | Attempt counting, lockout, code attempt limit                    |
| **Mass assignment**       | A client sets its own role, agency or permissions                   | Role and agency are read from the database, never from arguments |
| **Personal data leakage** | Identity numbers or bank details reach the wrong person             | Field-level redaction on every read                              |
| **Insider browsing**      | Platform support staff browse tenant data casually                  | Narrowed platform role, every read audited                       |

---

## 2. Trust boundaries

```
┌─────────────────────────────────────────────────────────────────┐
│  Client (web / mobile)                                          │
│  Untrusted. Its idea of who the caller is is only a request to   │
│  look an account up — never an authority.                       │
└───────────────────────────┬─────────────────────────────────────┘
                            │  session token / Convex identity
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  Convex function  (convex/*.ts)                                 │
│  1. resolve the caller            (lib/session.ts)              │
│  2. resolve the membership        (lib/authorization.ts)        │
│  3. check the tenant boundary     (lib/authorization.ts)        │
│  4. check the permission          (@webinfo-net/business-logic) │
│  5. validate the input            (@webinfo-net/validation)    │
│  6. write, then audit             (lib/audit.ts)                │
└───────────────────────────┬─────────────────────────────────────┘
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  Convex database                                                │
│  42 tables. Every agency-owned table carries `agencyId`.         │
└─────────────────────────────────────────────────────────────────┘
```

**The client is never trusted.** A form can be bypassed, a payload edited, a
request replayed. Everything a function believes about the caller comes from
the database.

---

## 3. Identity and authentication

The platform runs its own session table rather than delegating to an identity
provider. Email and phone numbers are accepted as account identifiers, while
one-time codes and password recovery are delivered by email.

### 3.1 Registration

`auth.signUp` takes an email address, a phone number, a password and a
self-service role.

- Both the email address and the phone number are **required**. Either can
  be used to sign in; one-time codes are delivered to the account email.
- Email codes and password-reset messages are sent server-side through Resend.
  Phone-number requests remain supported as identifiers but do not trigger an
  SMS; the registered email is used instead.
- Code and reset requests are limited to five per identifier per hour. The
  rate-limit table stores a hash of the normalized identifier.
- The address and the number are normalised before they are stored — the
  address is lower-cased, the number becomes `+256XXXXXXXXX` — and both are
  checked for duplicates, so one person cannot hold two accounts.
- A profile document is created alongside the account, so an account and its
  public profile can never drift apart.

**The role a person may choose for themselves is limited to the roles that
carry no authority inside an agency** — `customer`, `buyer`,
`property-seeker`, `tenant`, `landlord`, `agent`. `SELF_SERVICE_ROLES` in
`packages/validation/src/user.ts` is that list, and it is enforced by the
schema. Agency staff roles are only ever granted by somebody who already
holds them, through an agency membership.

### 3.2 Passwords

| Property       | Implementation                                                                 |
| -------------- | ------------------------------------------------------------------------------ |
| Algorithm      | PBKDF2-HMAC-SHA-256, 210 000 rounds, 256-bit output                            |
| Salt           | 16 random bytes per password                                                   |
| Pepper         | `AUTH_PEPPER` from the deployment environment, mixed into the key material     |
| Storage format | `pbkdf2-sha256$<rounds>$<salt>$<digest>` — the settings travel with the digest |
| Comparison     | Constant-time (`safeEqual`)                                                    |

Two consequences follow from the storage format:

1. **The round count can be raised later** without invalidating the passwords
   already on file — the next successful sign-in re-hashes with the stronger
   setting.
2. **The pepper means a stolen database is not enough to attack offline.**
   The attacker also needs the value that lives in the deployment's
   environment, not in the database.

The password is never stored, never logged, and never returned. `auth.me` and
`auth.currentUser` strip the hash before the response is built.

**Strength beyond the schema.** The shared schema enforces length and
character classes. On top of that, `passwordWeaknesses` rejects a password
that is in the common-password list or that contains the person's own name,
email address or phone number — compared with punctuation folded away, so
`Rita-Kato-99` is caught for the name `Rita Kato`.

### 3.3 One-time codes

`auth.requestOtp` issues a six-digit code to an email address or a phone
number; `auth.verifyOtp` accepts it.

- Only the **SHA-256 digest** of the code is stored, so a read of the table
  cannot reveal a code that is still valid.
- A code is **single-use**: it is marked consumed the moment it works.
- A code **expires after ten minutes**.
- A code is **burnt after five wrong guesses**.
- The response is the same whether or not the account exists, so the form
  cannot be used to discover who is registered. The address that was used is
  returned masked — `r•••@example.com`, `•••••••56`.

Verification marks the channel confirmed and, with it, the account verified.

### 3.4 Password recovery

Two mechanisms, both of which end every session the account holds:

| Mechanism          | Function                        | Carried by                  |
| ------------------ | ------------------------------- | --------------------------- |
| A six-digit code   | `auth.requestPasswordReset`     | An `authOtpCodes` row       |
| A single-use token | `auth.requestPasswordResetLink` | A `passwordResetTokens` row |

The reset token is stored only as a digest, expires after thirty minutes and
cannot be used twice. A recovery therefore cannot open an account to somebody
who merely knows the email address.

### 3.5 Sessions

| Property    | Implementation                                                                          |
| ----------- | --------------------------------------------------------------------------------------- |
| Token       | 32 random bytes, hex; opaque; the server keeps the only copy                            |
| Lifetime    | 30 days                                                                                 |
| Revocation  | `revokedAt` is set; the row is kept so the history survives                             |
| Device list | `auth.listSessions` returns the id, the times and the device label                      |
| Ending one  | `auth.revokeSession` — by **document id**, never by token                               |
| Ending all  | `auth.revokeAllSessions` — the session in use is ended too, unless `keepCurrent` is set |

The session **token is never returned** by the device list, so the list can
be shown on screen without becoming a way to steal a session. Sessions are
addressed by their document id, which is not a credential.

### 3.6 Throttling and lockout

`convex/lib/rateLimit.ts` counts failures against **the identifier the caller
supplied and the address the request came from**, so neither one account nor
one host can be hammered without limit.

- Five failures inside fifteen minutes locks the account for fifteen minutes.
- A successful sign-in clears the counter.
- The lockout and every attempt are recorded in `authEvents`.

---

## 4. Roles and authorisation

Authority is decided on **three independent axes**.

### 4.1 The three axes

| Axis                  | Where it lives            | What it governs                                         |
| --------------------- | ------------------------- | ------------------------------------------------------- |
| **Platform role**     | `users.role`              | Standing as platform staff, and as a private individual |
| **Agency membership** | `agencyMemberships`       | What the person may do **inside one agency**            |
| **Scope**             | `agencyMemberships.scope` | Which resources inside that agency they reach           |

**The membership is the only source of truth for tenant-scoped authority.**
`users.role` describes the person across the platform; the agent profile
(`agentProfiles`) is presentation for the public directory. Neither is ever
consulted when deciding what somebody may do inside an agency.

A user may hold more than one membership — one per agency — and each carries
its own role. The same person can be an owner in one agency and an ordinary
agent in another.

### 4.2 Platform roles

| Role                     | Holds                                                                                                          |
| ------------------------ | -------------------------------------------------------------------------------------------------------------- |
| `platform-super-admin`   | Platform operations, including configuration and platform decisions                                           |
| `platform-support-admin` | Platform reads and support functions; no platform decisions or configuration                                  |

Platform roles do not grant agency-scoped permissions. A platform staff
member must hold an active membership in an agency to use its agency-scoped
operations. Cross-agency inspection for support is provided only by the
audited, platform-level read functions.

### 4.3 Agency roles

| Role               | Reach               | Summary                                                                     |
| ------------------ | ------------------- | --------------------------------------------------------------------------- |
| `agency-owner`     | whole agency        | Everything, including billing, team and listing deletion                    |
| `agency-admin`     | whole agency        | As the owner, except billing                                                |
| `agency-manager`   | whole agency        | Runs the portfolio: listings, leases, payments, deals, expenses             |
| `property-manager` | assigned properties | Leases, tenants, maintenance, invoices and expenses for assigned properties |
| `agent`            | whole agency        | Creates and edits their own listings; answers enquiries                     |

A membership may additionally grant (`extraPermissions`) or withhold
(`deniedPermissions`) individual permissions. A **withheld** permission wins
over every other grant, so a denial can never be undone by a role or by an
extra permission.

### 4.4 Non-agency roles

`landlord`, `tenant`, `buyer`, `property-seeker` and `customer` hold no
agency permissions at all. They reach their own records only, and the rule
that decides that is _the record belongs to them_, not a permission.

### 4.5 The privilege ceiling

Nobody may grant a role higher than the one they hold.

```ts
// convex/memberships.ts
function grantableRoles(callerRole: AgencyRole): readonly AgencyRole[] {
  switch (callerRole) {
    case 'agency-owner':
      return ASSIGNABLE_AGENCY_ROLES;
    case 'agency-admin':
      return ASSIGNABLE_AGENCY_ROLES.filter((r) => r !== 'agency-owner');
    case 'agency-manager':
      return ['agent', 'property-manager', 'agency-manager'];
    default:
      return ['agent'];
  }
}
```

An owner can create an owner, an admin can create an admin or below, and a
manager can create agents and property managers. A manager therefore cannot
quietly promote somebody to owner and take the agency over.

Two further rules protect the agency:

- **The last owner cannot be demoted or removed.** An agency always has at
  least one owner.
- **You cannot remove yourself** from the agency.

---

## 5. Multi-tenancy

### 5.1 The rule

> **An agency is the boundary.** A caller may only touch an agency's data
> when they hold a live membership in that _same_ agency.

The check happens **before** any permission is evaluated, so no permission
grant can ever widen the boundary by accident.

### 5.2 How it is enforced

`convex/lib/authorization.ts` is the single enforcement layer. Every
agency-scoped function goes through it.

```ts
export async function requireAgencyAccess(
  ctx: Ctx,
  user: UserDoc,
  agencyId: Id<'agencies'>,
  permission: Permission,
): Promise<AccessContext> {
  const membership = await getMembership(ctx, user._id, agencyId);
  const access: AccessContext = { role: user.role, membership };

  if (can(access, permission, agencyId as string)) return access;

  if (isPlatformStaff(user.role)) {
    throw new ConvexError({
      code: 'forbidden',
      message: 'You do not have permission to perform this action.',
    });
  }

  if (!membership) {
    throw new ConvexError({
      code: 'forbidden',
      message: 'You are not authorised to access this agency.',
    });
  }

  throw new ConvexError({
    code: 'forbidden',
    message: 'You do not have permission to perform this action.',
  });
}
```

And the rule itself, in `packages/business-logic/src/permissions.ts`:

```ts
export function can(
  context: AccessContext,
  permission: Permission,
  agencyId?: string,
): boolean {
  if (agencyId === undefined) return roleGrants(context.role, permission);
  const membership = context.membership;
  if (!membership || !membership.isActive || membership.agencyId !== agencyId) return false;

  return effectivePermissions(context).has(permission);
}
```

Two different refusals come back, and they mean different things:

| Refusal                                              | Meaning                                       |
| ---------------------------------------------------- | --------------------------------------------- |
| `You are not authorised to access this agency.`      | Not a member of the agency that owns the data |
| `You do not have permission to perform this action.` | A member, but the role does not cover this    |

### 5.3 The agency id comes from the resource

The tenant of a record is the record's own `agencyId` — never an argument
the client supplied.

```ts
// ✅ Correct — the agency comes from the document
const property = await ctx.db.get(args.propertyId);
await requirePropertyAccess(ctx, user, property, 'property:update');

// ❌ Wrong — trusts a client-supplied agency id
await requireAgencyAccess(ctx, user, args.agencyId, 'property:update');
```

Where a client _must_ supply an agency — creating a listing, for instance —
the supplied id is the tenant of the thing being created, and the membership
check still runs against it.

### 5.4 Queries are scoped by index

Every table that carries `agencyId` also carries a **`by_agency` index whose
first field is `agencyId`**. Most tables lead with it:

`properties`, `tenants`, `leases`, `maintenanceRequests`, `landlords`,
`customers`, `rentInvoices`, `expenses`, `agreements`, `offers`,
`commissions`, `subscriptions`, `viewingPackages`, `passEntitlements`,
`passPayments`, `viewingBookings`, `auditLogs`, `agencyInvitations`.

A handful are reached through a parent document, so their _first_ index is the
parent and their `by_agency` index sits alongside it:

| Table                 | First index     | `by_agency` also present |
| --------------------- | --------------- | ------------------------ |
| `propertyMedia`       | `propertyId`    | yes                      |
| `propertyDocuments`   | `propertyId`    | yes                      |
| `inquiries`           | `propertyId`    | yes                      |
| `payments`            | `leaseId`       | yes                      |
| `propertyAssignments` | `propertyId`    | yes                      |
| `viewingCreditLedger` | `entitlementId` | yes                      |
| `viewingPasses`       | `code`          | yes                      |
| `agencyMemberships`   | `userId`        | yes                      |
| `agentProfiles`       | `userId`        | yes                      |

For those, the tenant is established by the **parent document**: the
parent is fetched first, and its own `agencyId` is what the authorisation
check runs against. A child row is therefore never reachable without first
passing its parent's boundary check.

The tables with no `agencyId` — `users`, `profiles`, `sessions`,
`favorites`, `notifications`, `propertyComparisons`, `propertyViews`,
`savedSearches`, `authOtpCodes`, `passwordResetTokens`, `authEvents`,
`loginAttempts`, `contactMessages` — are either owned by the account itself
or are platform-wide, and are protected by ownership rather than by tenant.

### 5.5 Scope: assigned properties

A membership whose `scope` is `assigned` reaches only the properties named in
`propertyAssignments`. The check happens in `requirePropertyAccess`:

```ts
const assigned = await isAssignedToProperty(ctx, user._id, property._id);

if (
  canManageProperty(access, listing, user._id, permission, {
    isAssigned: assigned,
  })
) {
  return access;
}
```

An assignment that has ended no longer counts, so handing a property back
really does take it away.

### 5.6 Platform staff are the one deliberate crossing

Platform staff may read across the boundary, because that is their job. The
crossing is narrow, deliberate and audited:

- only `platform-super-admin` and `platform-support-admin` cross it;
- the support role cannot restructure an agency, change its billing or
  delete it;
- every cross-tenant read and every use of a platform permission writes an
  audit row.

---

## 6. Data protection

### 6.1 Classification

| Data                           | Where                                     | Who may see it                                 |
| ------------------------------ | ----------------------------------------- | ---------------------------------------------- |
| Landlord bank details          | `landlords.bankAccountNumber`             | The owning agency only                         |
| Landlord tax / identity number | `landlords.tinNumber`, `nationalIdNumber` | The owning agency only                         |
| Customer identity number       | `customers.nationalIdNumber`              | The owning agency, and the customer themselves |
| Tenant identity number         | `tenants.nationalIdNumber`                | The managing agency, and the tenant            |
| Agreement documents            | `agreements.documentUrl`                  | The owning agency only                         |
| Password digests               | `users.passwordHash`                      | Nobody — never returned, never logged          |
| One-time codes and tokens      | `authOtpCodes`, `passwordResetTokens`     | Nobody — only digests are stored               |
| Commission and ledger amounts  | `commissions`, `viewingCreditLedger`      | The owning agency only                         |

### 6.2 Redaction

`redactLandlord`, `redactCustomer` and `redactTenant` **remove** the
sensitive fields rather than blanking them, so a caller cannot tell the
difference between "no bank details on file" and "you may not see them".

```ts
export function redactLandlord<T extends Record<string, unknown>>(
  landlord: T,
  canSeeSensitive: boolean,
): Partial<T> {
  if (canSeeSensitive) return landlord;

  const copy: Record<string, unknown> = { ...landlord };
  for (const field of LANDLORD_SENSITIVE_FIELDS) {
    delete copy[field];
  }

  return copy as Partial<T>;
}
```

### 6.3 The customer always sees their own record

A record that belongs to the caller is the caller's, and the agency's tenant
boundary does not apply to it:

```ts
// The customer's own record comes first: it is theirs, and it is not
// governed by the agency's tenant boundary.
if (customer.userId && customer.userId === user._id) {
  return customer;
}
```

### 6.4 The audit trail never carries a secret

`lib/audit.ts` drops any metadata field whose name looks like a credential —
`password`, `token`, `code`, `otp`, `secret`, `bankAccountNumber`,
`nationalIdNumber` and the rest. A mistake in a log is a permanent leak,
because the rows are append-only.

---

## 7. The audit trail

`auditLogs` is append-only. Nothing in the codebase updates or deletes a row,
and no query exposes a way to do so.

| Column                    | Purpose                                              |
| ------------------------- | ---------------------------------------------------- |
| `actorUserId`             | Who did it                                           |
| `agencyId`                | Whose data it was — absent for platform-level events |
| `action`                  | What was done, e.g. `property.update`                |
| `entityType` / `entityId` | What it was done to                                  |
| `outcome`                 | `success`, `failure` or `denied`                     |
| `severity`                | `info`, `notice`, `warning`, `critical`              |
| `metadata`                | Detail, with credentials removed                     |
| `targetUserId`            | Whom it affected, when it was not the actor          |

A **refused** attempt is recorded too, with `outcome: 'denied'`. A pattern of
them is exactly what an operator needs to see.

Written on: account creation, password change and recovery, session
revocation, every privileged mutation, every membership change, every agency
and customer record, every booking and ledger movement, and every attempt
to reach another agency's data.

---

## 8. Index strategy

173 indexes across 42 tables. The rules:

1. **Every table that carries `agencyId` has a `by_agency` index whose first
   field is `agencyId`.** The tenant is part of the scan.
2. **Most tables lead with it.** Where a table is reached through a parent
   document, the parent's index comes first and the tenant is established by
   the parent's own authorisation check — see §5.4.
3. **Every field a list is filtered or sorted by is indexed**, in the order
   the query uses it: `by_agency_status`, `by_agency_scheduled`,
   `by_agency_created`, `by_entitlement_created` and so on.
4. **Every table that is looked up by a unique business key has a composite
   index that includes the tenant** — `by_agency_reference`,
   `by_agency_number`, `by_agency_user` — because uniqueness is only ever
   guaranteed _within_ an agency.
5. **Optional fields are indexed too.** An index on an optional field simply
   skips the documents where it is absent.

---

## 9. Verification

The rules above are only worth what the tests prove. Two suites cover them.

### 9.1 Tenant isolation — `convex/test/tenantIsolation.test.ts`

54 tests. Every one of them tries to reach data belonging to another agency
and asserts that the attempt is refused.

They cover:

- reading, editing, publishing, archiving and deleting another agency's
  listings, media and enquiries;
- another agency's landlords, customers, invoices, expenses, agreements,
  offers, commissions and subscription;
- another agency's members, invitations and audit trail;
- another agency's viewing entitlements, bookings and credit ledger;
- a caller with **no membership at all** — a buyer — reaching agency data;
- **mass assignment**: claiming a role, an agency or an identity in the
  arguments granting nothing;
- a **membership that has been ended** losing access immediately;
- an **assigned** membership reaching its property and not the next one;
- a colleague's listing inside the _same_ agency being out of reach, while a
  manager's is not;
- the platform roles crossing the boundary deliberately, and the support role
  being refused the permissions it must not hold.

Where a permission is involved, the test uses the **owner** of the first
agency, who holds every permission an agency can hold. If the refusal still
stands, it is the boundary that did it and not a missing permission.

### 9.2 Authentication — `convex/test/auth.test.ts`

43 tests covering registration, password storage, sign-in by email and by
phone, identical refusals for unknown accounts and wrong passwords, lockout,
one-time codes (single-use, expiring, attempt-limited, never stored in the
clear), both password-recovery paths, and session listing, revocation and
password-change invalidation.

### 9.3 The harness is faithful to Convex

`convex/test/harness.ts` is an in-memory Convex runtime that is driven by the
real schema:

- every write is validated against the table's own validator, so a document
  the deployed database would reject is rejected here too;
- every index scan uses the index definitions from the schema, so a query
  that names an index the schema does not declare fails in the test as it
  would in production;
- an un-indexed `db.query()` returns the whole table, exactly as it does
  against a real deployment — a shortcut here would let a function hide a
  leak behind an empty result in the tests while returning real data in
  production.

---

## 10. What a deployment must set

| Variable                | Required | Purpose                                                                                         |
| ----------------------- | -------- | ----------------------------------------------------------------------------------------------- |
| `AUTH_PEPPER`           | **yes**  | The server-side secret mixed into every password digest                                         |
| `AUTH_EXPOSE_OTP`       | no       | Makes one-time codes readable from the response. **Local and test only — never in production.** |
| `EMAIL_API_KEY` / `EMAIL_FROM` | **yes** | Resend server credentials and verified sender for OTP and recovery mail. |
| `NEXT_PUBLIC_APP_URL`   | **yes**  | Trusted base URL used by password-reset links. |
| `CONVEX_DEPLOYMENT_KEY` | yes      | The deployment key, in `convex/.env.local`                                                      |

```bash
npx convex env set AUTH_PEPPER "$(openssl rand -base64 32)"
```

---

## 11. Known limitations

These are honest, tracked items — not oversights.

| Limitation                                 | Impact                                                                | Planned fix                                              |
| ------------------------------------------ | --------------------------------------------------------------------- | -------------------------------------------------------- |
| The pepper is optional                     | A deployment without it is weaker against a stolen database           | Make it mandatory at start-up                            |
| `nationalIdNumber` is stored in plain text | Sensitive data at rest                                                | Move to an encrypted `tenantVerifications` table         |
| No MFA                                     | A stolen password is enough to sign in                                | Add a TOTP second factor against the `login-2fa` purpose |
| Rate limiting is per-application           | A distributed attack is throttled by the application, not at the edge | Convex rate limits on the public queries                 |
| Session tokens travel in the request body  | They must not be logged by a proxy                                    | Move to `Authorization` headers                          |
| No file-upload magic-byte validation       | A mislabelled file could be stored                                    | Validate the bytes at the storage layer                  |
| No dependency scanning in CI               | Vulnerabilities found late                                            | Add `pnpm audit --audit-level high` to CI                |
