#!/usr/bin/env node

import { startServer } from '../server/http.js';
import { TOOLS } from '../core/tools-table.js';
import { loadConfig } from '../config/load.js';
import { runPerimeterCommand } from './perimeter.js';
import { runBranchesCommand } from './branches.js';
import { runReposCommand } from './repos.js';
import { VERSION } from '../version.js';

const HELP = `
git-blinder v${VERSION}
Blinders for GitHub agents — one MCP, many perimeters.

USAGE
  git-blinder <command> [options]

COMMANDS
  serve                 Start the MCP server
  tools                 List available tools
  perimeter create      Create a perimeter on a running server
  perimeter list        List perimeters on a running server
  perimeter show        Show one perimeter's configuration
  perimeter delete      Delete a perimeter and unbind /mcp/<id>
  perimeter branch      List/add/remove allowed branches on a perimeter
  perimeter commits     List/show filtered commits on a perimeter
  branches list         List branches of a GitHub repository
  repos list            List repositories visible to the token

OPTIONS (serve)
  --token <TOKEN>    GitHub personal access token (or set GITHUB_TOKEN)
  --port <PORT>      Port to listen on (default: 7400)
  --config <PATH>    Path to config YAML (default: config.yaml)

OPTIONS (perimeter / branches / repos)
  --token <TOKEN>    Ops Bearer token (same as serve; or set GITHUB_TOKEN)
  --url <URL>        Server URL (default: http://127.0.0.1:7400)
  --repo <owner/repo>
  --read <glob>
  --write <glob>
  --tools <a,b,c>    Optional tool subset (comma-separated)

GLOBAL OPTIONS
  --help, -h         Show this help message
  --version, -v      Show version

EXAMPLES
  git-blinder serve --token ghp_xxxxx
  git-blinder branches list --repo acme/platform
  git-blinder repos list
  git-blinder perimeter create infra --repo acme/platform --read 'infra/**' --write 'infra/aws/**'
  git-blinder perimeter list
  git-blinder perimeter show infra
  git-blinder tools

ENDPOINTS (when running)
  GET  /mcp                Server status + perimeters list (no tools)
  POST /mcp                405 — tools are not on /mcp
  GET  /mcp/root           Ops unfiltered MCP status
  POST /mcp/root           MCP protocol (unfiltered, all tools) — ops only
  GET  /mcp/<id>           Perimeter status (bound to default branch)
  POST /mcp/<id>           MCP protocol (scoped, default branch)
  GET  /mcp/<id>/<branch>  Perimeter status (bound branch, allowlisted)
  POST /mcp/<id>/<branch>  MCP protocol (scoped, forced branch)
  /api/*                   Requires Authorization: Bearer <ops-token>
  GET  /api/perimeters     List perimeters
  POST /api/perimeters      Create a perimeter (id "root" is reserved)
  GET  /api/perimeters/:id/commits         Filtered commit list
  GET  /api/perimeters/:id/commits/:sha    Filtered commit details
  GET  /api/repos/:owner/:repo/branches   List repository branches
  GET  /api/repos                         List repositories for the token

DOCS
  Spec:     SPEC.md
  CLI spec: CLI-SPEC.md
  Tests:    features/
`.trim();

function parseArgs(argv: string[]): { token?: string; port: number; config: string } {
  let token: string | undefined;
  let port = 7400;
  let config = 'config.yaml';

  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--token' && argv[i + 1]) {
      token = argv[++i];
    } else if (argv[i] === '--port' && argv[i + 1]) {
      port = parseInt(argv[++i], 10);
    } else if (argv[i] === '--config' && argv[i + 1]) {
      config = argv[++i];
    }
  }

  if (!token) {
    token = process.env.GITHUB_TOKEN;
  }

  return { token, port, config };
}

const args = process.argv.slice(2);
const command = args[0];

if (args.includes('--help') || args.includes('-h') || !command) {
  console.log(HELP);
  process.exit(0);
}

if (args.includes('--version') || args.includes('-v')) {
  console.log(VERSION);
  process.exit(0);
}

if (command === 'tools') {
  console.log('Available tools:\n');
  for (const tool of TOOLS) {
    console.log(`  ${tool.name.padEnd(16)} [${tool.verb}]   ${tool.description}`);
  }
  console.log(`\n${TOOLS.length} tools total.`);
  process.exit(0);
}

if (command === 'perimeter') {
  await runPerimeterCommand(args.slice(1));
  process.exit(0);
}

if (command === 'branches') {
  await runBranchesCommand(args.slice(1));
  process.exit(0);
}

if (command === 'repos') {
  await runReposCommand(args.slice(1));
  process.exit(0);
}

if (command !== 'serve') {
  console.error(`Unknown command: ${command}`);
  console.error('Run git-blinder --help for usage.');
  process.exit(1);
}

const { token, port, config } = parseArgs(args.slice(1));

if (!token) {
  console.error('Error: a GitHub token is required.\nUse --token <TOKEN> or set GITHUB_TOKEN.');
  process.exit(1);
}

const { perimeters } = loadConfig(config);
startServer(token, port, perimeters);
