# Role permission matrix

All 13 roles come from USER_ROLES. This evaluates the shared policy for an active, agency-wide membership without overrides. Property assignment, ownership, suspension, expiry and field-level checks can further restrict access. Platform authority does not confer an agency membership. A role label alone never authorizes agency operations. Local tests use synthetic identities; independent deployed accounts and full dashboard journeys remain blocked.

Legacy platform-admin has read-only platform authority, not super-admin decision authority. Public registration eligibility is controlled by packages/validation/src/user.ts and convex/auth.ts; invitations and privileged provisioning require separate checks.

| Permission | platform-super-admin | platform-support-admin | platform-admin | agency-owner | agency-admin | agency-manager | property-manager | agent | landlord | tenant | buyer | property-seeker | customer |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| property:create | Deny | Deny | Deny | Allow | Allow | Allow | Allow | Allow | Deny | Deny | Deny | Deny | Deny |
| property:update | Deny | Deny | Deny | Allow | Allow | Allow | Allow | Allow | Deny | Deny | Deny | Deny | Deny |
| property:delete | Deny | Deny | Deny | Allow | Allow | Allow | Deny | Deny | Deny | Deny | Deny | Deny | Deny |
| property:publish | Deny | Deny | Deny | Allow | Allow | Allow | Deny | Deny | Deny | Deny | Deny | Deny | Deny |
| property:feature | Deny | Deny | Deny | Allow | Allow | Allow | Deny | Deny | Deny | Deny | Deny | Deny | Deny |
| property:assign | Deny | Deny | Deny | Allow | Allow | Allow | Deny | Deny | Deny | Deny | Deny | Deny | Deny |
| inquiry:respond | Deny | Deny | Deny | Allow | Allow | Allow | Deny | Allow | Deny | Deny | Deny | Deny | Deny |
| customer:manage | Deny | Deny | Deny | Allow | Allow | Allow | Deny | Allow | Deny | Deny | Deny | Deny | Deny |
| landlord:manage | Deny | Deny | Deny | Allow | Allow | Allow | Deny | Deny | Deny | Deny | Deny | Deny | Deny |
| agency:update | Deny | Deny | Deny | Allow | Allow | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny |
| agency:delete | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny |
| team:manage | Deny | Deny | Deny | Allow | Allow | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny |
| lease:manage | Deny | Deny | Deny | Allow | Allow | Allow | Allow | Deny | Deny | Deny | Deny | Deny | Deny |
| tenant:manage | Deny | Deny | Deny | Allow | Allow | Allow | Allow | Allow | Deny | Deny | Deny | Deny | Deny |
| maintenance:manage | Deny | Deny | Deny | Allow | Allow | Allow | Allow | Allow | Deny | Deny | Deny | Deny | Deny |
| invoice:manage | Deny | Deny | Deny | Allow | Allow | Allow | Allow | Deny | Deny | Deny | Deny | Deny | Deny |
| payment:record | Deny | Deny | Deny | Allow | Allow | Allow | Allow | Deny | Deny | Deny | Deny | Deny | Deny |
| document:manage | Deny | Deny | Deny | Allow | Allow | Allow | Allow | Deny | Deny | Deny | Deny | Deny | Deny |
| offer:manage | Deny | Deny | Deny | Allow | Allow | Allow | Deny | Allow | Deny | Deny | Deny | Deny | Deny |
| agreement:manage | Deny | Deny | Deny | Allow | Allow | Allow | Deny | Deny | Deny | Deny | Deny | Deny | Deny |
| commission:manage | Deny | Deny | Deny | Allow | Allow | Allow | Deny | Deny | Deny | Deny | Deny | Deny | Deny |
| expense:manage | Deny | Deny | Deny | Allow | Allow | Allow | Allow | Deny | Deny | Deny | Deny | Deny | Deny |
| subscription:manage | Deny | Deny | Deny | Allow | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny |
| viewing:manage | Deny | Deny | Deny | Allow | Allow | Allow | Deny | Allow | Deny | Deny | Deny | Deny | Deny |
| ai:use | Deny | Deny | Deny | Allow | Allow | Allow | Allow | Allow | Deny | Deny | Deny | Deny | Deny |
| ai:configure | Deny | Deny | Deny | Allow | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny |
| ai:approve | Deny | Deny | Deny | Allow | Allow | Allow | Deny | Deny | Deny | Deny | Deny | Deny | Deny |
| automation:manage | Deny | Deny | Deny | Allow | Allow | Allow | Deny | Deny | Deny | Deny | Deny | Deny | Deny |
| audit:read | Allow | Allow | Allow | Allow | Allow | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny |
| report:read | Allow | Allow | Allow | Allow | Allow | Allow | Allow | Deny | Deny | Deny | Deny | Deny | Deny |
| user:manage | Allow | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny |
| support:impersonate | Allow | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny |
| platform:configure | Allow | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny |
| platform:read | Allow | Allow | Allow | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny |
| platform:moderate | Allow | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny |
| platform:approve | Allow | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny |
| platform:refund | Allow | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny |
| platform:reconcile | Allow | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny |
| platform:dispute | Allow | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny |
| platform:fraud | Allow | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny |
