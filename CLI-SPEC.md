# git-blinder — CLI specification

> This document describes the CLI interface, incrementally. Only features
> needed for the current gate are specified. The rest will be added as
> gates progress.

**Version** 0.1 · **Date** 2026-08-08 · **Gate** 1

---

## Principles

- One command does one thing.
- No implicit state between commands unless explicitly documented.
- Errors are clear, actionable, and written to stderr.
- The token never appears in config files or logs.

---

## Gate 1 — `serve`

The only command in gate 1. It starts the MCP server.

### Usage

```
git-blinder serve --token <GITHUB_TOKEN> [--port <PORT>]
```

### Arguments

| Flag | Required | Default | Description |
|---|---|---|---|
| `--token` | yes | — | GitHub personal access token |
| `--port` | no | `7400` | Port to listen on |

The token can also be provided via the `GITHUB_TOKEN` environment variable.
Priority: `--token` flag > `GITHUB_TOKEN` env var > error.

### Behaviour

1. If no token is provided (neither flag nor env), exit with:
   ```
   Error: a GitHub token is required.
   Use --token <TOKEN> or set GITHUB_TOKEN.
   ```

2. Start an HTTP server on `127.0.0.1:<port>`.

3. Print to stdout:
   ```
   git-blinder is running on http://127.0.0.1:7400
   ```

4. Expose a root endpoint `GET /mcp` returning server status:
   ```json
   {
     "name": "git-blinder-mcp",
     "status": "running",
     "perimeters": []
   }
   ```
   In gate 1, the perimeters list is always empty (no perimeter commands yet).

5. Expose the MCP protocol on `POST /mcp`:
   - `tools/list` returns all tools that git-blinder knows how to handle
     (the built-in tool catalogue, not filtered by any perimeter).
   - `tools/call` is not functional yet in gate 1.

6. `Ctrl-C` shuts the server down cleanly.

### Tools catalogue (gate 1)

The following tools are declared by git-blinder. In gate 1 they appear
in `tools/list` but calls to them are not yet wired to GitHub.

| Tool | Verb | Description |
|---|---|---|
| `get_file` | read | Get the contents of a file |
| `put_file` | write | Create or update a file |
| `list_branches` | read | List branches of a repository |
| `list_commits` | read | List commits on a branch |
| `compare` | read | Compare two branches (diff file list) |

---

## Future gates (not yet specified)

- `perimeter create` / `show` / `list` / `grant` / `revoke` / `delete`
- `serve` with `--config` for perimeters
- `connect` (print agent connection instructions)
- `check` (test a path against a perimeter)
- `auth set` / `status` / `clear` (if token management grows beyond a flag)
