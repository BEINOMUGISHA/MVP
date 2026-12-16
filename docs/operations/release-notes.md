# Release notes

## 0.1.0 — the first release

**Status:** prepared for production. Not yet released — the deployment steps in
[the deployment guide](deployment.md) have to be run with real credentials
first.

---

### What this release is

A property marketplace for Uganda, with a management workspace for the
agencies that sell and let property, and a tenancy area for the people who
rent it.

The arrangement the business runs on is simple and is stated on the site
before anybody is asked to pay: **searching and looking at photographs are
free, and a viewing costs a pass.** A visitor can find a house in Kampala and
look at every photograph of it without ever signing in.

---

### For the people looking for a place

- **Search without an account.** By district, by price, by type, and by what
  the home actually offers. The map shows where each property is. Pressing
  "Search" works from the very first click, even before the page has
  finished loading.
- **Every photograph, free.** Full galleries, no watermark, no account, no
  charge.
- **Compare properties** side by side, and see the ones that are similar to
  the one you are looking at.
- **Buy a viewing pass and book a viewing.** One pass covers several
  properties. A reminder goes out before the viewing, and the address and
  the directions are released once the viewing is confirmed — to you, and
  only to you.
- **Follow a tenancy.** Rent, invoices and arrears in one place, and only
  your own.

### For the agencies

- **The property workspace.** The properties your agency has been given, the
  landlords behind them, the leases, the customers and the money.
- **Commissions**, calculated on the agreed base with the agreed deductions.
- **The team**, and the workflows that run when a new lead comes in.
- **A tenancy boundary that is real.** Another agency cannot read your
  records by guessing an identifier, by changing a request, or by being
  signed in. It is enforced by the backend, not by hiding a button.

### For the landlords

- **Your properties**, and the records you are entitled to, and nothing else.

### For the platform staff

- **The administration area.** The queues, the analytics, the agencies, the
  users, the moderation, the finance and the oversight.
- **The audit trail**, written by the platform rather than by the people it
  watches, and not editable.

---

### The money

A viewing pass is bought through one of four gateways: MTN Mobile Money,
Airtel Money, a bank transfer, or a card. The platform's books are the
transactions; the providers' books are the settlements; the reconciliation
compares the two and says whether the money that was taken is the money that
arrived.

**A verified payment issues credits exactly once.** The same payment
reference, presented twice, issues the credits once.

**A cancelled viewing releases its reserved credit** — if the cancellation is
eligible. An ineligible cancellation does not.

---

### The build

| Part            | What it is                                        | Deployed to                          |
| --------------- | ------------------------------------------------- | ------------------------------------ |
| The backend     | Convex functions, a schema and the business rules | A Convex production deployment       |
| The website     | Next.js 16, React 19, Tailwind v4                 | Vercel, at `webinfo-net.ug`          |
| The application | Expo SDK 58, React Native                         | The Google Play and Apple App stores |

The website and the application talk to the same backend. The website's
address is `webinfo-net.ug`, with a certificate that renews itself.

---

### What is in the box

- **855 automated tests** in 167 suites — the business rules, the money, the
  permissions and the boundaries, plus the scrubber that decides what leaves
  the server in an error report.
- **48 browser tests** — the public search, the public photographs, the
  layouts on three screen widths, and the performance budgets. They run
  against a production build with no backend attached, so they are
  deterministic and need nothing from the network.
- **A scheduled sweep.** One cron runs the whole platform sweep: the viewing
  reminders, the slots held by payments that never settled, the subscriptions
  that have lapsed, the renewal invoices, the viewing passes that have run out
  of time, the leases that have ended, and the agencies' own workflows.
- **The published legal documents** — the privacy policy and the terms of
  service, at the addresses the store listings name.
- **A monitoring setup** — an uptime endpoint, error reports with the
  personal data scrubbed out of them, and the web vitals.
- **A verified daily export** retained for 30 days as a GitHub Actions artifact.
  A scratch restore drill and an off-site copy are still outstanding.
- **A rollback plan**, written before it was needed.
- **The documentation** — the architecture, the database, the security model,
  the payment gateways and the operations.

---

### What this release does not do

These are the honest limitations. They are not bugs; they are things that are
not built yet, and the ones that matter are listed first.

| It does not do                             | Why it matters                                                                                                                                                                                               | Where to look                                   |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| **Take real money**                        | No payment provider has credentials yet, so every gateway answers in its sandbox. No real money moves, and every sandbox payment is labelled as one, everywhere it appears, including in the reconciliation. | `docs/architecture/payments-provider-status.md` |
| **Watch itself**                           | No uptime monitor is configured and no alert route exists. The endpoints are there and ready; somebody has to point a monitor at them.                                                                       | `docs/operations/monitoring.md` §8              |
| **Crash-report the application**           | A crash on a phone is a support ticket.                                                                                                                                                                      | `docs/operations/monitoring.md` §8              |
| **Store photographs outside the platform** | The bucket credentials are not set, so the photographs are served from the deployment's own file storage.                                                                                                    | `tools/deploy/convex.production.env.example`    |
| **Send email**                             | The email provider's key is not set, so the notifications are written to the platform's own outbox.                                                                                                          | `docs/architecture/integrations.md`             |
| **Translate**                              | The platform is English only, though the district names and the currency are Ugandan.                                                                                                                        | —                                               |

---

### Before the next release

- [ ] Real payment credentials, and the first real money through the system.
- [ ] An uptime monitor, and an alert route somebody reads.
- [ ] Crash reporting for the application.
- [ ] The store screenshots, captured from the application itself.
- [ ] A tighter sweep schedule, on a Vercel plan that allows it — a viewing
      whose payment never settled holds the agent's slot until the next sweep.
