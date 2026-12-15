# Role dashboard analytics

Analytics should answer a role's next useful question and use authorized source records. The same aggregate must never be relabeled across roles or mix platform revenue with pass-through funds.

| Dashboard | Useful analytics | Current source / status |
|---|---|---|
| Platform super-admin | user, agency, listing and verification totals; revenue by source; paid subscriptions; payment/refund/reconciliation status; trends | `/admin`, `/admin/analytics`, `/admin/revenue`; existing platform queries and reports |
| Platform support-admin | open investigation queues, failed/pending payments, verification/report status and aging; no configuration or approval controls | Shares `/admin` overview and gets read-limited navigation; dedicated support queue aging analytics remains a gap |
| Legacy platform-admin | Same analytics and authority as super-admin | Alias resolves to `/admin` |
| Agency owner | portfolio, occupancy, inquiries, viewings, conversion, collected rent, expenses, subscription usage, commissions | `/dashboard`, agency widgets and financial/report pages |
| Agency admin | operational health, listing moderation queue, team, leads, viewings and reports within granted permissions | Existing shared agency overview and permission-filtered routes |
| Agency manager | team activity, leads, viewings, follow-ups and listing performance within assigned scope | Shared dashboard and team reports; scope enforcement remains backend-owned |
| Property manager | assigned property occupancy, lease expiry, arrears, maintenance aging and approved expenses | Existing rental/maintenance/report queries and pages; compose a role-first summary view |
| Agent | own assigned listings, open enquiries, viewings, conversion, follow-ups and commission | `/dashboard` agent workspace; backed by user-scoped `agentWorkspace` query |
| Landlord | owned property count, occupied count/rate, per-property rent and reported income | `/landlord`; now displays occupancy rate plus actual `portfolio:myPortfolio` values |
| Tenant | own tenancy count, rent outstanding, arrears, late periods and lease dates | `/tenant`; now shows balances from `rent:myRentSummary` and tenancy data from `tenants:myTenancy` |
| Buyer | saved properties, upcoming/completed viewings, pass status, recent search activity | Customer account pages exist; a unified buyer dashboard/summary is still needed |
| Property-seeker | saved searches, new matching inventory, viewing activity and pass status | Marketplace, saved and viewing pages exist; an insight summary needs saved-search event data |
| Customer | open enquiries, upcoming viewings, viewing-pass balance/expiry and payment status | Existing individual account pages; unified customer home is still needed |

Web and mobile should show the same figures for the same role. Use server queries for authoritative totals; avoid client-derived counts when pagination could omit records. Show period, currency and timestamp for finance. Empty states should say when there is no linked data. Avoid charts when there is not enough time-series data to support them. Consumer activity summaries are useful, but do not call them business analytics.

Current implementation changes: landlord occupancy rate and tenant aggregate arrears/outstanding tiles added from existing backend results. Other rows identify existing coverage and remaining role-specific work; no mock metrics are introduced.
