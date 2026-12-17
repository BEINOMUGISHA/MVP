# Role and permission matrix

The matrix records intended access boundaries. Effective agency permissions are calculated from the active agency membership, role, scope, individual grants and explicit denials in `packages/business-logic/src/permissions.ts`. Platform role does not grant agency data access without a separate active agency membership.

| Role | Agency data | Platform data | Own account | Sensitive actions |
| --- | --- | --- | --- | --- |
| `platform-super-admin` | Membership required | Broad platform authority | Yes | Platform decisions, configuration and role administration |
| `platform-admin` | Membership required | Platform authority per role policy | Yes | Only explicitly granted platform decisions |
| `platform-support-admin` | Membership required | Support-limited platform records | Yes | No unrestricted money or platform decisions |
| `agency-owner` | Own agency membership | No | Yes | Agency management, subject to enforced policy |
| `agency-admin` | Own agency membership | No | Yes | Agency management, subject to enforced policy |
| `agency-manager` | Own agency membership | No | Yes | Management in granted scope |
| `property-manager` | Own agency membership | No | Yes | Property/rental operations in granted scope |
| `agent` | Own assignments and allowed agency records | No | Yes | Listing, enquiry and viewing work in granted scope |
| `landlord` | No agency-wide access | No | Yes | Own landlord portfolio only |
| `tenant` | No agency-wide access | No | Yes | Own tenancy only |
| `buyer`, `property-seeker`, `customer` | No | No | Yes | Own saved items, viewings and wallet |

| Operation | Enforcement expectation |
| --- | --- |
| View/create/edit/delete | Permission plus resource/agency ownership and resource-state checks |
| Approve/reject/publish/unpublish | Separate permission and valid workflow state; never inferred from UI visibility |
| Assign/transfer | Membership, scope and target-resource checks |
| Export/configure/manage | Explicit permission and audit where sensitive |

Backend probes in `convex/test/qa-role-matrix.test.ts`, `tenantIsolation.test.ts`, `accessControl.test.ts` and `publicLimits.test.ts` are the executable baseline. A route-specific, exhaustive UI acceptance matrix remains to be run before claiming total coverage.
