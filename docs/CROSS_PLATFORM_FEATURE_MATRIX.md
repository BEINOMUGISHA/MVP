# Cross-platform feature matrix

| Feature area | Web | Mobile | Shared backend | Verification baseline |
| --- | --- | --- | --- | --- |
| Marketplace/search/listings | Yes | Yes | Convex listings/search | Web API, mobile typecheck/export, search tests |
| Saved properties/account | Yes | Yes | User-scoped Convex | Dashboard-routing and tenant isolation tests |
| Agency dashboards | Yes | Workspace and focused screens | Membership-gated Convex | Role matrix and agency tests |
| Platform administration | Full `/admin` surface | Profile entry; reduced admin workflows | Platform permission checks | Platform-admin and QA role tests |
| Landlord/tenant | Web account areas | Tenant screens; landlord profile entry | Owner/tenant-scoped Convex | Rental management tests |
| AI assistance | Yes | Yes | Backend provider, budgets and safe fallback | `aiAssistant.test.ts`, `aiBackend.test.ts` |
| Maps/directions | Browser map and route handoff | Native map and route handoff | Protected location/directions queries | map access and travel tests |
| Viewing payments | Hosted checkout | Hosted checkout | Provider adapters/callback verification | Flutterwave/payment suites; sandbox mode for simulation |

Web and mobile API behavior has been exercised in desktop and mobile browser profiles; this does not equal native device acceptance. Android export and iOS build need successful completion plus runtime checks on devices/emulators to claim release readiness.
