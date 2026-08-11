import { api, DEFAULT_URL, resolveOpsToken } from './http.js';

function usage(): never {
  console.error(`Usage:
  git-blinder branches list --repo <owner/repo> [--url <url>] [--token <TOKEN>]`);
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

export async function runBranchesCommand(argv: string[]): Promise<void> {
  const sub = argv[0];
  if (!sub || sub === '--help' || sub === '-h') usage();

  const rest = argv.slice(1);
  const flags = parseFlags(rest);
  const url = flags.url ?? DEFAULT_URL;
  const token = resolveOpsToken(flags);

  if (sub !== 'list') {
    console.error(`Unknown branches command: ${sub}`);
    usage();
  }

  if (!flags.repo || !flags.repo.includes('/')) {
    console.error('Error: --repo <owner/repo> is required.');
    process.exit(1);
  }

  const [owner, repo] = flags.repo.split('/');
  const { status, body } = await api(url, `/api/repos/${owner}/${repo}/branches`, token);

  if (status === 404) {
    console.error(`Error: ${body.error ?? 'repository not found'}`);
    process.exit(1);
  }
  if (status >= 400) {
    console.error(`Error: ${body.error ?? 'failed to list branches'}`);
    process.exit(1);
  }

  console.log(`Repository: ${owner}/${repo}`);
  console.log(`Default branch: ${body.default_branch}`);
  console.log('Branches:\n');
  for (const b of body.branches ?? []) {
    const mark = b.name === body.default_branch ? ' (default)' : '';
    console.log(`  ${b.name}${mark}`);
  }
}
