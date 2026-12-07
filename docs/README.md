# Documentation

Extended notes for WEB INFO-NET. The primary documents live at the repository
root and are the ones to read first.

| Document                                         | Purpose                             |
| ------------------------------------------------ | ----------------------------------- |
| [../README.md](../README.md)                     | Project overview, setup, commands   |
| [../ARCHITECTURE.md](../ARCHITECTURE.md)         | System design and key decisions     |
| [../DATABASE.md](../DATABASE.md)                 | Every table, index and relationship |
| [../SECURITY.md](../SECURITY.md)                 | Security model, tenancy rules, gaps |
| [../DEVELOPMENT_PLAN.md](../DEVELOPMENT_PLAN.md) | Roadmap and working agreements      |
| [design-system.md](./design-system.md)           | Brand, design tokens and components |

## Folders

| Folder                            | Contents                                                                              |
| --------------------------------- | ------------------------------------------------------------------------------------- |
| [`architecture/`](./architecture) | Data flow, decision records, integration patterns, the AI assistants                  |
| [`database/`](./database)         | Schema conventions, query patterns, migration notes                                   |
| [`development/`](./development)   | Local setup, day-to-day commands, troubleshooting                                     |
| [`operations/`](./operations)     | Deployment, the production checklist, rollback, backups, monitoring and release notes |
| [`security/`](./security)         | The security audit, review checklists and incident response                           |
| [`api/`](./api)                   | Convex function reference                                                             |

## Conventions

- Every document links to the source of truth in the repository rather than
  duplicating it.
- If code and documentation disagree, the code is wrong — fix the
  documentation in the same pull request.
- Architecture decisions that are hard to reverse are recorded as
  decision records in [`architecture/decisions.md`](./architecture/decisions.md).
