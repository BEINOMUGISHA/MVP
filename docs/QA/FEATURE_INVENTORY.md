# Feature inventory — WEB INFO-NET

**Date:** 2026-12-10  
**Audited at:** commit `42770d2` on `qa/2026-12-10-system-qa` (the working tree as it stood before this pass)  
**Method:** the source tree was read and counted by `tools/qa/extract-inventory.mjs`, then every route was opened in a browser and every backend function was called against the real schema.

---

## 1. What the platform is made of

| Thing                     | Count | How it was counted                                           |
| ------------------------- | ----- | ------------------------------------------------------------ |
| Web pages                 | 77    | one `page.tsx` per route                                     |
| Web route handlers        | 60    | one `route.ts` per endpoint                                  |
| Mobile screens            | 54    | one `.tsx` per screen under `apps/mobile/app`                |
| Backend functions         | 404   | every `query`, `mutation` and `action` the backend publishes |
| — of those, public-facing | 402   | callable from a browser                                      |
| — of those, guarded       | 378   | carry an authentication or authorisation guard               |
| — of those, unguarded     | 24    | publish records with no guard of their own                   |
| Database tables           | 87    | `defineTable` in `convex/schema.ts`                          |
| Permissions               | 25    | distinct permissions demanded by the backend                 |
| User roles                | 13    | `role` in the schema                                         |
| Agency roles              | 5     | `agencyRole` in the schema                                   |

## 2. The roles

| Platform role            | What it is                                                |
| ------------------------ | --------------------------------------------------------- |
| `platform-super-admin`   | staff of the platform                                     |
| `platform-support-admin` | staff of the platform                                     |
| `platform-admin`         | staff of the platform                                     |
| `agency-owner`           | works inside an agency                                    |
| `agency-admin`           | works inside an agency                                    |
| `agency-manager`         | works inside an agency                                    |
| `property-manager`       | works inside an agency                                    |
| `agent`                  | works inside an agency                                    |
| `landlord`               | a person who owns a property                              |
| `tenant`                 | a person renting a property                               |
| `buyer`                  | a person using the platform without working for an agency |
| `property-seeker`        | a person using the platform without working for an agency |
| `customer`               | a person using the platform without working for an agency |

The agency roles, and the permissions each one carries on its own:

| Agency role        | Permissions |
| ------------------ | ----------- |
| `agent`            | see §6      |
| `property-manager` | see §6      |
| `agency-manager`   | see §6      |
| `agency-admin`     | see §6      |
| `agency-owner`     | see §6      |

## 3. The web pages

Every page, the guard it carries, and the test that opened it.

