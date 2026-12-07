# Security review checklist

Use this when reviewing a pull request that touches the backend, an
authentication flow, or anything holding personal data.

The reference for _why_ each of these matters is
[`architecture.md`](./architecture.md).

---

## Authentication

- [ ] Every mutation calls `requireUser(ctx)` before touching data.
- [ ] No query returns a `passwordHash` or any other credential field.
- [ ] The `users.me` query strips `passwordHash` before returning.
- [ ] Account suspension is checked, not only authentication.
- [ ] Failed sign-in attempts are rate-limited.
- [ ] A password is stored only as a salted, peppered PBKDF2 digest.
- [ ] A one-time code or a reset token is stored only as a digest.
- [ ] A one-time code is single-use, expires, and counts its wrong guesses.
- [ ] Recovering a password revokes every session the account holds.
- [ ] The refusal is identical for an unknown account and a wrong password.

---

## Authorisation

- [ ] Every mutation checks a permission — not merely "is signed in".
- [ ] `requireAgencyAccess` is called with the agency id taken from the
      **resource**, never from the request body.
- [ ] Cross-agency reads are impossible: no query returns rows filtered by an
      agency id that came from the client.
- [ ] Only the platform roles bypass the agency check, and each bypass is
      deliberate and commented.
- [ ] An inactive agency membership grants nothing.
- [ ] A role can only be granted at or below the caller's own role.
- [ ] The last owner of an agency cannot be demoted or removed.
- [ ] The role and the agency are read from the database — never from an
      argument the client sent.

---

## Multi-tenancy

- [ ] A new agency-owned table carries `agencyId` and has a `by_agency` index
      whose first field is `agencyId`.
- [ ] A child table reached through a parent is protected by the parent's own
      authorisation check.
- [ ] An `assigned` membership reaches only the properties in
      `propertyAssignments`.
- [ ] The cross-agency attempt is covered by a test in
      `convex/test/tenantIsolation.test.ts`.

---

## Input validation

- [ ] Every argument is parsed by a shared Zod schema.
- [ ] Strings and arrays have a `max()`.
- [ ] Numbers have a `min()` and a `max()`.
- [ ] Enum fields use a closed `v.union` of literals.
- [ ] Page sizes are capped.
- [ ] No user input reaches a raw query without validation.
- [ ] A self-service registration cannot choose a role that carries authority
      inside an agency.

---

## Secrets

- [ ] No credential, token or key is committed.
- [ ] Secrets use an environment variable **without** a `NEXT_PUBLIC_` or
      `EXPO_PUBLIC_` prefix.
- [ ] Public variables hold public values only.
- [ ] `.env.example` files contain placeholders.
- [ ] No secret is logged, including in a debug statement.
- [ ] Nothing that looks like a credential reaches the audit metadata.

---

## Data exposure

- [ ] National ID numbers appear only in a single-record view, never in a list.
- [ ] Phone numbers are only returned to the owner and the managing agency.
- [ ] Payment references are visible only within the agency.
- [ ] Bank details are redacted — removed, not blanked — outside the owning agency.
- [ ] Audit rows are not returned by any public query.
- [ ] A record's owner can read their own record.

---

## Query performance

- [ ] Agency-scoped queries use an index whose first field is `agencyId`, or
      reach the tenant through the parent document.
- [ ] Every query paginates.
- [ ] No `.collect()` on a table that grows with the business.
- [ ] A new filter has a matching index.

---

## Dependencies

- [ ] A new dependency is justified and its peer ranges are compatible.
- [ ] The version is pinned exactly.
- [ ] `pnpm audit` reports nothing high or critical.

---

## Verification

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

`pnpm test` runs the backend suite, including the tenant-isolation and
authentication suites. **A change that weakens tenant isolation must not be
merged, whatever else passes.**

Then run the checklist above against the diff:

```bash
git diff main...HEAD
```

If any box cannot be ticked, either fix it or write down, in the pull request
description, why it does not apply.
