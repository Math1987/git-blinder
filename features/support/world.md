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

### Branches (exist on GitHub fixture)

| Branch | Notable content vs `main` |
|---|---|
| `main` | default |
| `infra-only` | `infra/aws/a.tf` → content with `infra_only` |
| `landing-only` | `apps/landing/page.tsx` override |
| `mixed-work` | `infra/aws/a.tf` + `README.md` overrides |

Branches are **not** auto-visible to agents. The operator allowlists them on a perimeter; the orchestrator binds one via `/mcp/<id>/<branch>`.

### Notable commits (on `mixed-work`)

| Commit | Files touched | Purpose |
|---|---|---|
| `c-pure-out` | `apps/landing/page.tsx` only | entirely outside infra `read` |
| `c-mixed` | `infra/aws/a.tf` + `README.md` | mixed — infra sees one file + `omitted_count` |
| `c-infra` | `infra/aws/b.tf` | fully in infra scope |

---

## Perimeters (typical)

### `infra`

```yaml
repo: acme/platform
tools:
  - get_tree
  - get_file
  - get_files
  - push_files
  - list_commits
  - get_commit
read:
  - "infra/**"
write:
  - "infra/aws/**"
# branches allowlist starts as [main]; operator may add infra-only, mixed-work, …
```

Agent surface never includes `list_branches` or `compare`, even if granted.

### `landing`

```yaml
repo: acme/platform
tools:
  - get_tree
  - get_file
  - get_files
  - push_files
  - list_commits
read:
  - "apps/landing/**"
write:
  - "apps/landing/**"
```

---

## Agents / connections

| Agent | MCP URL | Perimeter | Bound branch |
|---|---|---|---|
| Agent A | `/mcp/infra` or `/mcp/infra/<branch>` | `infra` | from URL |
| Agent B | `/mcp/landing` | `landing` | `main` (default) |

---

## Upstream behaviour

The fake GitHub upstream is deterministic. It never requires a real token or network access. Step definitions assert on:

- **visible / listed** — entity appears in lists or returns content
- **absent / not found** — same error shape as nonexistent
- **omitted_count** — opaque marker on mixed commit file lists
- **upstream_called** / **upstream_not_called** — whether the fake upstream received the forwarded request