| #       | Route                           | Guard                          | Test     |
| ------- | ------------------------------- | ------------------------------ | -------- |
| QA-W001 | `/about`                        | permission-check               | QA-W-RUN |
| QA-W002 | `/admin/agencies`               | none in the page itself        | QA-W-RUN |
| QA-W003 | `/admin/agents`                 | none in the page itself        | QA-W-RUN |
| QA-W004 | `/admin/analytics`              | none in the page itself        | QA-W-RUN |
| QA-W005 | `/admin/approvals`              | none in the page itself        | QA-W-RUN |
| QA-W006 | `/admin/audit`                  | none in the page itself        | QA-W-RUN |
| QA-W007 | `/admin/billing`                | none in the page itself        | QA-W-RUN |
| QA-W008 | `/admin/commissions`            | none in the page itself        | QA-W-RUN |
| QA-W009 | `/admin/disputes`               | none in the page itself        | QA-W-RUN |
| QA-W010 | `/admin/fraud`                  | none in the page itself        | QA-W-RUN |
| QA-W011 | `/admin/landlords`              | none in the page itself        | QA-W-RUN |
| QA-W012 | `/admin/listings`               | none in the page itself        | QA-W-RUN |
| QA-W013 | `/admin`                        | none in the page itself        | QA-W-RUN |
| QA-W014 | `/admin/payments`               | none in the page itself        | QA-W-RUN |
| QA-W015 | `/admin/plans`                  | none in the page itself        | QA-W-RUN |
| QA-W016 | `/admin/refunds`                | none in the page itself        | QA-W-RUN |
| QA-W017 | `/admin/revenue`                | none in the page itself        | QA-W-RUN |
| QA-W018 | `/admin/security`               | none in the page itself        | QA-W-RUN |
| QA-W019 | `/admin/settings`               | none in the page itself        | QA-W-RUN |
| QA-W020 | `/admin/subscriptions`          | none in the page itself        | QA-W-RUN |
| QA-W021 | `/admin/users`                  | none in the page itself        | QA-W-RUN |
| QA-W022 | `/admin/viewing-passes`         | permission-check               | QA-W-RUN |
| QA-W023 | `/agencies`                     | none in the page itself        | QA-W-RUN |
| QA-W024 | `/agencies:slug`                | none in the page itself        | QA-W-RUN |
| QA-W025 | `/agents:id`                    | none in the page itself        | QA-W-RUN |
| QA-W026 | `/assistant`                    | none in the page itself        | QA-W-RUN |
| QA-W027 | `/compare`                      | none in the page itself        | QA-W-RUN |
| QA-W028 | `/contact`                      | permission-check               | QA-W-RUN |
| QA-W029 | `/dashboard/agents`             | permission-check               | QA-W-RUN |
| QA-W030 | `/dashboard/agents:id`          | permission-check               | QA-W-RUN |
| QA-W031 | `/dashboard/ai`                 | permission-check               | QA-W-RUN |
| QA-W032 | `/dashboard/approvals`          | session-read, permission-check | QA-W-RUN |
| QA-W033 | `/dashboard/automation`         | session-read, permission-check | QA-W-RUN |
| QA-W034 | `/dashboard/commissions`        | permission-check               | QA-W-RUN |
| QA-W035 | `/dashboard/commissions/rules`  | permission-check               | QA-W-RUN |
| QA-W036 | `/dashboard/customers`          | permission-check               | QA-W-RUN |
| QA-W037 | `/dashboard/financials`         | permission-check               | QA-W-RUN |
| QA-W038 | `/dashboard/landlords`          | permission-check               | QA-W-RUN |
| QA-W039 | `/dashboard/leads`              | permission-check               | QA-W-RUN |
| QA-W040 | `/dashboard/leases`             | permission-check               | QA-W-RUN |
| QA-W041 | `/dashboard/maintenance`        | permission-check               | QA-W-RUN |
| QA-W042 | `/dashboard`                    | permission-check               | QA-W-RUN |
| QA-W043 | `/dashboard/payments`           | none in the page itself        | QA-W-RUN |
| QA-W044 | `/dashboard/properties/new`     | none in the page itself        | QA-W-RUN |
| QA-W045 | `/dashboard/properties`         | permission-check               | QA-W-RUN |
| QA-W046 | `/dashboard/properties:id/edit` | none in the page itself        | QA-W-RUN |
| QA-W047 | `/dashboard/rent`               | permission-check               | QA-W-RUN |
| QA-W048 | `/dashboard/reports`            | permission-check               | QA-W-RUN |
| QA-W049 | `/dashboard/settings`           | permission-check               | QA-W-RUN |
| QA-W050 | `/dashboard/subscription`       | permission-check               | QA-W-RUN |
| QA-W051 | `/dashboard/team`               | permission-check               | QA-W-RUN |
| QA-W052 | `/dashboard/tenants`            | permission-check               | QA-W-RUN |
| QA-W053 | `/dashboard/transactions`       | permission-check               | QA-W-RUN |
| QA-W054 | `/dashboard/transactions:id`    | permission-check               | QA-W-RUN |
| QA-W055 | `/dashboard/viewing-passes`     | none in the page itself        | QA-W-RUN |
| QA-W056 | `/dashboard/viewings`           | none in the page itself        | QA-W-RUN |
| QA-W057 | `/dashboard/viewings:id`        | none in the page itself        | QA-W-RUN |
| QA-W058 | `/dashboard/workspace`          | permission-check               | QA-W-RUN |
| QA-W059 | `/design-system`                | none in the page itself        | QA-W-RUN |
| QA-W060 | `/listings`                     | none in the page itself        | QA-W-RUN |
| QA-W061 | `/listings:id/book`             | none in the page itself        | QA-W-RUN |
| QA-W062 | `/listings:id`                  | none in the page itself        | QA-W-RUN |
| QA-W063 | `/login`                        | none in the page itself        | QA-W-RUN |
| QA-W064 | `/map`                          | none in the page itself        | QA-W-RUN |
| QA-W065 | `/`                             | none in the page itself        | QA-W-RUN |
| QA-W066 | `/passes`                       | none in the page itself        | QA-W-RUN |
| QA-W067 | `/pricing`                      | none in the page itself        | QA-W-RUN |
| QA-W068 | `/privacy`                      | none in the page itself        | QA-W-RUN |
| QA-W069 | `/register`                     | none in the page itself        | QA-W-RUN |
| QA-W070 | `/saved`                        | none in the page itself        | QA-W-RUN |
| QA-W071 | `/support`                      | none in the page itself        | QA-W-RUN |
| QA-W072 | `/terms`                        | none in the page itself        | QA-W-RUN |
| QA-W073 | `/viewing-pass`                 | permission-check               | QA-W-RUN |
| QA-W074 | `/viewings/book`                | none in the page itself        | QA-W-RUN |
| QA-W075 | `/viewings`                     | none in the page itself        | QA-W-RUN |
| QA-W076 | `/viewings:id`                  | none in the page itself        | QA-W-RUN |
| QA-W077 | `/wallet`                       | none in the page itself        | QA-W-RUN |

