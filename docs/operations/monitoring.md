# The monitoring guide

What is watched, what should wake somebody up, and what to do when it does.

The platform holds people's identity documents, their money and their address.
It is watched accordingly: there is more here about money and access than
there is about how the pages look.

---

## 1. The four things to watch

| What                | Watched by                 | Where              |
| ------------------- | -------------------------- | ------------------ |
| **Is it up?**       | An uptime monitor          | `/api/health`      |
| **Is it erroring?** | Sentry                     | sentry.io          |
| **Is it fast?**     | Vercel Analytics           | Vercel → Analytics |
| **Is it correct?**  | The platform's own screens | The admin console  |

The first three are automatic. The fourth is the one that needs a person,
and it is the one that catches the problems that never throw an error — a
payment that was credited twice, an agency that can see another agency's
records, a subscription that did not stop.

---

## 2. The health endpoint

```bash
curl https://webinfo-net.ug/api/health
```

```json
{
  "status": "ok",
  "release": "a1b2c3d4e5f6...",
  "backend": { "configured": true, "reachable": true },
  "checkedAt": "2026-12-06T16:22:41.038Z"
}
```

| The answer         | What it means                                 | What to do            |
| ------------------ | --------------------------------------------- | --------------------- |
| `status: ok`       | The site is up and the backend answered       | Nothing               |
| `status: degraded` | The site is up and the backend did not answer | Section 4             |
| No answer at all   | The site is not serving                       | Roll back the website |

The endpoint never describes the configuration. The payment gateway's mode,
which providers are live, what the deployment's environment holds — none of
that is public information, and a health endpoint is the last place that
would leak it.

**The uptime monitor should check it every minute, from two places.** Two
places is the minimum: a monitor in one region tells you the site is down
there, and a monitor in a second tells you whether it is down everywhere or
just somewhere.

---

## 3. The error monitoring

### The setup

Sentry reports from three places, and they are worth telling apart:

| Reporter    | What it catches                                             | Where it comes from         |
| ----------- | ----------------------------------------------------------- | --------------------------- |
| The browser | An error while a page is being read                         | `instrumentation-client.ts` |
| The server  | An error in a server component, a route handler, middleware | `instrumentation.ts`        |
| The edge    | An error in an edge function                                | `sentry.edge.config.ts`     |

Every report is scrubbed before it leaves: names, email addresses, phone
numbers, addresses, coordinates, session tokens, one-time codes, card numbers
and bank account numbers are removed. What is kept is the stack trace, the
release and the route. The scrubbing is in
`apps/web/src/lib/monitoring/scrub.ts`.

**A report that contains personal data is an incident**, not a tidiness
issue — it means data the platform promised to hold has reached a third
party. See `docs/security/incident-response.md`.

### What should wake somebody up

| Alert                               | Threshold                          | Why                                   |
| ----------------------------------- | ---------------------------------- | ------------------------------------- |
| **New issue in production**         | Any                                | A new error is new information        |
| **Error rate**                      | Above 2% of requests for 5 minutes | People are being shown failures       |
| **A payment error**                 | Any, ever                          | Money is involved                     |
| **An authentication error**         | Above 1% for 5 minutes             | Something is being probed             |
| **A tenant-boundary error**         | Any, ever                          | A boundary may have been crossed      |
| **A report carrying personal data** | Any, ever                          | A promise has been broken             |
| **A slow transaction**              | Above 3 seconds, p95               | The platform is too slow to be useful |

### The rules for an alert

- **An alert that nobody acts on is worse than no alert.** Every alert above
  has a named action in section 6. An alert without one gets deleted.
- **A payment alert is never muted.** It may be noisy. It is never noisy
  enough to be worth missing.
- **A tenant-boundary error is never muted**, for the same reason, and
  because the consequence is a person's data in another person's hands.

---

## 4. When the backend is not answering

The site is up but the backend is not. The site falls back to its
development fixtures and says so on every page that shows data — which is
honest, and which means a visitor sees demonstration data rather than
nothing. That fallback is a deliberate safety net, not a silent failure.

| Check                       | Command                                    | What it means                                    |
| --------------------------- | ------------------------------------------ | ------------------------------------------------ |
| The deployment is reachable | `curl https://<name>.convex.cloud/version` | It answers → the deployment is alive             |
| The functions are healthy   | `npx convex insights`                      | It shows the slow or failing functions           |
| The deployment is current   | `npx convex function-spec`                 | The functions match the commit that was deployed |
| The logs say why            | `npx convex logs`                          | The error is usually in there                    |

### The usual causes, in the order they happen

1. **The deployment was rolled back and the schema was not.** The old code
   does not fit the new schema. This is the one that takes longest to
   diagnose, because the functions deploy cleanly and then fail at runtime.
2. **The environment was changed without the functions being redeployed.**
   A variable the functions read at request time has changed.
