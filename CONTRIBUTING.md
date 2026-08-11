# Contributing to GitBlinder

GitBlinder is an early experiment in giving coding agents less context and
less authority by construction. Contributions are welcome across security,
policy design, developer experience, testing, documentation, and agent
orchestration.

The project is intentionally spec-driven. A contribution is complete when its
behavior, implementation, tests, and documentation agree.

## Before you start

Small fixes can go directly to a pull request. For a new tool, protocol change,
security-boundary change, or large feature, open an issue first so the behavior
and threat model can be agreed before implementation.

Useful project references:

- [`SPEC.md`](SPEC.md) — product model, security semantics, and active decisions
- [`CLI-SPEC.md`](CLI-SPEC.md) — operator CLI and endpoint contract
- [`features/`](features/) — executable Gherkin behavior contracts
- [`config.example.yaml`](config.example.yaml) — perimeter configuration example

## Security invariants

These properties define GitBlinder. A contribution must not weaken them:

1. The agent never receives the GitHub token or operator credential.
2. Repository and branch are fixed by the MCP connection, not selected by tool
   arguments.
3. Out-of-scope reads look absent; they do not reveal that hidden content
   exists.
4. Out-of-scope writes fail explicitly and never reach GitHub.
5. Multi-path writes are all-or-nothing.
6. Tool visibility is deny-by-default. A new tool is not exposed until its
   inputs can be bounded and its outputs can be filtered.
7. Hidden paths must not appear in errors, logs, counters, history, or metadata.
8. Perimeter agents never receive branch-discovery tools such as
   `list_branches` or `compare`.
9. `/mcp/root` is an operator/debug surface, never an agent endpoint.
10. An agent must not be able to widen its perimeter through another local
    credential, a full repository mount, or unrestricted network access in an
    official example.

Security-sensitive changes should include negative tests: prove both that the
request is refused and that the upstream GitHub API was not called.

## Development setup

Requirements:

- Node.js 20 or newer
- npm

Install dependencies:

```bash
npm install
```

Run the automated checks:

```bash
# Unit, integration, and end-to-end tests
npm test

# All currently supported behavior contracts
npm run test:features

# The remaining intentionally excluded scenarios
npm run test:features:wip
```

The tests use a deterministic mock GitHub upstream. They must not require a
real repository or send a developer's `GITHUB_TOKEN` to GitHub.

Run one feature while iterating:

```bash
npm run test:features -- features/cli/03_perimeter_mcp.feature
```

Run the CLI from source:

```bash
npm run dev -- --help
```

## Spec-driven workflow

For behavior changes, work in this order:

1. Describe the user-visible behavior and security consequences.
2. Update `SPEC.md` or `CLI-SPEC.md` when the public contract changes.
3. Add or update the relevant Gherkin scenario.
4. Implement the smallest change that satisfies the scenario.
5. Add focused unit or integration coverage for edge cases.
6. Update the README and examples when users will observe the change.

Do not make a feature pass by weakening an assertion, broadening a perimeter,
or replacing a real check with a stub. A deliberately unfinished scenario may
use `@wip`, but the reason must be documented in [`features/README.md`](features/README.md).

## Contribution areas

The list below is a direction, not a promise of a fixed implementation. Items
marked **design first** need an issue and an agreed threat model before code.

### Path exclusions and policy validation

Support explicit exclusions such as:

```yaml
read:
  - "src/**"
  - "!src/secrets/**"
  - "!src/generated/**"
```

The same semantics must apply to single-file reads, trees, archives, writes,
commit lists, commit details, and opaque counters. In particular, GitHub
`path=` prefixes may be used as a performance prefilter, but must not replace
the complete positive and negative glob policy.

Related ideas:

- `git-blinder config validate`
- warnings for ineffective or contradictory patterns
- a preview of the effective visible and writable paths
- tests for exclusions combined with multiple positive globs

### Local administration dashboard — design first

Build a local interface for operators who should not need to manipulate the
REST API directly. A useful first version could provide:

- repository and branch selection
- a repository tree with read, write, and exclude controls
- tool-grant checkboxes
- perimeter creation, inspection, deletion, and branch allowlists
- overlap warnings between agent write perimeters
- an exact preview of what an agent can see and change
- copyable MCP URLs and client configuration
- connected-session status and privacy-preserving audit events

The dashboard must not put the GitHub PAT in browser storage, JavaScript, URLs,
or logs. The current operator API uses the process token as its Bearer secret,
so a browser UI needs a safer operator-session design or a server-side proxy
before it can be considered secure.

Keep the dashboard local-first. It must preserve the distinction between the
operator surface, `/mcp/root`, and agent perimeter endpoints.

### Secure Docker and Claude Code orchestration — design first

Provide a reproducible environment that can start one GitBlinder gateway and
multiple bounded Claude Code agents with a single command.

An official example should guarantee that:

