import { startServer } from '../server/http.js';
import { TOOLS } from '../core/tools-table.js';

const VERSION = '0.0.1';

const HELP = `
git-blinder v${VERSION}
Blinders for GitHub agents — one MCP, many perimeters.

USAGE
  git-blinder <command> [options]

COMMANDS
  serve    Start the MCP server
  tools    List available tools

OPTIONS (serve)
  --token <TOKEN>   GitHub personal access token (or set GITHUB_TOKEN)
  --port <PORT>     Port to listen on (default: 7400)

GLOBAL OPTIONS
  --help, -h        Show this help message
  --version, -v     Show version

EXAMPLES
  git-blinder serve --token ghp_xxxxx
  git-blinder tools
  GITHUB_TOKEN=ghp_xxxxx git-blinder serve
  git-blinder serve --token ghp_xxxxx --port 8000

ENDPOINTS (when running)
  GET  /mcp         Server status (health check)
  POST /mcp         MCP protocol (tools/list, tools/call)

DOCS
  Spec:     SPEC.md
  CLI spec: CLI-SPEC.md
  Tests:    features/
`.trim();

function parseArgs(argv: string[]): { token?: string; port: number } {
  let token: string | undefined;
  let port = 7400;

  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--token' && argv[i + 1]) {
      token = argv[++i];
    } else if (argv[i] === '--port' && argv[i + 1]) {
      port = parseInt(argv[++i], 10);
    }
  }

  if (!token) {
    token = process.env.GITHUB_TOKEN;
  }

  return { token, port };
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

if (command !== 'serve') {
  console.error(`Unknown command: ${command}`);
  console.error('Run git-blinder --help for usage.');
  process.exit(1);
}

const { token, port } = parseArgs(args.slice(1));

if (!token) {
  console.error('Error: a GitHub token is required.\nUse --token <TOKEN> or set GITHUB_TOKEN.');
  process.exit(1);
}

startServer(token, port);
