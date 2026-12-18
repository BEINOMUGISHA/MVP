# Working and Operations Playbook

This playbook explains how to work in the repository and how to operate the deployed services. It is an entry point: the linked runbooks contain the detailed procedures for sensitive or high-impact operations.

## Working in the project

### Start a development session

From the repository root:

```powershell
pnpm install
pnpm convex:dev
```

Keep Convex running in its own terminal. In separate terminals start the clients:

```powershell
pnpm dev:web
pnpm dev:mobile
```

Use the local environment templates and put each value in the service that owns it. The Convex URL is public client configuration; admin keys, signing secrets and provider credentials are server-side secrets. Read [local setup](development/local-setup.md) and [environment variables](ENVIRONMENT.md) before adding or changing values.

### Make a change

1. Identify which app, backend modules or shared packages own the behavior.
2. Put shared domain rules, types, validation and tokens in their corresponding workspace package.
3. Enforce authorization and tenant scoping in Convex even if the client hides unauthorized actions.
4. Add or update focused tests for behavior changes; document public contracts and operational impacts.
5. Run the relevant checks from the root:

   ```powershell
   pnpm typecheck
   pnpm lint
   pnpm format:check
   pnpm test
   pnpm build
   ```

6. For web UI changes, run `pnpm test:e2e`; for performance-sensitive changes, run `pnpm test:performance` separately.
7. For native mobile changes, run the mobile typecheck/export and a signed EAS build; install the artifact on a physical device before marking device behavior as verified.
8. Record exactly what passed, failed, or could not be run in the PR description.

### Branches, commits and review

Use a focused branch and Conventional Commit subject, for example `fix(mobile): resolve release bundling`. Keep generated output, local `.env` files, EAS keystores and customer data out of Git. Before pushing, inspect:

```powershell
git status --short
git diff --check
git diff
```

See [the full contribution workflow](development/workflow.md) for review expectations and dependency policy.

## Operating the environments

### Development and preview

- Use Convex development deployments and synthetic data for implementation work.
- Keep local web and mobile environment files out of source control.
- Use EAS `development` or `preview` profiles for development and tester distribution. Do not publish a preview OTA update to production users.
- Use the seed utility only on a disposable/development deployment. Its replace mode can delete seeded records; never use it against customer data.

### Production change sequence

Production changes are three distinct releases: backend, website and mobile app. Coordinate the versions and public URLs before releasing.

1. Review the code, tests, security checklist and data migration implications.
2. Confirm production secrets and environment names without printing secret values.
3. Deploy Convex backend functions and confirm the deployed URL and health.
4. Deploy the website with that exact production Convex URL; check `/api/health` and the public domain.
5. Build the intended Android/iOS artifact against production. APK is for internal install/testing; Play Store release uses an AAB.
6. Install and smoke-test the artifact on a device, including sign-in, data access and any payment/viewing path in scope.
7. Review monitoring, backup evidence, owner/on-call coverage and rollback options before announcing release.

Detailed steps: [deployment runbook](operations/deployment.md), [production checklist](operations/production-checklist.md), and [mobile build/OTA guide](../apps/mobile/BUILD_RELEASE.md).

### Payment operations

Do not treat a successful sandbox flow as a live payment integration. Confirm the intended `PAYMENT_GATEWAY_MODE`, provider credentials, callback verification, reconciliation and refund path before any provider is enabled for real payments. Never switch a provider to live until its real sandbox has been tested end to end. The [payment provider status](architecture/payments-provider-status.md) is a dated snapshot; verify actual deployment configuration before action.

### Backups and recovery

Automated backup configuration is not proof of a usable backup. Confirm the most recent export is green, verify its manifest/checksum, and schedule restore drills. Production recovery must restore both application code/configuration and data; payment provider state and secrets require separate recovery sources.

Use [backup policy](operations/backup-policy.md) for ownership/retention and [backup recovery](operations/backup-recovery.md) for commands and verification. Do not perform a restore against production without an approved recovery plan and a verified target.

### Monitoring and incident response

Monitor the web health endpoint, application/backend errors, latency, payment reconciliation, access-control signals, scheduled jobs and backup workflow. A green health endpoint does not prove payment correctness or data isolation. Follow the incident runbook if there is suspected data exposure, credential leak, unauthorized access, payment inconsistency or data loss.

- [Monitoring guide](operations/monitoring.md)
- [Incident response](security/incident-response.md)
- [Rollback procedures](operations/rollback.md)

During an incident, contain the impact, preserve logs/audit evidence, determine whether backend/web/mobile/data is affected, then roll back or deploy a narrow correction. Never erase audit evidence or debug by mutating production data manually.

### Release readiness

The readiness report dated 2026-12-18 marked production **NO-GO** while signed app distribution, staged journeys, provider verification, OTA/device validation, load, restore drills and monitoring remained unverified. The EAS workspace build hook and Babel dependency fix were added later; update the release reports only after new evidence exists.

Use [current release evidence](audits/PRODUCTION_READINESS_REPORT.md), [known blockers](audits/KNOWN_ISSUES_AND_BLOCKERS.md), and the [project guide](PROJECT_GUIDE.md). A test pass or build upload is not the same as a finished, installed, verified release.
