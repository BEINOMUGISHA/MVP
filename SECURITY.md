# Security

Security posture for the WEB INFO-NET platform: the model as it is
implemented today, the rules every contributor must follow, and the work
still outstanding.

The full architecture — with the reasoning behind each control — is in
[`docs/security/architecture.md`](./docs/security/architecture.md). This
document is the working reference.

The most recent audit — the eleven control areas, what was fixed and what
is still open — is in
[`docs/security/audit-report.md`](./docs/security/audit-report.md). It is
not a document that goes stale: the rules it describes run against the live
data and are shown at `/admin/security`, and the backup and recovery
procedure it relies on is in
[`docs/operations/backup-recovery.md`](./docs/operations/backup-recovery.md).

Nothing in this repository contains credentials, keys or tokens.

---

## 1. Security model

### Trust boundaries

| Boundary                 | Inside                                 | Outside             |
| ------------------------ | -------------------------------------- | ------------------- |
| Client (web / mobile)    | Untrusted input                        | —                   |
| Convex function          | Validated input, authorisation checked | The client          |
| Convex database          | Authorised data                        | The client          |
| Browser / device storage | Public data only                       | Secrets of any kind |

**The client is never trusted.** A form can be bypassed, a payload edited, a
request replayed. Every mutation re-validates its arguments and re-checks
permissions inside the function.

### Authentication

The platform runs its own session table. `users.authSubject` still links an
account to an external identity provider, so both routes work.

```ts
const user = await requireUser(ctx, token);
```

`requireUser` throws a typed `ConvexError` when the caller is anonymous, has
no linked account, or is suspended. No protected function body runs before
that check.

Registration takes **an email address and a phone number**; either can be
used to sign in. One-time codes and password-reset messages are delivered to
the account email via Resend. A phone number remains a valid identifier, but
phone requests use the account email rather than an SMS gateway.

### Passwords

| Property       | Implementation                             |
| -------------- | ------------------------------------------ |
| Algorithm      | PBKDF2-HMAC-SHA-256, 210 000 rounds        |
| Salt           | 16 random bytes per password               |
| Pepper         | `AUTH_PEPPER`, mixed into the key material |
| Storage format | `pbkdf2-sha256$<rounds>$<salt>$<digest>`   |
| Comparison     | Constant-time                              |

Never store a plaintext or reversibly encrypted password, and never log one.
The round count travels inside the digest, so it can be raised later without
invalidating the passwords already on file.

---

## 2. Multi-tenancy

> **An agency is the boundary.** A caller may only touch an agency's data
> when they hold a live membership in that _same_ agency.

Every table that carries `agencyId` also has a `by_agency` index whose first
field is `agencyId`. Most tables lead with it; where a table is reached
through a parent — `propertyMedia`, `propertyDocuments`, `inquiries`,
`payments`, `propertyAssignments` — the parent's index comes first and the
tenant is established by the parent's own authorisation check.

The check happens **before** any permission is evaluated, so no permission
grant can widen the boundary by accident.

```ts
// convex/lib/authorization.ts
export async function requireAgencyAccess(
  ctx: Ctx,
  user: UserDoc,
  agencyId: Id<'agencies'>,
  permission: Permission,
): Promise<AccessContext> {
  const membership = await getMembership(ctx, user._id, agencyId);
  const access: AccessContext = { role: user.role, membership };

  if (can(access, permission, agencyId as string)) return access;
  // …refusals…
}
```

### Rules for every new query

1. Take `agencyId` from the **resource**, never from the client's arguments.
   A client that sends `agencyId: "other-agency"` must be ignored.
2. Use an index that starts with `agencyId`.
3. Do not fetch a document by id and check the agency afterwards — that is a
   read of another tenant's data even if you do not return it.

```ts
// ✅ Correct — the agency comes from the document
const property = await ctx.db.get(propertyId);
await requirePropertyAccess(ctx, user, property, 'property:update');

// ❌ Wrong — trusts a client-supplied agency id
await requireAgencyAccess(ctx, user, args.agencyId, 'property:update');
```

---

## 3. Roles and permissions

Authority is decided on three independent axes.

| Axis                  | Where it lives            | What it governs                                  |
| --------------------- | ------------------------- | ------------------------------------------------ |
| **Platform role**     | `users.role`              | Standing as platform staff, and as an individual |
| **Agency membership** | `agencyMemberships`       | What the person may do **inside one agency**     |
| **Scope**             | `agencyMemberships.scope` | Which resources inside that agency they reach    |

