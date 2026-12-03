# Incident response

What to do when something goes wrong. Adapt the specifics to your hosting
provider, but keep the order of steps.

---

## Severity

| Level        | Meaning                                    | Response                            |
| ------------ | ------------------------------------------ | ----------------------------------- |
| **Critical** | Data exposure, credential leak, data loss  | Immediate — stop the bleeding first |
| **High**     | Authentication bypass, cross-tenant access | Same hour                           |
| **Medium**   | A feature is broken or degraded            | Same day                            |
| **Low**      | Cosmetic, minor data quality issue         | Next sprint                         |

---

## 1. Contain

Before investigating, stop the bleeding.

| Incident                 | First action                                                            |
| ------------------------ | ----------------------------------------------------------------------- |
| Leaked credential        | Rotate it, then remove the leak                                         |
| Cross-tenant data access | Disable the affected function; deploy a fix that denies access          |
| Publicly exposed secret  | Rotate immediately — assume it was read                                 |
| Corrupt data             | Stop writes to the affected table                                       |
| Compromised account      | Suspend it (`users.isSuspended = true`) — this takes effect immediately |

Suspending an account is the fastest way to stop an active abuse, because
`requireUser` rejects suspended users before any business logic runs.

---

## 2. Preserve evidence

Before changing anything:

```bash
git log --oneline -20
git rev-parse HEAD
```

Keep:

- The exact deployment that was live.
- The Convex deployment name.
- Relevant function output.
- The `auditLogs` rows for the time window — these record who did what.

Do **not** delete or edit audit rows. They are the immutable record.

---

## 3. Assess

Answer these before deciding on a fix:

1. **What is the impact?** Which data, how many records, which agencies?
2. **When did it start?** Correlate with the last deployment.
3. **How did it happen?** Missing permission check, unvalidated input, a
   misconfigured header, a dependency issue?
4. **Is it still happening?** If yes, containment comes before analysis.

---

## 4. Fix

- Fix the root cause, not the symptom. A missing `requireAgencyAccess` is the
  bug; blocking one listing ID is not the fix.
- Add a test that reproduces the issue.
- Add the missing check to the review checklist in
  [`review-checklist.md`](./review-checklist.md) if the gap was a process gap.

---

## 5. Recover

- Deploy the fix.
- Verify the affected data: is it correct now? Does anything need repairing?
- Re-enable anything disabled during containment.
- Ask the affected agencies whether they need notification. For a data
  exposure, assume the answer is yes.

---

## 6. Review

Write a short post-incident note:

1. What happened.
2. What the impact was.
3. What made it possible.
4. What was changed to prevent a repeat.

Blame-free. The question is how the system allowed it, not who was on duty.

---

## Credential rotation

If a secret may have leaked, rotate it before investigating further:

| Secret                  | Rotation                                           |
| ----------------------- | -------------------------------------------------- |
| `CONVEX_DEPLOYMENT_KEY` | `npx convex dev` re-issues it; redeploy afterwards |
| Auth provider secret    | Rotate in the provider dashboard, then redeploy    |
| Payment gateway key     | Rotate in the gateway dashboard, then redeploy     |
| Storage credentials     | Rotate, then update the deployment environment     |

After rotating, confirm the old value no longer works.

---

## Standing rules

1. **Never debug on production data.** Reproduce with synthetic records.
2. **Never patch data by hand without a script.** Write the repair as a
   reproducible script, run it, and keep it.
3. **Never delete audit rows.** They are the record of what happened.
4. **Assume a leaked secret was used.** Rotate and check access logs.
5. **Preserve the ability to roll back.** A revert is often faster than a hotfix.
