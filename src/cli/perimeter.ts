const DEFAULT_URL = 'http://127.0.0.1:7400';

function usage(): never {
  console.error(`Usage:
  git-blinder perimeter create <id> --repo <owner/repo> --read <glob> [--write <glob>] [--tools <a,b,c>] [--url <url>]
  git-blinder perimeter list [--url <url>]
  git-blinder perimeter show <id> [--url <url>]
  git-blinder perimeter delete <id> [--url <url>]
  git-blinder perimeter branch list <id> [--url <url>]
  git-blinder perimeter branch add <id> <branch> [--url <url>]
  git-blinder perimeter branch remove <id> <branch> [--url <url>]
  git-blinder perimeter commits list <id> [--branch <name>] [--url <url>]
  git-blinder perimeter commits show <id> <sha> [--branch <name>] [--url <url>]`);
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

function printPerimeter(body: any): void {
  console.log(`Perimeter: ${body.id}`);
  console.log(`  repo:     ${body.repo}`);
  console.log(`  read:     ${body.read.join(', ') || '(none)'}`);
  console.log(`  write:    ${body.write.join(', ') || '(none)'}`);
  console.log(`  default:  ${body.default_branch}`);
  console.log(`  branches: ${body.branches.join(', ')}`);
  if (body.tools) {
    console.log(`  tools:    ${body.tools.join(', ')}`);
  }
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
    console.log(`  read:     ${body.read.join(', ') || '(none)'}`);
    console.log(`  write:    ${body.write.join(', ') || '(none)'}`);
    console.log(`  default:  ${body.default_branch}`);
    console.log(`  branches: ${body.branches.join(', ')}`);
    if (body.tools) {
      console.log(`  tools:    ${body.tools.join(', ')}`);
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
      console.log(`    repo:     ${p.repo}`);
      console.log(`    read:     ${p.read.join(', ') || '(none)'}`);
      console.log(`    write:    ${p.write.join(', ') || '(none)'}`);
      console.log(`    branches: ${(p.branches ?? []).join(', ')}`);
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

    printPerimeter(body);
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

  if (sub === 'branch') {
    const action = positional[0];
    const id = positional[1];
    const branch = positional[2];

    if (!action || !id) usage();

    if (action === 'list') {
      const { status, body } = await api(url, `/api/perimeters/${id}/branches`);
      if (status === 404) {
        console.error(`Error: ${body.error ?? 'not found'}`);
        process.exit(1);
      }
      if (status >= 400) {
        console.error(`Error: ${body.error ?? 'failed to list branches'}`);
        process.exit(1);
      }

      console.log(`Perimeter: ${body.id}`);
      console.log(`Default branch: ${body.default_branch}`);
      console.log('Allowed branches:\n');
      for (const b of body.branches ?? []) {
        const mark = b === body.default_branch ? ' (default)' : '';
        console.log(`  ${b}${mark}`);
      }
      return;
    }

    if (action === 'add') {
      if (!branch) usage();
      const { status, body } = await api(url, `/api/perimeters/${id}/branches`, {
        method: 'POST',
        body: JSON.stringify({ name: branch }),
      });
      if (status >= 400) {
        console.error(`Error: ${body.error ?? 'failed to add branch'}`);
        process.exit(1);
      }
      console.log(`Added branch "${branch}" to perimeter "${id}"`);
      console.log(`  branches: ${body.branches.join(', ')}`);
      return;
    }

    if (action === 'remove') {
      if (!branch) usage();
      const { status, body } = await api(url, `/api/perimeters/${id}/branches/${encodeURIComponent(branch)}`, {
        method: 'DELETE',
      });
      if (status >= 400) {
        console.error(`Error: ${body.error ?? 'failed to remove branch'}`);
        process.exit(1);
      }
      console.log(`Removed branch "${branch}" from perimeter "${id}"`);
      console.log(`  branches: ${body.branches.join(', ')}`);
      return;
    }

    console.error(`Unknown branch action: ${action}`);
    usage();
  }

  if (sub === 'commits') {
    const action = positional[0];
    const id = positional[1];
    const sha = positional[2];

    if (!action || !id) usage();

    const branchQs = flags.branch ? `?branch=${encodeURIComponent(flags.branch)}` : '';

    if (action === 'list') {
      const { status, body } = await api(url, `/api/perimeters/${id}/commits${branchQs}`);
      if (status >= 400) {
        console.error(`Error: ${body.error ?? 'failed to list commits'}`);
        process.exit(1);
      }

      console.log(`Perimeter: ${body.id}`);
      console.log(`Branch: ${body.branch}`);
      if (body.path_filter?.length) {
        console.log(`Path filter: ${body.path_filter.join(', ')}`);
      }
      console.log('Commits:\n');
      for (const c of body.commits ?? []) {
        console.log(`  ${c.sha}  ${c.message.split('\n')[0]}`);
      }
      return;
    }

    if (action === 'show') {
      if (!sha) usage();
      const { status, body } = await api(url, `/api/perimeters/${id}/commits/${encodeURIComponent(sha)}${branchQs}`);
      if (status >= 400) {
        console.error(`Error: ${body.error ?? 'failed to show commit'}`);
        process.exit(1);
      }

      console.log(`Commit: ${body.sha}`);
      console.log(`Message: ${body.message}`);
      console.log(`Author:  ${body.author}`);
      console.log(`Omitted: ${body.omitted_count}`);
      console.log('Files:\n');
      for (const f of body.files ?? []) {
        console.log(`  ${f.filename}`);
      }
      return;
    }

    console.error(`Unknown commits action: ${action}`);
    usage();
  }

  console.error(`Unknown perimeter command: ${sub}`);
  usage();
}