**The membership is the only source of truth for tenant-scoped authority.**
`users.role` describes the person across the platform; `agentProfiles` is
presentation for the public directory. Neither is consulted when deciding
what somebody may do inside an agency.

### Platform roles

| Role                     | Holds                                                                                                          |
| ------------------------ | -------------------------------------------------------------------------------------------------------------- |
| `platform-super-admin`   | Every permission, including `platform:configure` and `agency:delete`                                           |
| `platform-support-admin` | Everything except `agency:delete`, `agency:update`, `team:manage`, `subscription:manage`, `platform:configure` |

### Agency roles

| Role               | Reach               | Summary                                                                     |
| ------------------ | ------------------- | --------------------------------------------------------------------------- |
| `agency-owner`     | whole agency        | Everything, including billing, team and listing deletion                    |
| `agency-admin`     | whole agency        | As the owner, except billing                                                |
| `agency-manager`   | whole agency        | Runs the portfolio: listings, leases, payments, deals, expenses             |
| `property-manager` | assigned properties | Leases, tenants, maintenance, invoices and expenses for assigned properties |
| `agent`            | whole agency        | Creates and edits their own listings; answers enquiries                     |

`landlord`, `tenant`, `buyer`, `property-seeker` and `customer` hold no
agency permissions at all — they reach their own records only.

### The privilege ceiling

Nobody may grant a role higher than the one they hold: an owner can create an
owner, an admin an admin or below, a manager an agent or a property manager.
The last owner of an agency cannot be demoted or removed, and nobody can
remove themselves.

The full matrix lives in `packages/business-logic/src/permissions.ts`.

### A fourth axis: what the agency's plan buys

Authority is not the only thing that decides whether a request is allowed.
An agency's **subscription** decides what the agency may do at all.

| Axis                  | Where it lives            | What it governs                               |
| --------------------- | ------------------------- | --------------------------------------------- |
| **Platform role**     | `users.role`              | Standing as platform staff                    |
| **Agency membership** | `agencyMemberships`       | What the person may do **inside one agency**  |
| **Scope**             | `agencyMemberships.scope` | Which resources inside that agency they reach |
| **Subscription**      | `subscriptions`           | What the **agency** may do at all             |

These are independent. A person with every permission in the agency cannot
publish a listing for an agency whose plan has expired, because the plan
answers a different question: not _who_ is asking but _whether the agency is
paying for this_.

The checks live in `convex/lib/subscriptions.ts` and are called by the
mutations themselves:

- `requireWriteAccess` — the agency may write at all.
- `assertWithinLimit` — one more of something fits inside the allowance.
- `requireCapability` — the agency's plan includes this feature.

### A lapsed subscription withdraws service, never data

This is the rule that matters most for a customer's trust, and it is enforced
by what the code does **not** do: **no code path in the platform deletes an
agency's data because a payment failed.**

When a subscription lapses, the agency's listings, leases, tenants, landlords,
customers and team records stay exactly where they are, and stay readable. The
enforcement is a _write_ gate, not a _read_ gate. The agency's own subscription
screen leads with a renewal rather than an apology, and says plainly that its
data is safe.

The behaviour is proved by
[`convex/test/subscriptionEnforcement.test.ts`](./convex/test/subscriptionEnforcement.test.ts):
an expired agency cannot add a listing, hire, record a landlord or change its
branding — and every record it had is still there.

### Who may change the billing

Only the agency owner holds `subscription:manage`, so the billing of one
agency can never be changed by another agency's staff. Platform staff
configure the _catalogue_ — the plans, their prices and their allowances —
but not an individual agency's plan. The support administrator holds neither
`subscription:manage` nor `platform:configure` and can look into billing
without being able to change it.

### Who may read the billing

The owner holds `subscription:manage`, so the full subscription — the plan, the
price, the invoices and the payments — is theirs alone. No other member can
see what the agency is paying.

Every member _can_ see whether the agency may still write.
`subscriptions:getAccess` answers that one question, and it is gated on a **live
agency membership** rather than on a permission. That is deliberate: the people
who need the answer are the ones whose work is being refused, and the plainest
agent holds neither `report:read` nor `subscription:manage`. The answer
carries the agency's capabilities and allowances — never its price, its
invoices or its payments — and both of those are already named in the refusal
messages the member would have seen anyway.