- only the GitBlinder service receives the GitHub token
- agent containers do not mount the complete repository
- each agent receives only its own MCP endpoint
- one agent cannot call another agent's endpoint or `/mcp/root`
- network egress is restricted so GitHub cannot be reached around GitBlinder
- workspaces and container lifecycles are isolated and easy to clean up

A shared Docker network alone is not sufficient isolation. Possible designs
include per-agent proxies, separate networks, opaque endpoint credentials, or
short-lived session secrets.

### Complete the Git write harness

The default feature suite currently passes without pending scenarios. Two
additional scenarios remain tagged `@wip` because the mock does not yet model
the complete Git data write flow:

- successful `push_files` on the connection-bound branch
- no cross-leak after a concurrent agent write

The work includes mock support for refs, blobs, trees, commits, and atomic ref
updates, followed by removal of the two `@wip` tags.

### Stronger MCP endpoint security — design first

Perimeter MCP URLs are currently capabilities with guessable perimeter ids.
Potential improvements include:

- per-session or per-perimeter credentials
- opaque endpoint URLs
- `Host` and `Origin` validation
- making `/mcp/root` opt-in
- rotation and revocation of agent connections
- rate limits and request-size limits

Changes here must remain compatible with real MCP clients and must not expose
the operator or GitHub credential to agents.

### Policy inspection and overlap detection

An operator should be able to detect a dangerous configuration before agents
start. A policy inspector could report:

- overlapping write globs between perimeters
- one role able to modify both tests and implementation
- unexpectedly broad reads such as `**`
- write tools granted to a perimeter with no writable paths
- nonexistent branches or repositories
- exclusions that have no effect

Prefer deterministic explanations over opaque risk scores.

### Persistence and lifecycle

Runtime-created perimeters and branch allowlists currently live in memory.
Contributions may explore:

- atomic local persistence
- import and export
- schema versioning and migrations
- safe configuration reloads
- cleanup of expired sessions and temporary resources

### Observability without leakage

Operators need enough information to debug decisions without learning hidden
content through logs. Useful events include perimeter id, tool name, decision,
duration, and counts computed from the visible subset.

Never log tokens, file contents, hidden path names, raw authorization headers,
or rejected secret-bearing arguments.

### Future integrations

Longer-term contributions may include filtered pull-request tools, a stdio
spawner, client-configuration generators, or additional Git providers. These
should reuse the existing core decision model rather than bypass it.

## Good first contributions

Good starting points include:

- documentation and examples
- clearer CLI errors and help text
- focused tests for an already implemented rule
- config validation diagnostics
- accessibility and keyboard-navigation proposals for the dashboard
- fixture improvements that do not weaken isolation assertions

If an issue is ambiguous, ask for a concrete acceptance scenario before
starting implementation.

## Pull request checklist

Before requesting review, check that:

- the change has one clear responsibility
- the relevant spec and Gherkin contract agree
- `npm test` passes
- `npm run test:features` passes
- new security behavior includes refusal and no-upstream-call coverage
- user-facing commands and examples are updated
- no token, local config, generated archive, or unrelated file is included
- existing tests were not weakened or silently skipped

In the pull request, explain the behavior change, its security impact, and how
it was verified.

## npm release process

Package releases are maintainer-only. Both the npm package and the canonical
repository are named `git-blinder`.

Before publishing:

1. Start from a clean checkout of the release commit.
2. Update the version with `npm version` and review both `package.json` and
   `package-lock.json`.
3. Run `npm run release:check` and inspect the file list printed by
   `npm pack --dry-run`.
4. Run `npm pack --pack-destination <temporary-directory>`, install that
   tarball in a temporary prefix, and exercise `git-blinder --version`,
   `git-blinder --help`, and `git-blinder tools`.
5. Push the release commit, then publish a GitHub Release whose tag is exactly
   `v<package version>`. The `publish.yml` workflow performs the npm publish.

Never place an npm token in the repository, `.npmrc`, examples, or workflow
files. Releases use npm trusted publishing from a GitHub-hosted Actions runner.
The workflow has `id-token: write`, and `repository.url` exactly matches the
canonical GitHub repository.

After the first interactive publication, configure the package's trusted
publisher on npmjs.com with these exact values:

- provider: GitHub Actions
- organization or user: `Math1987`
- repository: `git-blinder`
- workflow filename: `publish.yml`
- allowed action: `npm publish`

After verifying the first OIDC release, disable token-based package publishing
and revoke any npm automation token that is no longer needed.

Until that workflow is configured, a maintainer can perform the first release
interactively with an npm account protected by two-factor authentication:

```bash
npm whoami
npm publish --access public
```

Published name/version pairs cannot be reused. Do not publish a test version
under `latest`; use a prerelease version and an explicit tag when validation on
the public registry is necessary.

## Reporting security issues

Do not publish exploit details in a public issue. Use GitHub's private security
reporting when it is available. If no private channel is visible, open a
minimal issue asking the maintainers for one without including sensitive
details.
