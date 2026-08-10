import { createServer, type IncomingMessage, type ServerResponse, type Server } from 'node:http';
import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import { toNodeHandler } from '@modelcontextprotocol/node';
import type { Upstream } from '../upstream/types.js';
import { createOctokitUpstream, type GitHubIdentity } from '../upstream/octokit.js';
import { toolSchemas, createToolHandlers } from '../core/tool-handlers.js';
import { TOOLS } from '../core/tools-table.js';
import type { ResolvedPerimeter } from '../config/schema.js';
import { isToolVisible } from '../core/decide.js';
import { createScopedHandlers } from './handlers.js';

export interface ServerHandle {
  server: Server;
  port: number;
  identity: GitHubIdentity;
  perimeters: Map<string, ResolvedPerimeter>;
  close: () => Promise<void>;
}

function buildRootMcpServer(upstream: Upstream): McpServer {
  const server = new McpServer({ name: 'git-blinder-mcp', version: '0.0.1' });
  const handlers = createToolHandlers(upstream.octokit);

  for (const tool of TOOLS) {
    const schema = toolSchemas[tool.name as keyof typeof toolSchemas];
    const handler = handlers[tool.name as keyof typeof handlers];
    server.registerTool(tool.name, {
      description: tool.description,
      inputSchema: schema,
    }, (args: any) => handler(args));
  }

  return server;
}

function buildPerimeterMcpServer(upstream: Upstream, perimeter: ResolvedPerimeter): McpServer {
  const server = new McpServer({ name: `git-blinder-mcp/${perimeter.id}`, version: '0.0.1' });
  const scopedHandlers = createScopedHandlers(upstream.octokit, perimeter);

  const visibleTools = TOOLS.filter((t) => isToolVisible(perimeter, t.name));

  for (const tool of visibleTools) {
    const schema = toolSchemas[tool.name as keyof typeof toolSchemas];
    const handler = scopedHandlers[tool.name as keyof typeof scopedHandlers];
    server.registerTool(tool.name, {
      description: tool.description,
      inputSchema: schema,
    }, (args: any) => handler(args));
  }

  return server;
}

async function parseBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk: Buffer) => { data += chunk.toString(); });
    req.on('end', () => {
      try { resolve(data ? JSON.parse(data) : undefined); }
      catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

function jsonResponse(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

export async function createAppServer(
  token: string,
  port = 0,
  perimeters = new Map<string, ResolvedPerimeter>(),
): Promise<ServerHandle> {
  const { upstream, identity } = await createOctokitUpstream(token);

  const rootMcpServer = buildRootMcpServer(upstream);
  const rootHandler = toNodeHandler(createMcpHandler(() => rootMcpServer));

  const perimeterHandlers = new Map<string, ReturnType<typeof toNodeHandler>>();
  for (const [id, perimeter] of perimeters) {
    const mcpServer = buildPerimeterMcpServer(upstream, perimeter);
    perimeterHandlers.set(id, toNodeHandler(createMcpHandler(() => mcpServer)));
  }

  const httpServer = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const url = req.url ?? '/';

    if (url === '/mcp' || url === '/mcp/') {
      if (req.method === 'GET' && !req.headers.accept?.includes('text/event-stream')) {
        jsonResponse(res, 200, {
          name: 'git-blinder-mcp',
          status: 'running',
          user: identity.login,
          perimeters: Array.from(perimeters.keys()),
        });
        return;
      }

      try {
        const body = req.method === 'POST' ? await parseBody(req) : undefined;
        await rootHandler(req, res, body);
      } catch {
        if (!res.headersSent) jsonResponse(res, 500, { error: 'Internal server error' });
      }
      return;
    }

    const perimeterMatch = url.match(/^\/mcp\/([a-z0-9][a-z0-9-]*[a-z0-9]|[a-z0-9])\/?$/);
    if (perimeterMatch) {
      const perimeterId = perimeterMatch[1];
      const handler = perimeterHandlers.get(perimeterId);

      if (!handler) {
        jsonResponse(res, 404, { error: `Perimeter "${perimeterId}" not found` });
        return;
      }

      if (req.method === 'GET' && !req.headers.accept?.includes('text/event-stream')) {
        const p = perimeters.get(perimeterId)!;
        jsonResponse(res, 200, {
          name: `git-blinder-mcp/${perimeterId}`,
          status: 'running',
          perimeter: { id: p.id, repo: p.repo, read: p.read, write: p.write },
        });
        return;
      }

      try {
        const body = req.method === 'POST' ? await parseBody(req) : undefined;
        await handler(req, res, body);
      } catch {
        if (!res.headersSent) jsonResponse(res, 500, { error: 'Internal server error' });
      }
      return;
    }

    jsonResponse(res, 404, { error: 'Not found' });
  });

  const actualPort = await new Promise<number>((resolve) => {
    httpServer.listen(port, '127.0.0.1', () => {
      const addr = httpServer.address();
      resolve(typeof addr === 'object' && addr ? addr.port : port);
    });
  });

  return {
    server: httpServer,
    port: actualPort,
    identity,
    perimeters,
    close: () => new Promise((resolve) => httpServer.close(() => resolve())),
  };
}

export async function startServer(
  token: string,
  port: number,
  perimeters = new Map<string, ResolvedPerimeter>(),
): Promise<void> {
  console.log('Validating GitHub token...');

  let handle: ServerHandle;
  try {
    handle = await createAppServer(token, port, perimeters);
  } catch (err: any) {
    const status = err.status ?? '';
    const msg = err.message ?? 'unknown error';
    console.error('Error: GitHub token validation failed.');
    if (status === 401) {
      console.error('The token is invalid or expired.');
    } else {
      console.error(`GitHub API error (${status}): ${msg}`);
    }
    process.exit(1);
  }

  console.log(`Authenticated as ${handle.identity.login}${handle.identity.name ? ` (${handle.identity.name})` : ''}`);
  if (handle.identity.scopes.length > 0) {
    console.log(`Token scopes: ${handle.identity.scopes.join(', ')}`);
  }

  if (handle.perimeters.size > 0) {
    console.log(`\nPerimeters:`);
    for (const [id, p] of handle.perimeters) {
      console.log(`  ${id} -> ${p.repo} (read: ${p.read.join(', ') || 'none'}, write: ${p.write.join(', ') || 'none'})`);
    }
  }

  console.log(`\ngit-blinder is running on http://127.0.0.1:${handle.port}`);

  process.on('SIGTERM', () => handle.close());
  process.on('SIGINT', () => handle.close());
}