### Payments are only settled by evidence

A payment an agency records is a claim, not a fact: it starts life as
`pending`. It settles an invoice only when the provider's own confirmation
arrives, carrying the provider's reference and the digest of the callback.
The evidence is kept on the payment, so an operator can prove a subscription
was paid for without trusting the row that says it was.

The **digest** is what makes a repeated callback safe: the same callback
arriving again settles nothing new, and a digest already used against a
different payment is refused outright. A confirmation whose signature did not
check out is recorded as failed and settles nothing.

---

## 4. Input validation

Every mutation validates its arguments with the shared Zod schemas in
`packages/validation`. Client-side validation is for feedback only.

```ts
const input = createPropertySchema.parse({
  ...args.input,
  agencyId: args.agencyId,
});
```

The schema enforces the business rules that protect the database:

- Amounts are non-negative integers in UGX.
- A sale listing requires a price; a rental listing requires a rent amount
  and a payment period.
- At most 20 images per listing.
- Bedrooms and bathrooms are within sane bounds.
- Ugandan phone numbers are normalised to `+256XXXXXXXXX` or rejected.
- A self-service registration may only choose a role that carries no
  authority inside an agency.

### Injection

Convex is not a SQL database, so SQL injection does not apply. The equivalent
risks — unbounded queries and unbounded input — are handled by:

- Index-scoped queries with `.paginate()` and a maximum page size.
- `max()` limits on string and array fields in the schemas.
- A hard cap of 60 items per search page and 100 per cursor query.

---

## 5. Secrets and environment variables

| Prefix          | Exposure                  | Rule               |
| --------------- | ------------------------- | ------------------ |
| `NEXT_PUBLIC_*` | Shipped to the browser    | Public values only |
| `EXPO_PUBLIC_*` | Shipped in the app bundle | Public values only |
| _(no prefix)_   | Server only               | Secrets live here  |

| Variable          | Required | Purpose                                                                   |
| ----------------- | -------- | ------------------------------------------------------------------------- |
| `AUTH_PEPPER`     | **yes**  | The server-side secret mixed into every password digest                   |
| `AUTH_EXPOSE_OTP` | no       | Makes one-time codes readable from the response. **Local and test only.** |
| `EMAIL_API_KEY`   | **yes**  | Resend API key for OTP and password-recovery delivery                      |
| `EMAIL_FROM`      | **yes**  | Verified sender address for outgoing authentication email                 |
| `NEXT_PUBLIC_APP_URL` | **yes** | Base URL used to construct password-reset links                          |
| `AI_API_KEY`      | no       | The language model's credential. Read inside the backend action only.     |

```bash
npx convex env set AUTH_PEPPER "$(openssl rand -base64 32)"
```

Rules:

1. `.env.example` files contain **placeholders only** — never a real value.
2. `.gitignore` excludes `.env` and `.env.*` but re-includes `.env.example`
   and `.env.*.example`.
3. `convex/_generated/` is git-ignored; it contains deployment metadata.
4. Never log an environment variable, a token or a full request body.

### The language model's credential

`AI_API_KEY` is read inside the backend action that makes the model call, and
it is never:

- written to the database;
- returned to a client;
- accepted as a request argument.

A caller can ask the assistant for an answer. It cannot ask for a call
somewhere else with the deployment's credentials, which is what makes it safe
to expose the customer assistant to the public, where no account is needed to
search for a property.

The spending limits live in the database rather than in the environment, so
that they can be changed without a redeployment. A limit is checked **before**
a call is made, not reconciled afterwards — by the time the money has been
spent there is nothing to refuse.

### Checking a commit

```bash
git diff --cached | rg -i "(secret|token|password|api[_-]?key|private[_-]?key)"
```

Run this before every push. It is a backstop, not a substitute for care.

---

## 6. Data protection

### Sensitive fields

