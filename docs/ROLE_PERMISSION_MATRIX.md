# Role permission matrix

Audit update: 19 December 2026. This file is the current high-level role
scope. It is not an action-level grant list; the executable authority remains
in [`packages/business-logic/src/permissions.ts`](../packages/business-logic/src/permissions.ts)
and Convex authorization guards. The older function-level QA table and test
identities are in [`docs/QA/ROLE_PERMISSION_MATRIX.md`](QA/ROLE_PERMISSION_MATRIX.md).

| Role                      | Permitted scope (high level)                                                                               | Key restrictions                                                                                  | Evidence / verification status                                                       |
| ------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `platform-super-admin`    | Platform-wide reads and explicitly granted platform decisions                                              | Sensitive decisions still require guarded backend actions and audit                               | Permission source and existing platform tests; no full signed-in UI walkthrough      |
| `platform-support-admin`  | Platform investigation and support reads                                                                   | No unrestricted refund, moderation, reconciliation, configuration or user-management decisions    | Existing backend matrix tests; support navigation scope regression test              |
| `platform-admin` (legacy) | Platform read-only compatibility scope                                                                     | Must not acquire super-admin decision rights; same restricted investigation navigation as support | Focused backend permission and web-navigation regression tests pass                  |
| `agency-owner`            | Agency operations and ownership-level controls, including owner-only capabilities in the permission matrix | Limited to active agency membership and agency-owned records; not platform administration         | Permission matrix/source and agency tests; no role-account UI run                    |
| `agency-admin`            | Agency operations and authorized staff/team controls                                                       | No owner-only subscription or platform decisions unless an explicit permission grants them        | Permission source and agency tests; no role-account UI run                           |
| `agency-manager`          | Operational management, assigned team/lead/viewing/report capabilities held by the role                    | No platform decisions or unauthorized ownership/team settings                                     | Permission source and tests; no role-account UI run                                  |
| `property-manager`        | Property, tenancy, lease, rent, maintenance and reporting actions granted to the role                      | Property/tenant data remains agency- and assignment-scoped; no general team administration        | Tenant/agency isolation tests pass; assigned-property UI verification remains open   |
| `agent`                   | Listing, inquiry, customer and viewing operations granted to the role                                      | Assigned property, lead and customer scope; no agency/platform administration                     | Role and property permission tests pass; no authenticated UI walkthrough             |
| `landlord`                | Own property, tenancy and financial records exposed by landlord-specific guards                            | Cannot read unrelated properties, landlords or tenants                                            | Ownership rules exist; no landlord-account IDOR workflow run in this audit           |
| `tenant`                  | Own lease, invoices, payments, receipts and maintenance requests                                           | Cannot read another tenant's private records or change agency records                             | Tenant isolation tests pass; no signed-in mobile workflow run                        |
| `buyer`                   | Own marketplace account, saved items, inquiries, bookings and payments                                     | No agency or platform privileges; records are user-owned                                          | Anonymous-route tests and ownership-related unit tests; full account flow unverified |
| `property-seeker`         | Own marketplace account and property-seeking actions                                                       | No agency or platform privileges; records are user-owned                                          | Shared customer scope; role-specific actions not independently verified              |
| `customer`                | Own marketplace support, booking and payment records                                                       | No agency or platform privileges; records are user-owned                                          | Shared customer scope; full account journey unverified                               |

## Rules that apply to every row

- Client navigation is a convenience; it is not authorization. Convex queries,
  mutations and actions must independently check role, active organization and
  resource ownership.
- Agency membership does not grant access to another agency. Property and
  tenancy functions must also check property/lease ownership or assignment.
- A payment is authoritative only after provider verification or an authorized
  reconciliation. A client success state cannot grant paid viewing access.
- The role names above do not imply a hierarchy. Landlord, tenant and
  marketplace customer permissions are separate scopes.
- Existing automated coverage is selective. For exact tested functions and
  explicit exclusions, see the linked QA matrix and its test source; do not
  infer untested combinations are complete.