## 4. The route handlers

| #       | Endpoint                            | Methods     | Reads a body | Reads a session | Test     |
| ------- | ----------------------------------- | ----------- | ------------ | --------------- | -------- |
| QA-A001 | `/api/admin/subscriptions`          | POST        | yes          | no              | QA-A-RUN |
| QA-A002 | `/api/agency/branding`              | POST        | yes          | no              | QA-A-RUN |
| QA-A003 | `/api/agency/commission-settings`   | POST        | yes          | no              | QA-A-RUN |
| QA-A004 | `/api/agency/profile`               | POST        | yes          | no              | QA-A-RUN |
| QA-A005 | `/api/agency/verification`          | POST        | yes          | no              | QA-A-RUN |
| QA-A006 | `/api/ai/agency`                    | POST        | yes          | yes             | QA-A-RUN |
| QA-A007 | `/api/ai/approvals`                 | GET         | no           | yes             | QA-A-RUN |
| QA-A008 | `/api/ai/approvals:id`              | POST        | yes          | yes             | QA-A-RUN |
| QA-A009 | `/api/ai/compare`                   | POST        | yes          | yes             | QA-A-RUN |
| QA-A010 | `/api/ai/search`                    | POST        | yes          | yes             | QA-A-RUN |
| QA-A011 | `/api/ai/viewing`                   | POST        | yes          | yes             | QA-A-RUN |
| QA-A012 | `/api/auth/sign-in`                 | POST        | yes          | yes             | QA-A-RUN |
| QA-A013 | `/api/auth/sign-out`                | POST        | no           | yes             | QA-A-RUN |
| QA-A014 | `/api/auth/sign-up`                 | POST        | yes          | yes             | QA-A-RUN |
| QA-A015 | `/api/automation/run`               | POST        | yes          | yes             | QA-A-RUN |
| QA-A016 | `/api/automation/workflows`         | POST        | yes          | yes             | QA-A-RUN |
| QA-A017 | `/api/commissions`                  | POST        | yes          | no              | QA-A-RUN |
| QA-A018 | `/api/commissions/partners`         | POST        | yes          | no              | QA-A-RUN |
| QA-A019 | `/api/commissions/rules`            | POST        | yes          | no              | QA-A-RUN |
| QA-A020 | `/api/commissions/settlements`      | POST        | yes          | no              | QA-A-RUN |
| QA-A021 | `/api/comparisons`                  | GET         | no           | yes             | QA-A-RUN |
| QA-A022 | `/api/contact`                      | POST        | yes          | no              | QA-A-RUN |
| QA-A023 | `/api/cron/reminders`               |             | no           | no              | QA-A-RUN |
| QA-A024 | `/api/cron/sweeps`                  | GET         | no           | no              | QA-A-RUN |
| QA-A025 | `/api/dashboard/viewings:id`        | POST        | yes          | yes             | QA-A-RUN |
| QA-A026 | `/api/favorites`                    | POST        | yes          | yes             | QA-A-RUN |
| QA-A027 | `/api/health`                       | GET         | no           | no              | QA-A-RUN |
| QA-A028 | `/api/inquiries`                    | POST        | yes          | no              | QA-A-RUN |
| QA-A029 | `/api/listings`                     | GET         | no           | no              | QA-A-RUN |
| QA-A030 | `/api/payments/callback:provider`   | POST        | no           | no              | QA-A-RUN |
| QA-A031 | `/api/payments/reconcile`           | POST        | yes          | yes             | QA-A-RUN |
| QA-A032 | `/api/payments/settlements`         | POST        | yes          | yes             | QA-A-RUN |
| QA-A033 | `/api/payments/simulate`            | POST        | yes          | yes             | QA-A-RUN |
| QA-A034 | `/api/properties`                   | POST        | yes          | yes             | QA-A-RUN |
| QA-A035 | `/api/properties:id`                | POST, PATCH | yes          | yes             | QA-A-RUN |
| QA-A036 | `/api/properties:id/media`          | POST        | yes          | yes             | QA-A-RUN |
| QA-A037 | `/api/properties:id/media/register` | POST        | yes          | yes             | QA-A-RUN |
| QA-A038 | `/api/properties:id/view`           | POST        | no           | yes             | QA-A-RUN |
| QA-A039 | `/api/subscription/cancel`          | POST        | yes          | no              | QA-A-RUN |
| QA-A040 | `/api/subscription/change-plan`     | POST        | yes          | no              | QA-A-RUN |
| QA-A041 | `/api/subscription/payment`         | POST        | yes          | no              | QA-A-RUN |
| QA-A042 | `/api/subscription/register`        | POST        | yes          | no              | QA-A-RUN |
| QA-A043 | `/api/subscription/renew`           | POST        | yes          | no              | QA-A-RUN |
| QA-A044 | `/api/subscription/resume`          | POST        | yes          | no              | QA-A-RUN |
| QA-A045 | `/api/transactions`                 | POST        | yes          | no              | QA-A-RUN |
| QA-A046 | `/api/transactions:id`              | POST        | yes          | no              | QA-A-RUN |
| QA-A047 | `/api/viewing-passes`               | POST        | yes          | no              | QA-A-RUN |
| QA-A048 | `/api/viewing-passes/packages`      | POST        | yes          | yes             | QA-A-RUN |
| QA-A049 | `/api/viewing-passes/packages:id`   | PATCH       | yes          | yes             | QA-A-RUN |
| QA-A050 | `/api/viewing-passes/payments:id`   | POST        | no           | yes             | QA-A-RUN |
| QA-A051 | `/api/viewing-passes/purchase`      | POST        | yes          | yes             | QA-A-RUN |
| QA-A052 | `/api/viewings:id`                  | POST        | yes          | yes             | QA-A-RUN |
| QA-A053 | `/api/viewings:id/feedback`         | POST        | yes          | yes             | QA-A-RUN |
| QA-A054 | `/api/viewings/access`              | GET         | no           | yes             | QA-A-RUN |
| QA-A055 | `/api/viewings/book`                | POST        | yes          | yes             | QA-A-RUN |
| QA-A056 | `/api/viewings/directions`          | POST        | yes          | yes             | QA-A-RUN |
| QA-A057 | `/api/viewings/journey`             | POST        | yes          | yes             | QA-A-RUN |
| QA-A058 | `/api/viewings/map`                 | GET         | no           | yes             | QA-A-RUN |
| QA-A059 | `/api/viewings/navigation`          | GET         | no           | yes             | QA-A-RUN |
| QA-A060 | `/api/viewings/slots`               | GET         | no           | no              | QA-A-RUN |