| Data                           | Where                                         | Handling                                               |
| ------------------------------ | --------------------------------------------- | ------------------------------------------------------ |
| Landlord bank details          | `landlords.bankAccountNumber`                 | Returned to the owning agency only; redacted elsewhere |
| Landlord tax / identity number | `landlords.tinNumber`                         | Returned to the owning agency only; redacted elsewhere |
| Customer identity number       | `customers.nationalIdNumber`                  | The owning agency, and the customer themselves         |
| Tenant identity number         | `tenants.nationalIdNumber`                    | The managing agency, and the tenant                    |
| Agreement documents            | `agreements.documentUrl`                      | The owning agency only                                 |
| Password digests               | `users.passwordHash`                          | Never returned, never logged                           |
| One-time codes and tokens      | `authOtpCodes`, `passwordResetTokens`         | Only digests stored                                    |
| Commission and ledger amounts  | `commissions`, `viewingCreditLedger`          | The owning agency only                                 |
| **Listing address and map**    | `properties.address`, `latitude`, `longitude` | The agency, and a customer with a confirmed viewing    |

Redaction **removes** the sensitive fields rather than blanking them, so a
caller cannot tell "no bank details on file" from "you may not see them".

### The address of a listing

A property's address is where a family lives. It is not the public's to have,
and it is not the public's to find by accident.

The address is released to exactly two kinds of viewer:

1. **The agency's own staff** — they have to be able to describe it over the
   phone.
2. **A customer who holds a confirmed viewing**, with a pass that is still
   valid.

Everybody else is shown an approximate point: a real coordinate, moved a few
hundred metres away, with the radius returned so the map can draw the circle
that shows how far it might be. The offset is derived from a hash of the
listing id, so the same listing always shows the same point and a visitor
watching the page does not see the pin jump around the district.

Three things make this hold in practice:

- **The gate runs on the server.** The decision is made in `convex/maps.ts`
  before any coordinate is written into a response.
- **The browser key cannot route.** The Google Maps browser key is public —
  anybody who opens the page has it — so it may draw the map and put pins on
  it, but the route to a viewing is worked out on the server, with the
  secret key, only after the gate has passed.
- **The reason travels with the answer.** The response says _why_ the viewer
  is seeing an approximation, so the application can explain itself rather
  than showing a pin in the wrong place.

A booking that is cancelled, moved or missed releases the address, and so
does a pass that has expired — the same way an expired pass stops a new
booking.

The rules live in `packages/business-logic/src/viewings.ts` and are covered
by `convex/test/mapAccess.test.ts`, which asserts the gate from the outside:
a visitor, a customer with a request, a customer whose pass has expired, a
customer whose booking was cancelled, and another customer all get an
approximation; only a confirmed viewing, and the agency's own staff, get the
truth.

### Personal data

Uganda's Data Protection and Privacy Act applies. The practical rules:

- Collect the minimum needed for the transaction.
- Show a tenant's national ID only to an authorised agency member, and never
  in a list view.
- Record every privileged action in `auditLogs`.
- Support correction and deletion of customer accounts on request.

### Payment data

Card details are **never** collected by this platform. A payment gateway
provider handles them; this platform stores only the gateway reference and the
amount. `paymentTransactions.reference` is an opaque gateway identifier, and
`paymentTransactions.providerReference` is the provider's own identifier for
the payment. Neither is a card number, and neither can be used to take money
away from a card.

Provider credentials are read from the deployment environment at call time.
They are **never** written to the database, never returned from a query, and
never written to the audit trail or the payment event log. The administrator's
dashboard shows the _names_ of the environment variables that are missing, so
an operator knows what to configure — never their values.

### Verifying a payment

Every rule the payment gateway holds is server-side, and the most important
ones are these:

- **A payment is priced by the server.** A client may ask for a payment; it
  may not say what the payment is worth. The amount comes from the package,
  the invoice or the subscription being paid for.
- **A payment is settled by the server.** A payment reaches `succeeded` only
  when the backend has confirmed it with the provider — through a callback
  whose signature was verified, or through a status check the backend made.
  There is no function that takes a client's word for a payment, and no
  frontend message is ever believed.
- **A callback without a valid signature changes nothing.** The signature
  covers the raw bytes of the body, and a missing signature is a failed
  signature. The comparison is constant-time, so it does not leak how much of
  a forged signature was correct.
- **A payment that has not settled grants no credits.** The viewing credits
  are issued inside the settlement, after the provider's amount has been
  checked against the amount that was asked for, and through the one door
  that can issue them.
- **A deployment taking real money refuses rather than pretends.** With
  `PAYMENT_GATEWAY_MODE=live`, a provider whose credentials are missing is
  _disabled_ rather than downgraded to a simulation.

See [`docs/architecture/payment-gateway.md`](docs/architecture/payment-gateway.md)
for the full model.

