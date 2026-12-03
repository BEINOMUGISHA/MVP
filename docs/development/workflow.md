# Development workflow

---

## Branches

| Prefix     | Purpose                       | Example                    |
| ---------- | ----------------------------- | -------------------------- |
| `feature/` | New capability                | `feature/agency-dashboard` |
| `fix/`     | Bug fix                       | `fix/rent-period-filter`   |
| `chore/`   | Tooling, dependencies, config | `chore/bump-turborepo`     |
| `docs/`    | Documentation only            | `docs/architecture-review` |
| `release/` | Release preparation           | `release/0.2.0`            |

`main` always builds. Feature branches are short-lived — a few days — and are
rebased onto `main` regularly rather than merged once at the end.

---

## Commits

[Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<scope>): <subject>

<optional body>

<optional footer>
```

| Type       | Use for                           |
| ---------- | --------------------------------- |
| `feat`     | A new capability                  |
| `fix`      | A bug fix                         |
| `refactor` | A change with no behaviour change |
| `perf`     | A performance improvement         |
| `docs`     | Documentation only                |
| `test`     | Adding or fixing tests            |
| `build`    | Build system, dependencies        |
| `chore`    | Everything else                   |

Scope by area: `feat(web):`, `feat(mobile):`, `feat(convex):`,
`fix(validation):`, `chore(turbo):`.

**Examples**

```
feat(convex): add agency listing pagination

feat(mobile): add saved-searches filter chips

fix(validation): reject non-UGX phone numbers on sign-up

docs: record the decision to pin Tailwind 3 on mobile
```

---

## Pull requests

A pull request should answer three questions:

1. **What changed** — the user-visible or system-visible effect.
2. **Why** — the problem it solves.
3. **How it was verified** — what you ran or what you checked.

Keep pull requests focused. A refactor and a feature in one pull request are
hard to review and hard to revert.

### Before you open it

```bash
pnpm typecheck
pnpm lint
pnpm format:check
pnpm build
```

All four must pass. CI runs the same commands, so a local pass is a genuine
signal.

---

## Review checklist

Reviewers should check:

- [ ] The change does what it says, and only that.
- [ ] New inputs are validated by a shared Zod schema.
- [ ] New mutations call `requireUser` and check permissions.
- [ ] Agency-scoped queries filter on `agencyId` from the resource.
- [ ] No secret is committed.
- [ ] No business logic was left in a React component.
- [ ] No hard-coded colour, radius or spacing was introduced.
- [ ] Documentation was updated if a public contract changed.

---

## Adding a dependency

```bash
pnpm add <package> --filter @webinfo-net/web
pnpm add -D <package> --filter @webinfo-net/web
```

Before adding anything:

1. **Is it already in the workspace?** A shared package is the better home for
   code used by both apps.
2. **Is the maintenance cost acceptable?** Every dependency is a supply-chain
   surface and a future upgrade.
3. **Does it support the installed versions?** Check the peer ranges — React
   Native and Tailwind are the usual sticking points.

Record the version in `package.json` exactly, with no `^` or `~`, so the
lockfile and the manifest agree.
