# Security

Security posture for the WEB INFO-NET platform: the model as it is implemented
today, the rules every contributor must follow, and the work still outstanding.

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

Authentication is delegated to Convex's identity layer, which integrates with
OIDC providers (Clerk, Auth0, WorkOS, or Convex Auth).

The bridge is the `users.authSubject` field: the subject claim from the
provider is stored on the user document and indexed. Every protected function
starts with:

```ts
const user = await requireUser(ctx);
```

`requireUser` throws a typed `ConvexError` when the caller is anonymous, has
no linked account, or is suspended. No protected function body runs before
that check.

### Passwords

`users.passwordHash` is optional and currently unused — no authentication
provider is wired up yet. When password auth is added it must use **argon2id**
(or bcrypt with a cost factor of ≥ 12) with a per-user salt. Never store a
plaintext or reversibly encrypted password, and never log one.

---

## 2. Multi-tenancy

**Every agency-owned table carries `agencyId`, and every query filters on it.**

This is enforced structurally:

```ts
// convex/lib/auth.ts
export async function requireAgencyAccess(
  ctx: Ctx,
  user: UserDoc,
  agencyId: Id<'agencies'>,
  permission: Permission,
): Promise<AccessContext> {
  const access = await buildAccessContext(ctx, user, agencyId);

  if (!can(access, permission, agencyId)) {
    throw new ConvexError({ code: 'forbidden', message: '...' });
  }

  return access;
}
```

And in `packages/business-logic/src/permissions.ts`:

```ts
export function can(
  context: AccessContext,
  permission: Permission,
  agencyId?: string,
): boolean {
  if (context.role === 'platform-admin') return true;

  const profile = context.agencyProfile;
  if (!profile) return false;

  // Cross-agency access is never allowed.
  if (agencyId && profile.agencyId !== agencyId) return false;

  return effectivePermissions(context).has(permission);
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
await requireAgencyAccess(ctx, user, property.agencyId, 'property:update');

// ❌ Wrong — trusts a client-supplied agency id
await requireAgencyAccess(ctx, user, args.agencyId, 'property:update');
```

---

## 3. Permissions

Two independent axes of authority combine:

1. **Platform role** — `customer`, `agent`, `agency-owner`, `agency-admin`,
   `platform-admin`.
2. **Agency membership** — what the user may do _inside one agency_.

Effective permissions are the union of both, scoped to the agency in question.
The full matrix lives in `packages/business-logic/src/permissions.ts`.

| Permission           | customer | agent | agency-owner | agency-admin | platform-admin |
| -------------------- | :------: | :---: | :----------: | :----------: | :------------: |
| `property:create`    |    —     |   ✓   |      ✓       |      ✓       |       ✓        |
| `property:update`    |    —     |   ✓   |      ✓       |      ✓       |       ✓        |
| `property:delete`    |    —     |   —   |      ✓       |      ✓       |       ✓        |
| `property:publish`   |    —     |   —   |      ✓       |      ✓       |       ✓        |
| `property:feature`   |    —     |   —   |      ✓       |      —       |       ✓        |
| `inquiry:respond`    |    —     |   ✓   |      ✓       |      ✓       |       ✓        |
| `agency:update`      |    —     |   —   |      ✓       |      ✓       |       ✓        |
| `team:manage`        |    —     |   —   |      ✓       |      ✓       |       ✓        |
| `lease:manage`       |    —     |   —   |      ✓       |      ✓       |       ✓        |
| `payment:record`     |    —     |   —   |      ✓       |      ✓       |       ✓        |
| `maintenance:manage` |    —     |   ✓   |      ✓       |      ✓       |       ✓        |
| `tenant:manage`      |    —     |   ✓   |      ✓       |      ✓       |       ✓        |

An inactive agency membership contributes **no** permissions, even if the
platform role would otherwise grant them.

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

`CONVEX_DEPLOYMENT_KEY` is the only secret in the current setup. It belongs in
`convex/.env.local`, which is git-ignored.

Rules:

1. `.env.example` files contain **placeholders only** — never a real value.
2. `.gitignore` excludes `.env` and `.env.*` but re-includes `.env.example`
   and `.env.*.example`.
3. `convex/_generated/` is git-ignored; it contains deployment metadata.
4. Never log an environment variable, a token or a full request body.

### Checking a commit

```bash
git diff --cached | rg -i "(secret|token|password|api[_-]?key|private[_-]?key)"
```

Run this before every push. It is a backstop, not a substitute for care.

---

## 6. Data protection

### Sensitive fields

| Field                      | Where                | Handling                                                     |
| -------------------------- | -------------------- | ------------------------------------------------------------ |
| `tenants.nationalIdNumber` | Database             | Never exposed through a public query; never logged           |
| `users.phone`              | Database             | Exposed only to the owner and the agency managing the tenant |
| `users.email`              | Database             | Exposed only where the UI needs to contact the person        |
| Payment references         | `payments.reference` | Visible to the managing agency only                          |

### Personal data

Uganda's Data Protection and Privacy Act applies. The practical rules:

- Collect the minimum needed for the transaction.
- Show a tenant's national ID only to an authorised agency member, and never
  in a list view.
- Record every read of sensitive identity data in `auditLogs`.
- Support correction and deletion of customer accounts on request.

### Payment data

Card details are **never** collected by this platform. A payment gateway
provider handles them; this platform stores only the gateway reference and the
amount. `payments.reference` is an opaque gateway identifier.

---

## 7. Transport and headers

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

## 8. Dependencies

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

## 9. Known gaps

These are honest, tracked items — not oversights:

| Gap                                     | Impact                                    | Planned fix                                                    |
| --------------------------------------- | ----------------------------------------- | -------------------------------------------------------------- |
| No authentication provider wired up     | The app cannot be deployed publicly as-is | Milestone 1 — see [DEVELOPMENT_PLAN.md](./DEVELOPMENT_PLAN.md) |
| Rate limiting absent                    | An expensive query could be repeated      | Convex rate limits on public queries                           |
| No audit rows written yet               | Privileged actions are not yet logged     | Milestone 2                                                    |
| Security headers not set                | Missing defence in depth                  | Milestone 1                                                    |
| `nationalIdNumber` stored in plain text | Sensitive data at rest                    | Move to an encrypted `tenantVerifications` table               |
| No file-upload validation               | Malicious uploads possible                | Validate MIME type, size and magic bytes at the storage layer  |
| No CORS policy review                   | Over-broad origins would be accepted      | Restrict to the deployed web origin                            |
| No dependency scanning in CI            | Vulnerabilities found late                | Add `pnpm audit --audit-level high` to CI                      |

---

## 10. Secure development checklist

Before merging a change:

- [ ] Every new mutation calls `requireUser(ctx)` and validates with a shared schema.
- [ ] Every agency-scoped read takes `agencyId` from the resource, not the arguments.
- [ ] No new public query returns another agency's data.
- [ ] No secret, token or credential is committed.
- [ ] No sensitive field is added to a list response.
- [ ] New input has a `max()` limit in its Zod schema.
- [ ] New queries use an index; a new filter means a new index.
- [ ] `pnpm typecheck`, `pnpm lint` and `pnpm build` all pass.