---

## 7. The audit trail

`auditLogs` is append-only — nothing in the codebase updates or deletes a
row. It records the actor, the agency, the action, the entity, the outcome
(`success`, `failure` or `denied`), a severity and scrubbed metadata.

A **refused** attempt is recorded too. A pattern of them is exactly what an
operator needs to see.

The audit metadata is scrubbed of anything that looks like a credential — a
mistake in a log is a permanent leak, because the rows are append-only.

---

## 8. Transport and headers

- All traffic is HTTPS in production; the deployment terminates TLS.
- `NEXT_PUBLIC_CONVEX_URL` must be an `https://` deployment URL. The clients
  refuse to fall back to `http://` for a non-local host.
- Security headers belong in `next.config.ts` under `headers()`:

```ts
async headers() {
  return [
    {
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self)' },
      ],
    },
  ];
}
```

Adding these is part of the first deployment milestone, not the current
foundation.

---

## 9. Dependencies

The lockfile is committed and installs are reproducible.

```bash
pnpm audit
pnpm outdated
```

Update policy:

- **Patch and minor** updates for runtime dependencies: automatic.
- **Major** updates: reviewed, and the peer ranges in the affected package
  re-checked before merging.

Current pins were verified against their peer ranges before installation —
notably `typescript-eslint` (TypeScript `>=4.8.4 <6.1.0`), `eslint-config-next`
(ESLint `>=9`) and `react-native-css-interop` (Tailwind `~3`).

---

## 10. Known gaps

These are honest, tracked items — not oversights:

| Gap                                            | Impact                                                                                          | Planned fix                                                                                                      |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `nationalIdNumber` stored in plain text        | Sensitive data at rest                                                                          | Move to an encrypted `tenantVerifications` table                                                                 |
| No MFA                                         | A stolen password is enough to sign in                                                          | Add a TOTP second factor against the `login-2fa` purpose                                                         |
| Rate limiting is per-application               | A distributed attack is throttled by the application, not at the edge                           | Convex rate limits on the public queries                                                                         |
| Session tokens travel in the request body      | They must not be logged by a proxy                                                              | Move to `Authorization` headers                                                                                  |
| No file-upload magic-byte validation           | A mislabelled file could be stored                                                              | Validate MIME type, size and magic bytes at the storage layer                                                    |
| Security headers not set                       | Missing defence in depth                                                                        | First deployment milestone                                                                                       |
| No CORS policy review                          | Over-broad origins would be accepted                                                            | Restrict to the deployed web origin                                                                              |
| No dependency scanning in CI                   | Vulnerabilities found late                                                                      | Add `pnpm audit --audit-level high` to CI                                                                        |
| Live provider paths never exercised            | The HTTP calls to MTN, Airtel and the card gateway have never run, because no credentials exist | Test end to end against each provider's own sandbox with real credentials, then set `PAYMENT_GATEWAY_MODE=live`  |
| The card gateway is a seam, not an integration | No card provider is wired up                                                                    | Implement the `POST {base}/sessions` call for the chosen gateway                                                 |
| The sandbox had one shared default secret      | Anyone who knew the default could forge a sandbox callback                                      | Fixed — the default is gone, and a sandbox without a secret of its own is refused                                |
| The public assistant is not throttled          | An anonymous caller can open many conversations and have the platform answer each one           | Convex rate limits on the public queries; the assistant's answer costs nothing to compose, but the writes add up |

---

## 11. Secure development checklist

Before merging a change:

- [ ] Every new mutation calls `requireUser(ctx)` and validates with a shared schema.
- [ ] Every agency-scoped read takes `agencyId` from the resource, not the arguments.
- [ ] Every agency-scoped read goes through `requireAgencyAccess` or
      `requirePropertyAccess` — never a hand-rolled check.
- [ ] A new agency-owned table is indexed by `agencyId` first.
- [ ] No new public query returns another agency's data.
- [ ] No secret, token or credential is committed, and none reaches the audit trail.
- [ ] No sensitive field is added to a list response.
- [ ] New input has a `max()` limit in its Zod schema.
- [ ] New queries use an index; a new filter means a new index.
- [ ] A cross-agency attempt is covered by a test in
      `convex/test/tenantIsolation.test.ts`.
- [ ] `pnpm typecheck`, `pnpm lint`, `pnpm test` and `pnpm build` all pass.
