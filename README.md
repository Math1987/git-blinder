<p align="center">
  <img src="docs/assets/gitblinder-logo.png" width="128" alt="GitBlinder horse-head logo wearing a blinder">
</p>

<h1 align="center">GitBlinder</h1>

<p align="center">
  <strong>Give each coding agent only the part of GitHub it is responsible for.</strong><br>
  A local MCP gateway for task-scoped tools, paths, writes, and Git visibility.
</p>

<p align="center"><em>Early alpha · local-first · open source</em></p>

![A racehorse wearing blinders leads a pack of horses without them](docs/assets/gitblinder-hero.jpg)

> Prompts tell agents to stay in their lane. GitBlinder removes the other lanes.

GitBlinder keeps your GitHub token outside the agent and exposes a separate,
enforced MCP perimeter for each responsibility. An agent connected to one
perimeter can only discover the repository, tools, paths, and branches that
belong to its job.

Out-of-scope reads look absent. Out-of-scope writes never reach GitHub.

## Why I built this

I started GitBlinder after launching a crowd of coding agents on a project
built with **spec-driven development (SDD)**.

At first, parallelism felt like a superpower. Then the repository and the
agents' contexts grew:

- agents became increasingly amnesiac as their context filled up;
- they stepped on each other and overwrote work owned by another role;
- implementation agents changed tests, or made them green without a real
  implementation behind them;
- every new agent received far more repository context and GitHub authority
  than its task required.

The problem was not only prompting. Every agent could still see and touch
everything. Their responsibilities were conventions, not boundaries.

GitBlinder applies the same idea as the **single-responsibility principle** to
agent access: define one responsibility, carve out the smallest useful part of
the repository, and bind one agent connection to it.

The agent becomes a narrow specialist. It cannot wander into another domain
because that domain does not exist in its GitHub view.

## The hypothesis

GitBlinder is an experiment in structurally focused agents. Enforced, disjoint
perimeters should make it possible to:

| Goal | Mechanism |
|---|---|
| Preserve focus | Keep irrelevant files, branches, and tools out of the agent's context |
| Prevent collisions | Give concurrent agents non-overlapping write perimeters |
| Protect test integrity | Let an implementer read tests without being able to rewrite them |
| Build specialization | Keep one agent inside one stable domain of the codebase |
| Reduce latency and cost | Return less repository data and spend fewer tokens rediscovering context |

