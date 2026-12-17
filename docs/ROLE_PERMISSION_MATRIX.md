# Role and permission matrix

This matrix reflects roles and permission structure found in the schema and business rules. Agency roles apply only through an active membership in the addressed agency. Resource ownership/assignment and field redaction further constrain access. `✓` means the role is designed to perform that category; it does not bypass resource checks.

| Role | Platform governance | Agency team governance | Agency operations | Own property/tenancy | Marketplace / own viewing |
|---|---:|---:|---:|---:|---:|
| platform-super-admin | ✓ | No implicit membership | No implicit membership | No implicit owner access | Public/own interactions |
| platform-support-admin | Read/support subset | — | — | — | Public/own interactions |
| platform-admin (legacy) | Read-only platform operations | — | — | — | Public/own interactions |
| agency-owner | — | ✓ own agency | ✓ own agency | If separately owner | ✓ |
| agency-admin | — | ✓ delegated own agency | ✓ own agency | If separately owner | ✓ |
| agency-manager | — | Limited delegated | ✓ own agency | If separately owner | ✓ |
| property-manager | — | — | Property-scoped | If separately owner | ✓ |
| agent | — | — | Assigned work | If separately owner | ✓ |
| landlord | — | — | Explicit agency delegation only | ✓ owned/delegated | ✓ |
| tenant | — | — | — | Own tenancy only | ✓ |
| buyer | — | — | — | — | ✓ |
| property-seeker | — | — | — | — | Search/public access |
| customer (legacy) | — | — | — | Own account only | Public/own interactions |

## Agency permission baseline

The authoritative detailed rules are `packages/business-logic/src/permissions.ts` (`AGENCY_ROLE_PERMISSIONS`, `PLATFORM_ROLE_PERMISSIONS`, and `Permission`). Memberships may carry extra permissions and denied permissions; explicit denial wins. Some capability grants depend on subscription/agency state. Do not copy this summary into enforcement code.

| Agency membership role | Team management | Agency settings | Operational/report access | Property workflow |
|---|---:|---:|---:|---:|
| agency-owner | Full own agency | Full own agency | Full own agency | Full own agency, subject to workflow |
| agency-admin | Delegated own agency | Delegated own agency | Own agency | Own agency, subject to workflow |
| agency-manager | Limited delegation | Limited | Operational | Delegated resources |
| property-manager | No general team governance | No general settings | Property-scoped | Delegated resources |
| agent | No | No | Assigned scope | Assigned scope |

## Sensitive operations

Platform decisions (such as moderation, suspension, refund, disputes, role changes, and reconciliation) are restricted to `platform-super-admin`; platform reads use reader gates. `platform-admin` is retained for compatibility but now has read-only platform permissions pending account migration. A platform identity does not thereby become a member of every agency. Financial status must come from verified provider callbacks or authorized reconciliation; ordinary users cannot authoritatively mark payments successful. For exact operation-level permissions, consult the permission constants and the named backend function's guard.