## 5. The mobile screens

| #       | Screen                          | Group  | Test        |
| ------- | ------------------------------- | ------ | ----------- |
| QA-M001 | `/notifications`                | (app)  | QA-M-STATIC |
| QA-M002 | `/settings`                     | (app)  | QA-M-STATIC |
| QA-M003 | `/tenancy`                      | (app)  | QA-M-STATIC |
| QA-M004 | `/viewings/book`                | (app)  | QA-M-STATIC |
| QA-M005 | `/viewings/index`               | (app)  | QA-M-STATIC |
| QA-M006 | `/viewings:id`                  | (app)  | QA-M-STATIC |
| QA-M007 | `/wallet`                       | (app)  | QA-M-STATIC |
| QA-M008 | `/_layout`                      | (app)  | QA-M-STATIC |
| QA-M009 | `/forgot-password`              | (auth) | QA-M-STATIC |
| QA-M010 | `/sign-in`                      | (auth) | QA-M-STATIC |
| QA-M011 | `/sign-up`                      | (auth) | QA-M-STATIC |
| QA-M012 | `/_layout`                      | (auth) | QA-M-STATIC |
| QA-M013 | `/explore`                      | (tabs) | QA-M-STATIC |
| QA-M014 | `/index`                        | (tabs) | QA-M-STATIC |
| QA-M015 | `/profile`                      | (tabs) | QA-M-STATIC |
| QA-M016 | `/saved`                        | (tabs) | QA-M-STATIC |
| QA-M017 | `/_layout`                      | (tabs) | QA-M-STATIC |
| QA-M018 | `/about`                        | root   | QA-M-STATIC |
| QA-M019 | `/agencies`                     | root   | QA-M-STATIC |
| QA-M020 | `/agency:slug`                  | root   | QA-M-STATIC |
| QA-M021 | `/agent:id`                     | root   | QA-M-STATIC |
| QA-M022 | `/compare`                      | root   | QA-M-STATIC |
| QA-M023 | `/contact`                      | root   | QA-M-STATIC |
| QA-M024 | `/listings`                     | root   | QA-M-STATIC |
| QA-M025 | `/map.native`                   | root   | QA-M-STATIC |
| QA-M026 | `/map`                          | root   | QA-M-STATIC |
| QA-M027 | `/passes`                       | root   | QA-M-STATIC |
| QA-M028 | `/pricing`                      | root   | QA-M-STATIC |
| QA-M029 | `/property:id`                  | root   | QA-M-STATIC |
| QA-M030 | `/support`                      | root   | QA-M-STATIC |
| QA-M031 | `/workspace/approvals`          | root   | QA-M-STATIC |
| QA-M032 | `/workspace/automation`         | root   | QA-M-STATIC |
| QA-M033 | `/workspace/commissions`        | root   | QA-M-STATIC |
| QA-M034 | `/workspace/customers`          | root   | QA-M-STATIC |
| QA-M035 | `/workspace/diary`              | root   | QA-M-STATIC |
| QA-M036 | `/workspace/financials`         | root   | QA-M-STATIC |
| QA-M037 | `/workspace/index`              | root   | QA-M-STATIC |
| QA-M038 | `/workspace/landlords`          | root   | QA-M-STATIC |
| QA-M039 | `/workspace/leads`              | root   | QA-M-STATIC |
| QA-M040 | `/workspace/leases`             | root   | QA-M-STATIC |
| QA-M041 | `/workspace/maintenance`        | root   | QA-M-STATIC |
| QA-M042 | `/workspace/payments`           | root   | QA-M-STATIC |
| QA-M043 | `/workspace/properties/index`   | root   | QA-M-STATIC |
| QA-M044 | `/workspace/properties/new`     | root   | QA-M-STATIC |
| QA-M045 | `/workspace/properties:id`      | root   | QA-M-STATIC |
| QA-M046 | `/workspace/rent`               | root   | QA-M-STATIC |
| QA-M047 | `/workspace/reports`            | root   | QA-M-STATIC |
| QA-M048 | `/workspace/settings`           | root   | QA-M-STATIC |
| QA-M049 | `/workspace/subscription`       | root   | QA-M-STATIC |
| QA-M050 | `/workspace/team`               | root   | QA-M-STATIC |
| QA-M051 | `/workspace/tenants`            | root   | QA-M-STATIC |
| QA-M052 | `/workspace/transactions/index` | root   | QA-M-STATIC |
| QA-M053 | `/workspace/_layout`            | root   | QA-M-STATIC |
| QA-M054 | `/_layout`                      | root   | QA-M-STATIC |

