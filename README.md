# git-blinder-mcp

Blinders for GitHub agents — one MCP, many perimeters.

Un MCP local sur un token GitHub. Plusieurs périmètres. Plusieurs agents en parallèle. Chacun ne voit que sa fenêtre — outils, chemins, et branches qui intersectent son `read` (plus la branche par défaut), avec contenu toujours path-filtré.

## Quick start

### Prerequisites

- Node.js >= 20
- A GitHub personal access token

### Install from source

```bash
git clone <repo-url>
cd git-blinder-mcp
npm install
npm link
```

`npm link` registers the `git-blinder` command globally. It points to the source, so any code change is immediately available without rebuilding.

### Run

```bash
git-blinder serve --token ghp_xxxxx
```

Or with an environment variable:

```bash
export GITHUB_TOKEN=ghp_xxxxx
git-blinder serve
```

Output:

```
git-blinder is running on http://127.0.0.1:7400
```

### Options

| Flag | Default | Description |
|---|---|---|
| `--token` | — | GitHub personal access token (required unless `GITHUB_TOKEN` is set) |
| `--port` | `7400` | Port to listen on |

### Verify

```bash
# Health / status
curl http://127.0.0.1:7400/mcp

# List available tools (MCP protocol)
curl -X POST http://127.0.0.1:7400/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

### Connect an agent

Claude Code:

```bash
claude mcp add git-blinder \
  --transport streamable-http \
  http://127.0.0.1:7400/mcp
```

Cursor (settings JSON):

```json
{
  "mcpServers": {
    "git-blinder": {
      "url": "http://127.0.0.1:7400/mcp"
    }
  }
}
```

## Development

```bash
# Run from source (no link needed)
npx tsx src/cli/index.ts serve --token ghp_xxxxx

# Run unit + E2E tests (vitest)
npm test

# Run only E2E tests
npm run test:e2e

# Run behavioral tests (Cucumber)
npm run test:features

# Run a specific feature file or directory
npm run test:features -- features/cli/01_serve.feature
npm run test:features -- features/cli/

# Run only @wip scenarios
npm run test:features:wip
```

## Docs

- [`SPEC.md`](./SPEC.md) — product specification
- [`CLI-SPEC.md`](./CLI-SPEC.md) — CLI specification (incremental)
- [`features/`](./features/) — behavioral tests (Gherkin)

## License

MIT
