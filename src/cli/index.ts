import { startServer } from '../server/http.js';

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

if (command !== 'serve') {
  console.error(`Unknown command: ${command ?? '(none)'}`);
  console.error('Usage: git-blinder serve --token <GITHUB_TOKEN> [--port <PORT>]');
  process.exit(1);
}

const { token, port } = parseArgs(args.slice(1));

if (!token) {
  console.error('Error: a GitHub token is required.\nUse --token <TOKEN> or set GITHUB_TOKEN.');
  process.exit(1);
}

startServer(port);