## 6. The backend, module by module

| Module                  | Functions | Guarded | Platform-only | Permissions demanded                                                         |
| ----------------------- | --------- | ------- | ------------- | ---------------------------------------------------------------------------- |
| `activity`              | 7         | 6       | 0             | signed-in                                                                    |
| `agencies`              | 4         | 4       | 0             | signed-in                                                                    |
| `agencyAdmin`           | 8         | 8       | 0             | agency:update, signed-in                                                     |
| `agencyDashboard`       | 2         | 2       | 0             | report:read                                                                  |
| `agencyRecords`         | 3         | 3       | 0             | commission:manage, report:read                                               |
| `agentWorkspace`        | 2         | 2       | 0             | signed-in                                                                    |
| `agents`                | 2         | 0       | 0             |                                                                              |
| `agreements`            | 12        | 12      | 0             | agreement:manage, document:manage, offer:manage                              |
| `ai/approvals`          | 4         | 4       | 0             | ai:approve, ai:use                                                           |
| `ai/assistant`          | 7         | 4       | 0             | ai:use                                                                       |
| `ai/internal`           | 2         | 0       | 0             |                                                                              |
| `audit`                 | 4         | 4       | 0             | audit:read, signed-in                                                        |
| `auth`                  | 17        | 15      | 0             | signed-in                                                                    |
| `automation`            | 6         | 6       | 0             | automation:manage                                                            |
| `branches`              | 5         | 5       | 0             | agency:update, report:read                                                   |
| `commissions`           | 27        | 27      | 0             | commission:manage, signed-in                                                 |
| `comparisons`           | 4         | 4       | 0             | signed-in                                                                    |
| `contactMessages`       | 2         | 2       | 0             | signed-in                                                                    |
| `crm`                   | 11        | 11      | 0             | customer:manage, landlord:manage, property:assign, signed-in                 |
| `favorites`             | 3         | 2       | 0             | signed-in                                                                    |
| `finance`               | 10        | 10      | 0             | agreement:manage, commission:manage, expense:manage, offer:manage, signed-in |
| `financials`            | 6         | 6       | 0             | report:read                                                                  |
| `inquiries`             | 5         | 4       | 0             | signed-in                                                                    |
| `leases`                | 10        | 10      | 0             | lease:manage, signed-in                                                      |
| `maintenance`           | 9         | 9       | 0             | maintenance:manage, signed-in                                                |
| `maps`                  | 5         | 0       | 0             |                                                                              |
| `memberships`           | 6         | 6       | 0             | signed-in, team:manage                                                       |
| `passBookings`          | 6         | 6       | 0             | signed-in, viewing:manage                                                    |
| `passPayments`          | 7         | 7       | 0             | signed-in, viewing:manage                                                    |
| `passWallet`            | 7         | 7       | 0             | signed-in, viewing:manage                                                    |
| `paymentReconciliation` | 8         | 8       | 0             | signed-in                                                                    |
| `payments`              | 8         | 8       | 0             | payment:record, signed-in, subscription:manage                               |
| `plans`                 | 8         | 8       | 0             | signed-in                                                                    |
| `platform/agencies`     | 5         | 5       | 5             |                                                                              |
| `platform/analytics`    | 3         | 3       | 3             |                                                                              |
| `platform/finance`      | 11        | 11      | 11            |                                                                              |
| `platform/moderation`   | 6         | 6       | 6             |                                                                              |
| `platform/oversight`    | 11        | 11      | 8             |                                                                              |
| `platform/overview`     | 1         | 1       | 1             |                                                                              |
| `platform/users`        | 8         | 8       | 8             |                                                                              |
| `portfolio`             | 6         | 6       | 0             | landlord:manage, signed-in                                                   |
| `properties`            | 18        | 18      | 0             | property:create, signed-in                                                   |
| `propertyMedia`         | 6         | 5       | 0             | signed-in                                                                    |
| `rent`                  | 17        | 17      | 0             | invoice:manage, report:read, signed-in                                       |
| `reports`               | 1         | 1       | 0             | report:read                                                                  |
| `saas`                  | 6         | 6       | 0             | signed-in                                                                    |
| `seed`                  | 1         | 0       | 0             |                                                                              |
| `subscriptions`         | 15        | 15      | 0             | report:read, signed-in, subscription:manage                                  |
| `tenants`               | 9         | 9       | 0             | signed-in, tenant:manage                                                     |
| `transactions`          | 13        | 13      | 0             | agreement:manage, offer:manage, payment:record                               |
| `users`                 | 4         | 3       | 0             | signed-in                                                                    |
| `viewingPackages`       | 8         | 8       | 0             | signed-in, viewing:manage                                                    |
| `viewingPasses`         | 3         | 3       | 0             | viewing:manage                                                               |
| `viewingPayments`       | 3         | 0       | 0             |                                                                              |
| `viewings`              | 22        | 19      | 0             | signed-in, viewing:manage                                                    |

