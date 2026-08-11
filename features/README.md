# Behavioral tests

Gherkin scenarios that describe what an agent **perceives and can do** through git-blinder-mcp — never the implementation details.

## Reading the features

| File | Contract area |
|---|---|
| `cli/01_serve.feature` | CLI: serve with token, root endpoint, list tools |
| `cli/02_perimeter.feature` | CLI: perimeter create / list / show |
| `cli/03_perimeter_mcp.feature` | CLI: `/mcp/<id>` binding, scoped tools/list |
| `cli/04_branches.feature` | CLI: list repository branches |
| `cli/05_repos.feature` | CLI: list repositories visible to the token |
| `cli/06_perimeter_branches.feature` | CLI: perimeter branch allowlist add/list/remove |
| `cli/07_mcp_branch_binding.feature` | MCP: `/mcp/<id>[/<branch>]` binding, forced ref |
| `cli/08_commit_history.feature` | CLI: filtered `perimeter commits list|show` (+ MCP tools) |
| `support/01_api_perimeters.feature` | Internal REST `/api/perimeters` (harness) |
| `01_tools.feature` | Tool visibility per perimeter |
| `02_paths.feature` | Path-scoped read / write |
| `03_branches.feature` | Branch visibility (approach C) |
| `04_history.feature` | Commit / PR filtering, opaque markers |
| `05_writes.feature` | Write enforcement, all-or-nothing |
| `06_concurrency.feature` | Parallel agents, zero cross-leak |

## Fixture

All scenarios share a single fake repository (`acme/platform`) with two perimeters (`infra`, `landing`). The full description lives in [`support/world.md`](./support/world.md).

## Running

Runner and step definitions are not yet wired. The `.feature` files are the contract; wiring comes when the stack is chosen.

Tags:
- `@core` — blocks release
- `@concurrency` — may run slower; tests parallel sessions
