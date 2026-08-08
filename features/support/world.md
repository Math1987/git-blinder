# Test world — fixture reference

All `.feature` files share the same fake repository and perimeters described here.

## Repository: `acme/platform`

Default branch: `main`

### File tree on `main`

```
infra/
  aws/
    a.tf
    b.tf
  docs/
    runbook.md
apps/
  landing/
    page.tsx
    styles.css
README.md
```

### Branches

| Branch | Diff tip ↔ main (merge-base) | Files touched |
|---|---|---|
| `main` | (default — always visible) | n/a |
| `infra-only` | only `infra/**` | `infra/aws/a.tf` |
| `landing-only` | only `apps/landing/**` | `apps/landing/page.tsx` |
| `mixed-work` | `infra/x.tf` + `README.md` | crosses scope boundaries |

### Notable commits (on `mixed-work`)

| Commit | Files touched | Purpose |
|---|---|---|
| `C-pure-out` | `README.md` only | entirely outside both scopes |
| `C-mixed` | `infra/aws/a.tf` + `README.md` | partial overlap with infra scope |

---

## Perimeters

### `infra`

```yaml
repo: acme/platform
tools:
  - get_file
  - list_branches
  - list_commits
  - put_file
read:
  - "infra/**"
write:
  - "infra/aws/**"
```

### `landing`

```yaml
repo: acme/platform
tools:
  - get_file
  - list_branches
  - put_file
read:
  - "apps/landing/**"
write:
  - "apps/landing/**"
```

---

## Agents

| Agent | Connection | Perimeter |
|---|---|---|
| Agent A | conn_infra | `infra` |
| Agent B | conn_landing | `landing` |

---

## Upstream behaviour

The fake GitHub upstream is deterministic. It never requires a real token or network access. Step definitions assert on:

- **visible** — the entity appears in lists or returns content
- **absent** — the entity is not returned, with the same error shape as if it did not exist
- **omitted_count** — a numeric marker on mixed results indicating how many entries were removed
- **upstream_called** / **upstream_not_called** — whether the fake upstream received the forwarded request