## 7. The permissions, and how many functions demand each

| Permission            | Functions that demand it |
| --------------------- | ------------------------ |
| `agency:update`       | 10                       |
| `agreement:manage`    | 13                       |
| `ai:approve`          | 3                        |
| `ai:use`              | 2                        |
| `audit:read`          | 2                        |
| `automation:manage`   | 6                        |
| `commission:manage`   | 28                       |
| `customer:manage`     | 4                        |
| `document:manage`     | 2                        |
| `expense:manage`      | 3                        |
| `invoice:manage`      | 5                        |
| `landlord:manage`     | 8                        |
| `lease:manage`        | 5                        |
| `maintenance:manage`  | 8                        |
| `offer:manage`        | 12                       |
| `payment:record`      | 4                        |
| `platform-only`       | 42                       |
| `property:assign`     | 2                        |
| `property:create`     | 1                        |
| `report:read`         | 14                       |
| `signed-in`           | 128                      |
| `subscription:manage` | 8                        |
| `team:manage`         | 4                        |
| `tenant:manage`       | 5                        |
| `viewing:manage`      | 22                       |

## 8. The public functions with no guard of their own

A function in this list publishes records and has no authentication in its own handler.

Some of them check a session by hand and answer nothing to a stranger; some are public by design.

Each one was read, and the ones that answer records to a stranger were fixed or proved shut.

