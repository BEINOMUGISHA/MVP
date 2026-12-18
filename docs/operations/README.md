# Operations

How WEB INFO-NET is run: put into production, watched, protected, and undone
when it has to be.

Start with the [Working and Operations Playbook](../WORKING_AND_OPERATIONS.md)
for the end-to-end operating sequence; use the runbooks below for detailed
procedures.

| Document                                            | What it covers                                                                        |
| --------------------------------------------------- | ------------------------------------------------------------------------------------- |
| [Deployment](deployment.md)                         | The backend, the website and the application, in the order they go out.               |
| [The production checklist](production-checklist.md) | Every gate, and the fifteen acceptance tests with the evidence that settles each one. |
| [The rollback plan](rollback.md)                    | How to undo a release, how long it takes, and when it is the right call.              |
| [The backup policy](backup-policy.md)               | What is promised about the data, who owns the promise, and how to check it was kept.  |
| [The monitoring guide](monitoring.md)               | What is watched, what should wake somebody up, and what to do when it does.           |
| [The release notes](release-notes.md)               | What each release contains, and what it does not do.                                  |
| [The deployment report](deployment-report.md)       | What was done, what was proved, what is sandboxed and what is left.                   |

## The neighbours

- [The backup and recovery guide](backup-recovery.md) — the mechanics of an
  export, a verification and a restore.
- [The security review checklist](../security/review-checklist.md) — the gate
  a release has to pass.
- [The incident response guide](../security/incident-response.md) — what to
  do when something is wrong in a way that matters.
- [The troubleshooting guide](../development/troubleshooting.md) — the
  ordinary problems.
- [The architecture](../architecture/README.md) — how the platform is put
  together.
