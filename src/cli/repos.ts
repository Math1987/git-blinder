import { api, DEFAULT_URL, resolveOpsToken } from './http.js';

function usage(): never {
  console.error(`Usage:
  git-blinder repos list [--url <url>] [--token <TOKEN>]`);
  process.exit(1);
}

function parseFlags(argv: string[]): Record<string, string> {
  const flags: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i]?.startsWith('--') && argv[i + 1]) {
      flags[argv[i].slice(2)] = argv[++i];
    }
  }
  return flags;
}

export async function runReposCommand(argv: string[]): Promise<void> {
  const sub = argv[0];
  if (!sub || sub === '--help' || sub === '-h') usage();

  const flags = parseFlags(argv.slice(1));
  const url = flags.url ?? DEFAULT_URL;
  const token = resolveOpsToken(flags);

  if (sub !== 'list') {
    console.error(`Unknown repos command: ${sub}`);
    usage();
  }

  const { status, body } = await api(url, '/api/repos', token);

  if (status >= 400) {
    console.error(`Error: ${body.error ?? 'failed to list repositories'}`);
    process.exit(1);
  }

  const repos = body.repos ?? [];
  if (repos.length === 0) {
    console.log('No repositories visible to this token.');
    return;
  }

  console.log(`Repositories (${repos.length}):\n`);
  for (const r of repos) {
    const vis = r.private ? 'private' : 'public';
    console.log(`  ${r.full_name}`);
    console.log(`    default: ${r.default_branch}  (${vis})`);
    console.log('');
  }
}