3. **The provider is rate-limiting.** The maps key, the payment provider, the
   email provider. The platform's own functions are fine; the calls they
   make are not.
4. **The deployment is fine and the network is not.** A regional problem. The
   uptime monitor's second location tells you this.

---

## 5. The performance watch

### The budgets

The pages are held to budgets, and the budgets are in
`apps/web/e2e/performance-budgets.json`:

| Page        | Time to the first byte | The content | The load | The weight |
| ----------- | ---------------------- | ----------- | -------- | ---------- |
| `/`         | 2s                     | 4s          | 6s       | 3 MB       |
| `/listings` | 2s                     | 4s          | 6s       | 3 MB       |
| A property  | 2s                     | 4s          | 6s       | 4 MB       |

These are the numbers the browser tests enforce on every run. They are
measured on their own, one worker at a time, against a production build: a
budget measured while other tests are competing for the same cores is a
measurement of the machine. In production, the numbers to watch are the web
vitals in Vercel Analytics:

| Vital                     | Good        | Watch     | Bad        |
| ------------------------- | ----------- | --------- | ---------- |
| Largest Contentful Paint  | Under 2.5s  | 2.5–4s    | Over 4s    |
| Interaction to Next Paint | Under 200ms | 200–500ms | Over 500ms |
| Cumulative Layout Shift   | Under 0.1   | 0.1–0.25  | Over 0.25  |

**Cumulative Layout Shift is the one to watch on this site.** The pages are
built from a design system with images that have declared sizes, and a layout
that shifts is a layout that costs a sale.

### The weight of the pages

The browser tests also check that the home page pulls in no third-party
script. That check exists because the cost of a third-party script is not
only its weight — it is that a third party now holds a record of who visited.

---

## 6. The business watch

The errors tell you when something is broken. They do not tell you when
something is wrong but working. The admin console does that, and it is the
place to look every morning.

| What to look at                  | Where                     | The worry sign                                        |
| -------------------------------- | ------------------------- | ----------------------------------------------------- |
| Payments taken but not credited  | The finance screens       | A transaction with no credits against it              |
| Credits issued twice             | The reconciliation report | A settlement that does not match the transaction      |
| Subscriptions past their period  | The subscription screens  | One still on write access                             |
| Agencies with no activity        | The agency screens        | Nothing — an agency with no activity is not a problem |
| An agency reading another's data | The audit trail           | Any cross-agency access, ever                         |
| The sweeps not running           | The cron log              | A 500, or a sweep that is not in the response         |

### The reconciliation

The platform's books are the `paymentTransactions`; the providers' books are
the `paymentSettlements`. The comparison is arithmetic over two lists, and it
answers one question: **did the platform take the money the provider says it
took?**

Four kinds of disagreement, and each of them means something different:

| The disagreement                                     | What it means                                             |
| ---------------------------------------------------- | --------------------------------------------------------- |
| The platform has a transaction the provider does not | The platform thinks it took money that was never taken    |
| The provider has a transaction the platform does not | Money was taken and never recorded — the worst one        |
| The amounts differ                                   | A partial settlement, a fee taken, or a currency mismatch |
| The references differ                                | A booking went to the wrong transaction                   |

**A settlement that does not reconcile is not a rounding error.** It is either
a bug or a problem with the provider, and both need a person.

### The sweeps

These are the things that have to be _asked for_ rather than happening on
their own:

| The sweep                              | What it does                      | What happens if it does not run                                |
| -------------------------------------- | --------------------------------- | -------------------------------------------------------------- |
| `viewings:runViewingReminders`         | Tells a customer about a viewing  | Nobody is reminded; the viewing happens or it does not         |
| `viewingPayments:expireUnpaidViewings` | Gives back a slot nobody paid for | The agent's time stays held by a booking that is not happening |
| `subscriptions:sweep`                  | Issues the renewal invoice        | Nobody is billed automatically                                 |
| `passWallet:expireEntitlements`        | Settles an expired entitlement    | The ledger drifts; the balance is stale                        |
| `leases:expireLeases`                  | Marks a lease as ended            | The tenancy looks current when it is not                       |
| `automation:runDueWorkflows`           | Runs the agency's workflows       | The agency's queue does not move                               |

**The gates are derived from the dates at the moment of the request**, so a
subscription past its period is read-only and an expired pass cannot be
used, whether or not a sweep has run. The sweeps are housekeeping — they
keep the ledger tidy, they bill people and they send reminders — and not
having them run is a problem, but not a leak.

**How the sweeps are run today.** The `production` Vercel cron calls
`/api/cron/sweeps` once a day at 06:00 UTC — the project is on a plan that
allows one run a day — and the route runs all six sweeps in turn. The
backend authenticates the job with the deployment's `SWEEP_SECRET`, so a
caller that cannot produce it is refused; the route itself is closed by
`CRON_SECRET`.

