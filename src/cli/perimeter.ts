const DEFAULT_URL = 'http://127.0.0.1:7400';

function usage(): never {
  console.error(`Usage:
  git-blinder perimeter create <id> --repo <owner/repo> --read <glob> [--write <glob>] [--tools <a,b,c>] [--url <url>]
  git-blinder perimeter list [--url <url>]
  git-blinder perimeter show <id> [--url <url>]
  git-blinder perimeter delete <id> [--url <url>]`);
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

function parseTools(raw?: string): string[] | undefined {
  if (!raw) return undefined;
  const tools = raw.split(',').map((t) => t.trim()).filter(Boolean);
  return tools.length > 0 ? tools : undefined;
}

async function api(url: string, path: string, init?: RequestInit): Promise<{ status: number; body: any }> {
  const res = await fetch(`${url.replace(/\/$/, '')}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const text = await res.text();
  let body: any;
  try {
    body = text ? JSON.parse(text) : undefined;
  } catch {
    body = { error: text };
  }
  return { status: res.status, body };
}

export async function runPerimeterCommand(argv: string[]): Promise<void> {
  const sub = argv[0];
  if (!sub || sub === '--help' || sub === '-h') usage();

  const rest = argv.slice(1);
  const flags = parseFlags(rest);
  const url = flags.url ?? DEFAULT_URL;
  const positional = rest.filter((a, i, arr) => !(a.startsWith('--') || arr[i - 1]?.startsWith('--')));

  if (sub === 'create') {
    const id = positional[0];
    if (!id || !flags.repo || !flags.read) usage();

    const tools = parseTools(flags.tools);
    const { status, body } = await api(url, '/api/perimeters', {
      method: 'POST',
      body: JSON.stringify({
        id,
        repo: flags.repo,
        read: [flags.read],
        write: flags.write ? [flags.write] : [],
        ...(tools ? { tools } : {}),
      }),
    });

    if (status === 409) {
      console.error(`Error: ${body.error ?? 'already exists'}`);
      process.exit(1);
    }
    if (status >= 400) {
      console.error(`Error: ${body.error ?? 'failed to create perimeter'}`);
      process.exit(1);
    }

    console.log(`Created perimeter "${body.id}" on ${body.repo}`);
    console.log(`  read:  ${body.read.join(', ') || '(none)'}`);
    console.log(`  write: ${body.write.join(', ') || '(none)'}`);
    if (body.tools) {
      console.log(`  tools: ${body.tools.join(', ')}`);
    }
    return;
  }

  if (sub === 'list') {
    const { status, body } = await api(url, '/api/perimeters');
    if (status >= 400) {
      console.error(`Error: ${body.error ?? 'failed to list perimeters'}`);
      process.exit(1);
    }

    const perimeters = body.perimeters ?? [];
    if (perimeters.length === 0) {
      console.log('No perimeters defined.');
      return;
    }

    console.log('Perimeters:\n');
    for (const p of perimeters) {
      console.log(`  ${p.id}`);
      console.log(`    repo:  ${p.repo}`);
      console.log(`    read:  ${p.read.join(', ') || '(none)'}`);
      console.log(`    write: ${p.write.join(', ') || '(none)'}`);
      console.log('');
    }
    return;
  }

  if (sub === 'show') {
    const id = positional[0];
    if (!id) usage();

    const { status, body } = await api(url, `/api/perimeters/${id}`);
    if (status === 404) {
      console.error(`Error: ${body.error ?? 'not found'}`);
      process.exit(1);
    }
    if (status >= 400) {
      console.error(`Error: ${body.error ?? 'failed to show perimeter'}`);
      process.exit(1);
    }

    console.log(`Perimeter: ${body.id}`);
    console.log(`  repo:  ${body.repo}`);
    console.log(`  read:  ${body.read.join(', ') || '(none)'}`);
    console.log(`  write: ${body.write.join(', ') || '(none)'}`);
    if (body.tools) {
      console.log(`  tools: ${body.tools.join(', ')}`);
    }
    return;
  }

  if (sub === 'delete') {
    const id = positional[0];
    if (!id) usage();

    const { status, body } = await api(url, `/api/perimeters/${id}`, { method: 'DELETE' });
    if (status === 404) {
      console.error(`Error: ${body.error ?? 'not found'}`);
      process.exit(1);
    }
    if (status >= 400) {
      console.error(`Error: ${body.error ?? 'failed to delete perimeter'}`);
      process.exit(1);
    }

    console.log(`Deleted perimeter "${body.deleted ?? id}"`);
    return;
  }

  console.error(`Unknown perimeter command: ${sub}`);
  usage();
}