These are hypotheses to measure, not benchmark claims. The companion
[`gitblinder-sdd-lab`](https://github.com/Math1987/gitblinder-sdd-lab)
provides a small, reproducible workload for comparing prompt-only roles with
enforced ones.

## A concrete SDD workflow

Imagine one repository with a specification, its tests, and its implementation:

```text
specs/**  ──►  test/**  ──►  src/**
   ▲              ▲             ▲
 reviewer      test author   implementer
 read-only     writes tests   writes source
```

The corresponding perimeters can be declared in YAML:

```yaml
perimeters:
  spec-reviewer:
    repo: Math1987/gitblinder-sdd-lab
    tools: [get_tree, get_file, get_files]
    read:
      - "specs/**"
    write: []

  test-author:
    repo: Math1987/gitblinder-sdd-lab
    tools: [get_tree, get_file, get_files, push_files]
    read:
      - "specs/**"
      - "test/**"
      - "package.json"
    write:
      - "test/**"

  implementer:
    repo: Math1987/gitblinder-sdd-lab
    tools: [get_tree, get_file, get_files, push_files]
    read:
      - "specs/**"
      - "test/**"
      - "src/**"
      - "package.json"
    write:
      - "src/**"
```

This creates three distinct MCP views:

```text
http://127.0.0.1:7400/mcp/spec-reviewer
http://127.0.0.1:7400/mcp/test-author
http://127.0.0.1:7400/mcp/implementer
```

The test author cannot inspect the implementation. The implementer can read
the fixed tests but cannot weaken them. With non-overlapping write globs, the
two writing agents cannot overwrite one another.

## How a perimeter works

```text
                         ┌─ /mcp/spec-reviewer ─ specs/** (read-only)
GitHub token ─ GitBlinder├─ /mcp/test-author ─── specs/** + test/**
                         └─ /mcp/implementer ─── specs/** + test/** + src/**
                                      │
                                      └──────────────► GitHub
```

One local GitBlinder process owns the credential. Each named MCP endpoint is
bound to one perimeter and revalidates every call before it reaches GitHub.

A perimeter controls:

- **repository** — the agent cannot redirect a call to another repository;
- **tools** — tools outside its allowlist do not appear in `tools/list`;
- **read paths** — trees, files, and results are filtered through `read` globs;
- **write paths** — every path in a mutation must match `write`, or the entire
  mutation is rejected;
- **Git visibility** — the default branch remains an anchor; other branches are
  visible only when their changes intersect the readable perimeter.

`read` and `write` are independent. Reading a file does not imply permission to
change it, and writing a path does not automatically reveal its current
contents.

## Design principles

### Absence for reads, explicit refusal for writes

An out-of-scope file or branch looks like it does not exist. This avoids
turning the gateway into an oracle for hidden repository structure.

An out-of-scope write returns a clear error, so the agent does not continue
under the false belief that a change succeeded.

### All-or-nothing mutations

`push_files` creates an atomic multi-file commit. If one requested path falls
outside the write perimeter, nothing is forwarded to GitHub.

### One connection, one responsibility

An agent does not select or switch its perimeter during a tool call. Its MCP
URL establishes the binding.

### Explicit ownership

GitBlinder does not infer architecture or automatically resolve overlapping
responsibilities. To isolate concurrent agents, define deliberate,
non-overlapping write globs that follow the boundaries of your system.

## Quick start

### Requirements

- Node.js 20 or newer
- A GitHub personal access token

Use a dedicated, least-privilege token. The token remains the maximum authority
of the GitBlinder process; perimeters can only narrow it.

### Install from source

```bash
npm install
npm link
cp config.example.yaml config.yaml
```

Edit `config.yaml`, then start the local gateway:

```bash
GITHUB_TOKEN=github_pat_xxxxx git-blinder serve --config config.yaml
```

```text
Authenticated as your-github-user
git-blinder is running on http://127.0.0.1:7400
```

Connect an agent to a **scoped endpoint**, never the unfiltered root endpoint:

```bash
claude mcp add git-blinder-implementer \
  --transport streamable-http \
  http://127.0.0.1:7400/mcp/implementer
```

Cursor configuration:

```json
{
  "mcpServers": {
    "git-blinder-implementer": {
      "url": "http://127.0.0.1:7400/mcp/implementer"
    }
  }
}
```

> **Alpha warning:** `/mcp` currently exposes the unfiltered tool surface for
> operator and development use. Agents should connect only to `/mcp/<id>`.

Perimeters can also be managed while the server is running:

```bash
git-blinder perimeter create infra \
  --repo acme/platform \
  --read 'infra/**' \
  --write 'infra/aws/**' \
  --tools get_tree,get_file,get_files,push_files,list_branches

git-blinder perimeter list
git-blinder perimeter show infra
git-blinder perimeter delete infra
```

## What works today

GitBlinder is an early alpha under active development. The current
implementation includes:

- local GitHub token validation and a streamable HTTP MCP server;
- YAML-defined and runtime-managed perimeters;
- one scoped `/mcp/<id>` endpoint per perimeter;
- repository binding and per-perimeter tool filtering;
- strict path normalization and independent `read` / `write` enforcement;
- filtered trees, bulk file reads, comparisons, and atomic multi-file writes;
- default-branch anchoring and path-intersecting branch visibility;
- seven GitHub tools: `get_tree`, `get_file`, `get_files`, `push_files`,
  `list_branches`, `list_commits`, and `compare`.

Commit-history filtering, the complete concurrency contract, packaging, and
security hardening are still in progress. See [`SPEC.md`](SPEC.md) for the
target model and [`features/`](features/) for executable behavior contracts.

## Security boundary

GitBlinder is a GitHub capability gateway, not an operating-system sandbox.
Its guarantees assume that an agent:

- reaches GitHub only through its scoped `/mcp/<id>` endpoint;
- cannot read the GitHub token from the environment or process;
- does not also receive an unrestricted local clone, shell, or alternative
  GitHub credential that bypasses the gateway.

Bind the server to localhost, use a least-privilege upstream token, and give
each agent only its named MCP endpoint.

## Development

```bash
# Run from source
npx tsx src/cli/index.ts serve --config config.yaml

# Unit, integration, and E2E tests
npm test

# Behavioral contracts
npm run test:features

# One feature file
npm run test:features -- features/cli/03_perimeter_mcp.feature
```

The test suite uses a deterministic mock GitHub upstream; no real repository is
needed for perimeter and filtering tests.

## Documentation

- [`SPEC.md`](SPEC.md) — product and security model
- [`CLI-SPEC.md`](CLI-SPEC.md) — incremental CLI contract
- [`config.example.yaml`](config.example.yaml) — example perimeter configuration
- [`features/`](features/) — Gherkin behavior contracts
- [`gitblinder-sdd-lab`](https://github.com/Math1987/gitblinder-sdd-lab) — reproducible SDD workload

## License

MIT
