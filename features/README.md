# Behavioral tests

Gherkin scenarios that describe what an agent **perceives and can do** through git-blinder-mcp — never the implementation details.

## Reading the features

### CLI / wired (`features/cli/`, `features/support/`)

Executable contracts driven by the CLI and in-process server. These track the implemented design.

| File | Contract area |
|---|---|
| `cli/01_serve.feature` | serve with token, root endpoint, list tools |
| `cli/02_perimeter.feature` | perimeter create / list / show / id validation |
| `cli/03_perimeter_mcp.feature` | `/mcp/<id>` binding, scoped tools/list |
| `cli/04_branches.feature` | operator `branches list` |
| `cli/05_repos.feature` | operator `repos list` |
| `cli/06_perimeter_branches.feature` | perimeter branch allowlist |
| `cli/07_mcp_branch_binding.feature` | `/mcp/<id>/<branch>` + forced ref |
| `cli/08_commit_history.feature` | filtered `perimeter commits list\|show` |
| `support/01_api_perimeters.feature` | internal REST `/api/perimeters` |

### Agent contracts (`features/0*.feature`) — aspirational / `@wip`

Same final design, phrased from the agent’s point of view. Steps are stubbed pending full agent harness wiring.

| File | Contract area |
|---|---|
| `01_tools.feature` | tool grants; branch tools never exposed |
| `02_paths.feature` | path-scoped read / write on bound branch |
| `03_branches.feature` | URL branch binding; no agent branch discovery |
| `04_history.feature` | filtered `list_commits` / `get_commit` |
| `05_writes.feature` | `push_files` enforcement, all-or-nothing |
| `06_concurrency.feature` | parallel agents, zero cross-leak |

## Fixture

All scenarios share the fake repository `acme/platform`. See [`support/world.md`](./support/world.md).

## Running

```bash
npm run test:features                 # all features (CLI green, agent @wip pending)
npm run test:features -- features/cli/
```

Tags:
- `@core` — blocks release when wired
- `@concurrency` — may run slower; parallel sessions
- `@wip` — not yet implemented at the agent-harness layer
- `@support` — internal API harness
