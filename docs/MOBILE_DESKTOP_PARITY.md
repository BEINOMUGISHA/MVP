# Mobile and desktop parity

Audit date: 19 December 2026. This is a source and test-evidence comparison,
not a claim that the listed screens were all exercised with signed-in role
accounts. The shared destination policy is
[`packages/shared/src/constants/dashboard.ts`](../packages/shared/src/constants/dashboard.ts).

## Role destinations and current evidence

| Role                   | Web destination     | Native destination                                     | Main parity finding                                                                                                                                             | Verification status   |
| ---------------------- | ------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| Platform Super Admin   | `/admin`            | `/admin`                                               | Native overview and receipt lookup exist; most admin tools open the responsive web console. Native primary navigation and complete native modules are absent.   | PARTIALLY IMPLEMENTED |
| Platform Support Admin | `/admin`            | `/admin`                                               | Native overview exposes support tools and read-only receipts; support cases/workflows still rely on web routes.                                                 | PARTIALLY IMPLEMENTED |
| Legacy Platform Admin  | `/admin`            | `/admin`                                               | Read-only backend mapping is tested. Web and native navigation use the restricted support subset; end-to-end route/action denial is not verified.               | PARTIALLY IMPLEMENTED |
| Agency Owner           | `/dashboard`        | `/workspace`                                           | Web dashboard and native role-filtered workspace share agency data areas; all owner financial/subscription/team actions are not parity-tested.                  | PARTIALLY IMPLEMENTED |
| Agency Admin           | `/dashboard`        | `/workspace`                                           | Workspace has a distinct primary navigation set; authorized role assignment and agency settings need live flow checks.                                          | PARTIALLY IMPLEMENTED |
| Agency Manager         | `/dashboard`        | `/workspace`                                           | Workspace has a distinct primary navigation set; lead assignment, follow-ups, reports and schedules need comparison.                                            | PARTIALLY IMPLEMENTED |
| Property Manager       | `/dashboard`        | `/workspace`                                           | Property, tenant and maintenance screens are present on native; inspections, documents, expenses, reports and scoped actions need comparison.                   | PARTIALLY IMPLEMENTED |
| Agent                  | `/dashboard`        | `/workspace`                                           | Native routes cover properties, leads and diary; camera/media upload, field/offline use, commission and communication parity are unverified.                    | PARTIALLY IMPLEMENTED |
| Landlord               | `/account/landlord` | `/profile` (portfolio screen at `/landlord-dashboard`) | Native profile links to a separate landlord portfolio screen; default destination and complete portfolio/tenant/rent/report parity are not verified.            | PARTIALLY IMPLEMENTED |
| Tenant                 | `/account/tenancy`  | `/tenancy`                                             | Both platforms expose tenancy flows; receipts, lease documents, messages, retry, payment and maintenance status need signed-in comparison.                      | PARTIALLY IMPLEMENTED |
| Buyer                  | `/account`          | `/saved`                                               | Shared marketplace and account routes exist; viewing purchase, paid directions, saves and customer settings are not validated as an end-to-end role journey.    | PARTIALLY IMPLEMENTED |
| Property Seeker        | `/account`          | `/saved`                                               | Shares the buyer/customer marketplace; role-specific rental recommendations and recently viewed parity are unverified.                                          | PARTIALLY IMPLEMENTED |
| Customer               | `/account`          | `/saved`                                               | Shared customer experience is used; internal agency/platform access is denied by role/permission tests, but full account ownership workflows are not exercised. | PARTIALLY IMPLEMENTED |

## Navigation and responsive evidence

- Agency native workspace primary navigation is role-filtered to no more than
  four workspace destinations plus **More**, for five visible destinations.
  Secondary routes are presented in the More screen. This was verified by
  source review; an authenticated native tap-through was not performed.
- The web agency bottom bar also shows up to four primary destinations and a
  More directory. The updated viewport suite checks public pages and controls;
  it does not prove signed-in role dashboard parity.
- The native platform admin screen deliberately sends many administrative
  operations to the responsive web console. This is a documented gap against
  the request for complete native platform-role dashboards.
- Landlord and marketplace roles use shared mobile profile/saved-property
  areas rather than 13 separately designed native dashboard homes.
- The responsive test matrix covers 320, 360, 375, 390, 414, 430, 768, 1024,
  1280, 1440 and 1920 CSS-pixel widths on browser profiles. Desktop-role data
  and authorization are not included because isolated role accounts are not
  available.

## Feature-level parity record

| Capability                                            | Desktop web                                 | Native mobile                                                     | Mobile web                               | Status and evidence                              |
| ----------------------------------------------------- | ------------------------------------------- | ----------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------ |
| Public property discovery, search and gallery         | Present; offline browser journeys exercised | Routes present; native journey not device-tested                  | Browser responsive journey exercised     | PARTIALLY IMPLEMENTED                            |
| Role-specific dashboard overview and metrics          | Role route families present                 | Agency and limited platform/tenant/landlord destinations present  | Same web dashboards at responsive widths | PARTIALLY IMPLEMENTED                            |
| Secondary navigation to all authorized areas          | Web sidebar and page routes present         | Agency More directory; platform tools partly link to web          | Web nav responsive                       | IMPLEMENTED BUT UNVERIFIED for role accounts     |
| Payment, receipt and refund decisions                 | Web flows and backend guards exist          | Native receipt verification exists; broader controls route to web | Browser route checks only                | PARTIALLY IMPLEMENTED; no sandbox transaction    |
| Tenant/landlord property and lease management         | Web pages present                           | Native tenancy/portfolio routes present                           | Responsive web routes                    | PARTIALLY IMPLEMENTED; no ownership-account test |
| Notifications and deep links                          | Routes/components present                   | Native notification route exists                                  | Responsive web routes                    | IMPLEMENTED BUT UNVERIFIED                       |
| Media/camera uploads, backgrounding, offline recovery | Web upload routes exist                     | Expo image picker and app lifecycle need device checks            | N/A                                      | BLOCKED pending physical/emulated Android device |

## Required next parity work

Create isolated test accounts for all 13 roles, then run the same named
business journeys in desktop web, mobile web and the installed Android release
build. Record per-screen actions, returned data, permission denials and actual
screenshots. Complete native platform staff dashboards or document approved
security/technical exceptions before claiming parity.

## 20 December 2026 current-HEAD evidence

The current web build passed responsive browser checks in desktop and mobile
profiles. That is mobile-web evidence only. Expo's Android JavaScript bundle
exported successfully (2,081 modules, 48 assets, 4.5 MB with `--no-bytecode`),
but no native Android/iOS app was installed or opened.

Current evidence does not close native navigation, safe-area, keyboard/back
handling, camera/file picker, image cache, push delivery, session restoration,
or per-role feature parity. The prior report's native platform-admin
web-console links and shared customer dashboards remain unverified against the
complete native-role requirement.