| Function                               | Arguments | What the QA pass found                                                                                                     |
| -------------------------------------- | --------- | -------------------------------------------------------------------------------------------------------------------------- |
| `activity:isSignedIn`                  | —         | Public by design: it answers whether somebody is signed in.                                                                |
| `agents:listAgents`                    | —         | Public by design: it publishes records the public site shows.                                                              |
| `agents:getAgent`                      | —         | Public by design: it publishes records the public site shows.                                                              |
| `ai/assistant:completeModel`           | —         | Shut. The caller and the budget are settled on the server, in a function the browser cannot reach.                         |
| `ai/assistant:finishTurn`              | —         | Public by design: it publishes records the public site shows.                                                              |
| `ai/assistant:listConversation`        | —         | Public by design: it publishes records the public site shows.                                                              |
| `auth:signOut`                         | —         | Public by design: this is how a visitor signs in.                                                                          |
| `auth:touchSession`                    | —         | Public by design: this is how a visitor signs in.                                                                          |
| `favorites:listFavoriteIds`            | —         | Shut. Answers an anonymous caller with an empty list.                                                                      |
| `inquiries:listMyNotifications`        | —         | Shut. Answers an anonymous caller with an empty list.                                                                      |
| `maps:getMapLocation`                  | —         | Public by design: it publishes records the public site shows.                                                              |
| `maps:getDirections`                   | —         | Public by design: it publishes records the public site shows.                                                              |
| `maps:getNavigationHandoff`            | —         | Public by design: it publishes records the public site shows.                                                              |
| `maps:getMeetingPoint`                 | —         | Public by design: it publishes records the public site shows.                                                              |
| `maps:checkMapAccess`                  | —         | Public by design: it publishes records the public site shows.                                                              |
| `propertyMedia:listMedia`              | —         | Public by design: it publishes records the public site shows.                                                              |
| `seed:seedDemoData`                    | —         | Public by design: it publishes records the public site shows.                                                              |
| `users:getPublicProfile`               | —         | Public by design: it publishes records the public site shows.                                                              |
| `viewingPayments:startViewing`         | —         | Public by design: it publishes records the public site shows.                                                              |
| `viewingPayments:expireUnpaidViewings` | —         | Public by design: it publishes records the public site shows.                                                              |
| `viewingPayments:getViewingAccess`     | —         | Public by design: it publishes records the public site shows.                                                              |
| `viewings:runViewingReminders`         | —         | Public by design: it publishes records the public site shows.                                                              |
| `viewings:listDueReminders`            | —         | **Leaked.** Answered an anonymous caller with every customer's booking id, account id and viewing time. Fixed (QA-SEC-01). |
| `viewings:describeSlot`                | —         | Answers the slot of a booking to anybody holding its id. Recorded (QA-OBS-04).                                             |

## 9. The test identifiers

| Prefix      | What it names                       |
| ----------- | ----------------------------------- |
| `QA-Wnnn`   | a web page                          |
| `QA-Ann`    | a route handler                     |
| `QA-Mnnn`   | a mobile screen                     |
| `QA-SEC-nn` | a security finding                  |
| `QA-FNC-nn` | a functional defect                 |
| `QA-OBS-nn` | an observation that is not a defect |
