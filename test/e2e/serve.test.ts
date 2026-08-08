import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';

const PORT = 17400 + Math.floor(Math.random() * 1000);

function parseSSE(text: string): unknown {
  for (const line of text.split('\n')) {
    if (line.startsWith('data: ')) {
      return JSON.parse(line.slice(6));
    }
  }
  throw new Error(`No data line in SSE response: ${text}`);
}
const BASE = `http://127.0.0.1:${PORT}`;

let server: ChildProcess;

async function waitForServer(url: string, timeoutMs = 5000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // not ready yet
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Server did not start within ${timeoutMs}ms`);
}

describe('git-blinder serve', () => {
  beforeAll(async () => {
    server = spawn(
      'npx', ['tsx', 'src/cli/index.ts', 'serve', '--token', 'fake_test_token', '--port', String(PORT)],
      { cwd: process.cwd(), stdio: 'pipe' },
    );
    await waitForServer(`${BASE}/mcp`);
  });

  afterAll(() => {
    if (server && !server.killed) {
      server.kill('SIGTERM');
    }
  });

  it('exits with error when no token is provided', async () => {
    const noToken = spawn(
      'npx', ['tsx', 'src/cli/index.ts', 'serve'],
      { cwd: process.cwd(), stdio: 'pipe' },
    );

    let stderr = '';
    noToken.stderr?.on('data', (chunk: Buffer) => { stderr += chunk.toString(); });

    const [code] = await once(noToken, 'exit');
    expect(code).not.toBe(0);
    expect(stderr.toLowerCase()).toContain('token');
  });

  it('GET /mcp returns server status', async () => {
    const res = await fetch(`${BASE}/mcp`);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.name).toBe('git-blinder-mcp');
    expect(body.status).toBe('running');
    expect(body.perimeters).toEqual([]);
  });

  it('POST /mcp tools/list returns the tool catalogue', async () => {
    const listRes = await fetch(`${BASE}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json, text/event-stream',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/list',
      }),
    });

    expect(listRes.status).toBe(200);
    const raw = await listRes.text();
    const listBody = parseSSE(raw) as { result: { tools: { name: string }[] } };

    const toolNames: string[] = listBody.result.tools.map((t) => t.name);
    expect(toolNames).toContain('get_file');
    expect(toolNames).toContain('put_file');
    expect(toolNames).toContain('list_branches');
    expect(toolNames).toContain('list_commits');
    expect(toolNames).toContain('compare');
    expect(toolNames).toHaveLength(5);
  });
});

describe('git-blinder tools', () => {
  it('lists all available tools', async () => {
    const proc = spawn(
      'npx', ['tsx', 'src/cli/index.ts', 'tools'],
      { cwd: process.cwd(), stdio: 'pipe' },
    );

    let stdout = '';
    proc.stdout?.on('data', (chunk: Buffer) => { stdout += chunk.toString(); });

    const [code] = await once(proc, 'exit');
    expect(code).toBe(0);
    expect(stdout).toContain('get_file');
    expect(stdout).toContain('put_file');
    expect(stdout).toContain('list_branches');
    expect(stdout).toContain('list_commits');
    expect(stdout).toContain('compare');
    expect(stdout).toContain('5 tools total');
  });
});