**Every sweep is closed in the backend, not only at the route.** A Convex
function is a public HTTP endpoint, so a sweep that took no secret could be
called by anyone who knew the deployment's address. Each one now checks
`SWEEP_SECRET` inside its own handler, and refuses before it writes
anything.

Each sweep is reported separately in the response, so a failure is visible
rather than silent, and one sweep failing does not stop the others:

```json
{
  "ok": true,
  "ranAt": "2026-12-08T06:00:04.118Z",
  "sweeps": {
    "reminders": { "ok": true, "detail": { "sent": 3, "considered": 5 } },
    "unpaidViewings": {
      "ok": true,
      "detail": { "released": 1, "considered": 2 }
    },
    "subscriptions": {
      "ok": true,
      "detail": { "expired": 0, "applied": 1, "invoiced": 2 }
    },
    "entitlements": { "ok": true, "detail": { "expired": 4 } },
    "leases": { "ok": true, "detail": { "expired": 1 } },
    "workflows": { "ok": true, "detail": [] }
  }
}
```

A `500` means at least one sweep failed. The `failures` array names which.

---

## 7. The daily and weekly look

### Every morning, five minutes

1. `/api/health` — is it up?
2. The error monitoring — anything new since yesterday?
3. The reconciliation — does the money agree?
4. The admin console — anything that looks wrong?
5. The Vercel cron log — did the sweep run, and did every part of it report
   `ok: true`?

### Every week, an hour

- The error monitoring trends: what is new, and what keeps happening?
- The web vitals: which page is slow, and did it get slower?
- The reconciliation, over the week rather than the day.
- The audit trail: any access that crossed a boundary, any unusual pattern.
- The backup: did it run, did it verify, has it been copied off-site?
- The security checklist: `docs/security/review-checklist.md`.

---

## 8. What is not monitored yet

These are honest gaps. Each one is a thing that would be worth having.

| The gap                                | What it means                                                                  | What it needs                                                                       |
| -------------------------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| No uptime monitor is configured        | Nobody is told when the site is down                                           | An external monitor — UptimeRobot, Pingdom, Better Stack — pointed at `/api/health` |
| No alert route                         | An alert has nowhere to go                                                     | A channel somebody actually reads                                                   |
| The sweep runs only once a day         | A slot held by a payment that never settled stays held longer than it needs to | A Vercel plan that allows a tighter schedule                                        |
| No log aggregation                     | The logs are read one at a time                                                | A place the logs go that can be searched                                            |
| No database metrics                    | A slow query is found by a customer, not by a monitor                          | Convex Insights, read on a schedule                                                 |
| No backup alert                        | A failed backup is a silent failure                                            | An alert on the backup workflow                                                     |
| The application has no crash reporting | A crash on a phone is a support ticket                                         | Sentry for React Native, or an equivalent                                           |

The sweeps are scheduled now, so what is left is how often they run and what
happens when one of them fails. Two things are worth being precise about:

**A sweep that fails does not make the platform unsafe.** The subscription
gate and the pass-expiry gate are both derived from the dates at the moment of
the request, so a customer cannot use a lapsed subscription or an expired
pass even if the sweep has not run. What is lost is the automatic billing, the
reminders and the tidy ledger.

**A sweep that is not running is silent.** The route answers `503` when the
secrets are missing, so a deployment that was never configured says so rather
than pretending. But a route that is never called leaves no trace at all —
which is why the morning look below includes the cron log.

---

## 9. When an alert fires

| The alert                  | The first thing                             | Then                                                           |
| -------------------------- | ------------------------------------------- | -------------------------------------------------------------- |
| The site is down           | `curl /api/health`                          | Roll back the website if the last release is the cause         |
| The backend is unreachable | `npx convex insights` and `npx convex logs` | Roll back the backend if the release changed the functions     |
| Errors are spiking         | Sentry — the issue, the release, the trend  | Roll back the website; the release tag says which              |
| A payment error            | The reconciliation                          | Switch the gateway to `live` mode; find out how much was taken |
| An authentication error    | The audit trail and the failed attempts     | Look for a probe; the boundary is the thing to check           |
| A tenant-boundary error    | The audit trail — who, what, when           | **Stop.** This is a security incident                          |
| A slow page                | The web vitals, by route and by release     | Compare against the previous release                           |
| A failed backup            | Nothing is broken yet                       | Take another export now, and find out why the schedule failed  |

The full procedures are in [the rollback plan](rollback.md) and
`docs/security/incident-response.md`.

---

## 10. The status page

What the outside world is told:

- **What is broken**, in plain words, and when it started.
- **What they should do instead**, if there is anything to do instead.
- **When the last update was**, and it is updated even when there is nothing
  new — a silent status page is worse than no status page.

What the outside world is not told: which vendor is at fault, what the
attack was, or anything that helps somebody trying to exploit the platform.
