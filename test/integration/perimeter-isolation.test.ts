import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createServer, type IncomingMessage, type ServerResponse, type Server } from 'node:http';
import { createAppServer, type ServerHandle } from '../../src/server/http.js';
import type { ResolvedPerimeter } from '../../src/config/schema.js';

let mockGitHub: Server;
let mockPort: number;
let serverHandle: ServerHandle;

const INFRA_PERIMETER: ResolvedPerimeter = {
  id: 'infra-auditor',
  repo: 'acme/platform',
  owner: 'acme',
  repoName: 'platform',
  read: ['infra/**'],
  write: [],
  tools: ['get_file', 'get_tree', 'list_branches'],
  defaultBranch: 'main',
  branches: ['main'],
};

const LANDING_PERIMETER: ResolvedPerimeter = {
  id: 'landing-writer',
  repo: 'acme/platform',
  owner: 'acme',
  repoName: 'platform',
  read: ['apps/landing/**'],
  write: ['apps/landing/**'],
  tools: null,
  defaultBranch: 'main',
  branches: ['main'],
};

function createMockGitHub(): Promise<{ server: Server; port: number }> {
  return new Promise((resolve) => {
    const server = createServer((req: IncomingMessage, res: ServerResponse) => {
      const url = req.url ?? '';

      if (url === '/user' || url === '/api/v3/user') {
        res.writeHead(200, {
          'Content-Type': 'application/json',
          'x-oauth-scopes': 'repo',
        });
        res.end(JSON.stringify({ login: 'test-bot', name: 'Test Bot', id: 1 }));
        return;
      }

      res.writeHead(404);
      res.end('{}');
    });

    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      resolve({ server, port });
    });
  });
}

async function mcpCall(baseUrl: string, perimeterPath: string, method: string, params?: unknown): Promise<unknown> {
  const body = {
    jsonrpc: '2.0',
    id: 1,
    method,
    params: params ?? {},
  };

  const res = await fetch(`${baseUrl}/mcp/${perimeterPath}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify(body),
  });

  const text = await res.text();

  // Try parsing as JSON first (some SDK versions return plain JSON)
  try {
    return JSON.parse(text);
  } catch { /* not plain JSON, try SSE */ }

  const lines = text.split('\n');
  for (const line of lines) {
    if (line.startsWith('data: ')) {
      try {
        return JSON.parse(line.slice(6));
      } catch { /* skip non-json data lines */ }
    }
  }
  throw new Error(`No data event found in response: ${text}`);
}

beforeAll(async () => {
  const mock = await createMockGitHub();
  mockGitHub = mock.server;
  mockPort = mock.port;
  process.env.GITHUB_API_URL = `http://127.0.0.1:${mockPort}`;

  const perimeters = new Map<string, ResolvedPerimeter>([
    ['infra-auditor', INFRA_PERIMETER],
    ['landing-writer', LANDING_PERIMETER],
  ]);

  serverHandle = await createAppServer('fake_token', 0, perimeters);
});

afterAll(async () => {
  await serverHandle.close();
  await new Promise<void>((resolve) => mockGitHub.close(() => resolve()));
  delete process.env.GITHUB_API_URL;
});

describe('Perimeter isolation — tools/list', () => {
  it('infra-auditor sees only path tools (branch tools stripped)', async () => {
    const result = await mcpCall(`http://127.0.0.1:${serverHandle.port}`, 'infra-auditor', 'tools/list') as any;
    const toolNames = result.result.tools.map((t: any) => t.name);
    expect(toolNames).toEqual(['get_tree', 'get_file']);
    expect(toolNames).not.toContain('push_files');
    expect(toolNames).not.toContain('list_branches');
    expect(toolNames).not.toContain('compare');
  });

  it('landing-writer sees content tools only (6)', async () => {
    const result = await mcpCall(`http://127.0.0.1:${serverHandle.port}`, 'landing-writer', 'tools/list') as any;
    const toolNames = result.result.tools.map((t: any) => t.name);
    expect(toolNames).toHaveLength(6);
    expect(toolNames).toContain('push_files');
    expect(toolNames).toContain('get_commit');
    expect(toolNames).not.toContain('compare');
    expect(toolNames).not.toContain('list_branches');
  });

  it('/mcp/root sees all 8 tools', async () => {
    const result = await mcpCall(`http://127.0.0.1:${serverHandle.port}`, 'root', 'tools/list') as any;
    expect(result.result.tools).toHaveLength(8);
  });

  it('POST /mcp rejects tools (405)', async () => {
    const res = await fetch(`http://127.0.0.1:${serverHandle.port}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });
    expect(res.status).toBe(405);
  });
});

describe('Perimeter isolation — routing', () => {
  it('unknown perimeter returns 404', async () => {
    const res = await fetch(`http://127.0.0.1:${serverHandle.port}/mcp/nonexistent`, {
      method: 'GET',
    });
    expect(res.status).toBe(404);
    const body = await res.json() as any;
    expect(body.error).toContain('not found');
  });

  it('GET /mcp lists both perimeters', async () => {
    const res = await fetch(`http://127.0.0.1:${serverHandle.port}/mcp`);
    const body = await res.json() as any;
    expect(body.perimeters).toContain('infra-auditor');
    expect(body.perimeters).toContain('landing-writer');
  });

  it('GET /mcp/<id> shows perimeter status', async () => {
    const res = await fetch(`http://127.0.0.1:${serverHandle.port}/mcp/infra-auditor`);
    const body = await res.json() as any;
    expect(body.perimeter.id).toBe('infra-auditor');
    expect(body.perimeter.repo).toBe('acme/platform');
  });

  it('/api requires Bearer ops token', async () => {
    const bare = await fetch(`http://127.0.0.1:${serverHandle.port}/api/perimeters`);
    expect(bare.status).toBe(401);

    const ok = await fetch(`http://127.0.0.1:${serverHandle.port}/api/perimeters`, {
      headers: { Authorization: 'Bearer fake_token' },
    });
    expect(ok.status).toBe(200);
  });
});
