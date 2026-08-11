import { createServer, type IncomingMessage, type ServerResponse, type Server } from 'node:http';
import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import { toNodeHandler } from '@modelcontextprotocol/node';
import type { Upstream } from '../upstream/types.js';
import { createOctokitUpstream, type GitHubIdentity } from '../upstream/octokit.js';
import { toolSchemas, createToolHandlers } from '../core/tool-handlers.js';
import { TOOLS, isPerimeterAgentTool } from '../core/tools-table.js';
import { perimeterSchema, type ResolvedPerimeter } from '../config/schema.js';
import { isToolVisible } from '../core/decide.js';
import { createScopedHandlers } from './handlers.js';
import {
  BranchNotAllowedForHistoryError,
  CommitNotFoundError,
  getPerimeterCommit,
  listPerimeterCommits,
} from './commit-history.js';
import {
  InvalidPerimeterIdError,
  PerimeterAlreadyExistsError,
  PerimeterNotFoundError,
  BranchAlreadyAllowedError,
  BranchNotAllowedError,
  CannotRemoveDefaultBranchError,
  ReservedPerimeterIdError,
  PerimeterRegistry,
} from './perimeter-registry.js';
import { VERSION } from '../version.js';

export interface ServerHandle {
  server: Server;
  port: number;
  identity: GitHubIdentity;
  registry: PerimeterRegistry;
  /** Snapshot helper for callers that still expect a Map. */
  perimeters: Map<string, ResolvedPerimeter>;
  close: () => Promise<void>;
}

function buildRootMcpServer(upstream: Upstream): McpServer {
  const server = new McpServer({ name: 'git-blinder-mcp', version: VERSION });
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

function perimeterToolSchema(name: keyof typeof toolSchemas) {
  // Hide connection-bound fields from perimeter agents.
  if (name === 'get_tree') {
    return toolSchemas.get_tree.omit({ owner: true, repo: true, ref: true });
  }
  if (name === 'get_files') {
    return toolSchemas.get_files.omit({ owner: true, repo: true, ref: true });
  }
  if (name === 'get_file') {
    return toolSchemas.get_file.omit({ owner: true, repo: true, ref: true });
  }
  if (name === 'push_files') {
    return toolSchemas.push_files.omit({ owner: true, repo: true, branch: true });
  }
  if (name === 'list_commits') {
    return toolSchemas.list_commits.omit({ owner: true, repo: true, sha: true, path: true });
  }
  if (name === 'get_commit') {
    return toolSchemas.get_commit.omit({ owner: true, repo: true });
  }
  return toolSchemas[name];
}

function buildPerimeterMcpServer(
  upstream: Upstream,
  perimeter: ResolvedPerimeter,
  boundBranch: string,
): McpServer {
  const server = new McpServer({
    name: `git-blinder-mcp/${perimeter.id}`,
    version: VERSION,
  });
  const scopedHandlers = createScopedHandlers(upstream.octokit, perimeter, boundBranch);

  const visibleTools = TOOLS.filter(
    (t) => isToolVisible(perimeter, t.name) && isPerimeterAgentTool(t.name),
  );

  for (const tool of visibleTools) {
    const schema = perimeterToolSchema(tool.name as keyof typeof toolSchemas);
    const handler = scopedHandlers[tool.name as keyof typeof scopedHandlers];
    if (!handler) continue;
    server.registerTool(tool.name, {
      description: tool.description,
      inputSchema: schema,
    }, (args: any) => handler(args));
  }

  return server;
}

function handlerKey(perimeterId: string, branch: string): string {
  return `${perimeterId}\n${branch}`;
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

function extractBearerToken(req: IncomingMessage): string | undefined {
  const header = req.headers.authorization;
  if (!header) return undefined;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match?.[1]?.trim() || undefined;
}

function perimeterPayload(p: ResolvedPerimeter) {
  return {
    id: p.id,
    repo: p.repo,
    read: p.read,
    write: p.write,
    tools: p.tools,
    default_branch: p.defaultBranch,
    branches: p.branches,
  };
}

export async function createAppServer(
  token: string,
  port = 0,
  initialPerimeters = new Map<string, ResolvedPerimeter>(),
): Promise<ServerHandle> {
  const { upstream, identity } = await createOctokitUpstream(token);
  const registry = new PerimeterRegistry(initialPerimeters);

  const rootMcpServer = buildRootMcpServer(upstream);
  const rootHandler = toNodeHandler(createMcpHandler(() => rootMcpServer));

  const perimeterHandlers = new Map<string, ReturnType<typeof toNodeHandler>>();

  function resolvePerimeterHandler(perimeterId: string, branch: string) {
    const perimeter = registry.get(perimeterId);
    if (!perimeter.branches.includes(branch)) {
      return null;
    }
    const key = handlerKey(perimeterId, branch);
    let handler = perimeterHandlers.get(key);
    if (!handler) {
      const mcpServer = buildPerimeterMcpServer(upstream, perimeter, branch);
      handler = toNodeHandler(createMcpHandler(() => mcpServer));
      perimeterHandlers.set(key, handler);
    }
    return handler;
  }

  function registerPerimeterHandler(perimeter: ResolvedPerimeter): void {
    unregisterPerimeterHandler(perimeter.id);
    resolvePerimeterHandler(perimeter.id, perimeter.defaultBranch);
  }

  function unregisterPerimeterHandler(id: string): void {
    for (const key of [...perimeterHandlers.keys()]) {
      if (key === id || key.startsWith(`${id}\n`)) {
        perimeterHandlers.delete(key);
      }
    }
  }

  for (const perimeter of registry.list()) {
    registerPerimeterHandler(perimeter);
  }

  async function handleApi(req: IncomingMessage, res: ServerResponse, url: string): Promise<boolean> {
    const pathname = url.split('?')[0];
    if (!pathname.startsWith('/api/') && pathname !== '/api') {
      return false;
    }

    const presented = extractBearerToken(req);
    if (!presented || presented !== token) {
      jsonResponse(res, 401, {
        error: 'Unauthorized: Bearer token required (same token used to start the server)',
      });
      return true;
    }

    if (pathname === '/api/perimeters' || pathname === '/api/perimeters/') {
      if (req.method === 'GET') {
        jsonResponse(res, 200, { perimeters: registry.list().map(perimeterPayload) });
        return true;
      }

      if (req.method === 'POST') {
        try {
          const body = await parseBody(req) as Record<string, unknown>;
          const id = String(body.id ?? '');
          const config = perimeterSchema.parse({
            repo: body.repo,
            read: body.read ?? [],
            write: body.write ?? [],
            tools: body.tools,
          });

          const [owner, repoName] = config.repo.split('/');
          let defaultBranch = 'main';
          try {
            const repoRes = await upstream.octokit.rest.repos.get({ owner, repo: repoName });
            defaultBranch = repoRes.data.default_branch;
          } catch (err: any) {
            if (err.status === 404) {
              jsonResponse(res, 404, { error: `Repository "${config.repo}" not found` });
              return true;
            }
            throw err;
          }

          const perimeter = registry.create(id, config, defaultBranch);
          registerPerimeterHandler(perimeter);
          jsonResponse(res, 201, perimeterPayload(perimeter));
        } catch (err: any) {
          if (err instanceof PerimeterAlreadyExistsError) {
            jsonResponse(res, 409, { error: err.message });
          } else if (err instanceof ReservedPerimeterIdError || err instanceof InvalidPerimeterIdError) {
            jsonResponse(res, 400, { error: err.message });
          } else {
            jsonResponse(res, 400, { error: err.message ?? 'Invalid perimeter' });
          }
        }
        return true;
      }
    }

    const branchCollectionMatch = pathname.match(
      /^\/api\/perimeters\/([a-z0-9][a-z0-9-]*[a-z0-9]|[a-z0-9])\/branches\/?$/,
    );
    if (branchCollectionMatch) {
      const id = branchCollectionMatch[1];

      if (req.method === 'GET') {
        try {
          const p = registry.get(id);
          jsonResponse(res, 200, {
            id: p.id,
            default_branch: p.defaultBranch,
            branches: p.branches,
          });
        } catch (err) {
          if (err instanceof PerimeterNotFoundError) {
            jsonResponse(res, 404, { error: err.message });
          } else {
            jsonResponse(res, 500, { error: 'Internal server error' });
          }
        }
        return true;
      }

      if (req.method === 'POST') {
        try {
          const body = await parseBody(req) as Record<string, unknown>;
          const branch = String(body.name ?? '').trim();
          if (!branch) {
            jsonResponse(res, 400, { error: 'Branch name is required' });
            return true;
          }

          const p = registry.get(id);
          try {
            await upstream.octokit.rest.repos.getBranch({
              owner: p.owner,
              repo: p.repoName,
              branch,
            });
          } catch (err: any) {
            if (err.status === 404) {
              jsonResponse(res, 404, {
                error: `Branch "${branch}" does not exist on GitHub for ${p.repo}. Create it on GitHub first, then add it to the perimeter.`,
              });
              return true;
            }
            throw err;
          }

          const updated = registry.addBranch(id, branch);
          jsonResponse(res, 200, perimeterPayload(updated));
        } catch (err: any) {
          if (err instanceof PerimeterNotFoundError) {
            jsonResponse(res, 404, { error: err.message });
          } else if (err instanceof BranchAlreadyAllowedError) {
            jsonResponse(res, 409, { error: err.message });
          } else {
            jsonResponse(res, 400, { error: err.message ?? 'Failed to add branch' });
          }
        }
        return true;
      }
    }

    const branchItemMatch = pathname.match(
      /^\/api\/perimeters\/([a-z0-9][a-z0-9-]*[a-z0-9]|[a-z0-9])\/branches\/([^/]+)\/?$/,
    );
    if (branchItemMatch && req.method === 'DELETE') {
      const id = branchItemMatch[1];
      const branch = decodeURIComponent(branchItemMatch[2]);
      try {
          const updated = registry.removeBranch(id, branch);
          perimeterHandlers.delete(handlerKey(id, branch));
          jsonResponse(res, 200, perimeterPayload(updated));
      } catch (err: any) {
        if (err instanceof PerimeterNotFoundError || err instanceof BranchNotAllowedError) {
          jsonResponse(res, 404, { error: err.message });
        } else if (err instanceof CannotRemoveDefaultBranchError) {
          jsonResponse(res, 400, { error: err.message });
        } else {
          jsonResponse(res, 500, { error: 'Internal server error' });
        }
      }
      return true;
    }

    const commitItemMatch = pathname.match(
      /^\/api\/perimeters\/([a-z0-9][a-z0-9-]*[a-z0-9]|[a-z0-9])\/commits\/([^/]+)\/?$/,
    );
    if (commitItemMatch && req.method === 'GET') {
      const id = commitItemMatch[1];
      const sha = decodeURIComponent(commitItemMatch[2]);
      const branch = new URL(url, 'http://127.0.0.1').searchParams.get('branch') ?? undefined;
      try {
        const p = registry.get(id);
        const details = await getPerimeterCommit(upstream.octokit, p, sha, branch ?? undefined);
        jsonResponse(res, 200, { id: p.id, ...details });
      } catch (err: any) {
        if (
          err instanceof PerimeterNotFoundError
          || err instanceof CommitNotFoundError
          || err instanceof BranchNotAllowedForHistoryError
        ) {
          jsonResponse(res, 404, { error: err.message });
        } else {
          jsonResponse(res, 500, { error: err.message ?? 'Internal server error' });
        }
      }
      return true;
    }

    const commitCollectionMatch = pathname.match(
      /^\/api\/perimeters\/([a-z0-9][a-z0-9-]*[a-z0-9]|[a-z0-9])\/commits\/?$/,
    );
    if (commitCollectionMatch && req.method === 'GET') {
      const id = commitCollectionMatch[1];
      const branch = new URL(url, 'http://127.0.0.1').searchParams.get('branch') ?? undefined;
      try {
        const p = registry.get(id);
        const listed = await listPerimeterCommits(upstream.octokit, p, branch ?? undefined);
        jsonResponse(res, 200, {
          id: p.id,
          branch: listed.branch,
          path_filter: listed.path_filter,
          total: listed.total,
          commits: listed.commits,
        });
      } catch (err: any) {
        if (err instanceof PerimeterNotFoundError || err instanceof BranchNotAllowedForHistoryError) {
          jsonResponse(res, 404, { error: err.message });
        } else {
          jsonResponse(res, 500, { error: err.message ?? 'Internal server error' });
        }
      }
      return true;
    }

    const showMatch = pathname.match(/^\/api\/perimeters\/([a-z0-9][a-z0-9-]*[a-z0-9]|[a-z0-9])\/?$/);
    if (showMatch) {
      const id = showMatch[1];

      if (req.method === 'GET') {
        try {
          jsonResponse(res, 200, perimeterPayload(registry.get(id)));
        } catch (err) {
          if (err instanceof PerimeterNotFoundError) {
            jsonResponse(res, 404, { error: err.message });
          } else {
            jsonResponse(res, 500, { error: 'Internal server error' });
          }
        }
        return true;
      }

      if (req.method === 'DELETE') {
        try {
          registry.delete(id);
          unregisterPerimeterHandler(id);
          jsonResponse(res, 200, { deleted: id });
        } catch (err) {
          if (err instanceof PerimeterNotFoundError) {
            jsonResponse(res, 404, { error: err.message });
          } else {
            jsonResponse(res, 500, { error: 'Internal server error' });
          }
        }
        return true;
      }
    }

    const branchesMatch = pathname.match(/^\/api\/repos\/([^/]+)\/([^/]+)\/branches\/?$/);
    if (branchesMatch && req.method === 'GET') {
      const owner = decodeURIComponent(branchesMatch[1]);
      const repo = decodeURIComponent(branchesMatch[2]);
      try {
        const repoRes = await upstream.octokit.rest.repos.get({ owner, repo });
        const branchesRes = await upstream.octokit.rest.repos.listBranches({
          owner,
          repo,
          per_page: 100,
        });
        jsonResponse(res, 200, {
          repo: `${owner}/${repo}`,
          default_branch: repoRes.data.default_branch,
          branches: branchesRes.data.map((b) => ({
            name: b.name,
            sha: b.commit.sha,
            protected: b.protected,
          })),
        });
      } catch (err: any) {
        if (err.status === 404) {
          jsonResponse(res, 404, { error: `Repository "${owner}/${repo}" not found` });
        } else {
          jsonResponse(res, 500, { error: err.message ?? 'Failed to list branches' });
        }
      }
      return true;
    }

    if ((pathname === '/api/repos' || pathname === '/api/repos/') && req.method === 'GET') {
      try {
        const reposRes = await upstream.octokit.rest.repos.listForAuthenticatedUser({
          per_page: 100,
          sort: 'full_name',
          affiliation: 'owner,collaborator,organization_member',
        });
        jsonResponse(res, 200, {
          repos: reposRes.data.map((r) => ({
            full_name: r.full_name,
            name: r.name,
            private: r.private,
            default_branch: r.default_branch,
            owner: r.owner.login,
          })),
        });
      } catch (err: any) {
        jsonResponse(res, 500, { error: err.message ?? 'Failed to list repositories' });
      }
      return true;
    }

    return false;
  }

  const httpServer = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const url = req.url ?? '/';
    const pathname = (url.split('?')[0] ?? '/').replace(/\/+$/, '') || '/';

    if (await handleApi(req, res, url)) return;

    if (pathname === '/mcp') {
      if (req.method === 'GET' && !req.headers.accept?.includes('text/event-stream')) {
        jsonResponse(res, 200, {
          name: 'git-blinder-mcp',
          status: 'running',
          user: identity.login,
          perimeters: registry.ids(),
        });
        return;
      }

      jsonResponse(res, 405, {
        error: 'MCP tools are not available on /mcp. Use /mcp/root (ops) or /mcp/<perimeter-id>.',
      });
      return;
    }

    if (pathname === '/mcp/root') {
      if (req.method === 'GET' && !req.headers.accept?.includes('text/event-stream')) {
        jsonResponse(res, 200, {
          name: 'git-blinder-mcp/root',
          status: 'running',
          user: identity.login,
          unfiltered: true,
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

    const perimeterMatch = pathname.match(
      /^\/mcp\/([a-z0-9][a-z0-9-]*[a-z0-9]|[a-z0-9])(?:\/(.+))?$/,
    );
    if (perimeterMatch) {
      const perimeterId = perimeterMatch[1];
      const branchPart = perimeterMatch[2];

      if (perimeterId === 'root') {
        // /mcp/root/<anything> is not a perimeter binding
        jsonResponse(res, 404, { error: 'Not found' });
        return;
      }

      if (!registry.has(perimeterId)) {
        jsonResponse(res, 404, { error: `Perimeter "${perimeterId}" not found` });
        return;
      }

      const perimeter = registry.get(perimeterId);
      const boundBranch = branchPart
        ? decodeURIComponent(branchPart)
        : perimeter.defaultBranch;

      if (!perimeter.branches.includes(boundBranch)) {
        jsonResponse(res, 404, {
          error: `Branch "${boundBranch}" is not allowed on perimeter "${perimeterId}"`,
        });
        return;
      }

      const handler = resolvePerimeterHandler(perimeterId, boundBranch);
      if (!handler) {
        jsonResponse(res, 404, {
          error: `Branch "${boundBranch}" is not allowed on perimeter "${perimeterId}"`,
        });
        return;
      }

      if (req.method === 'GET' && !req.headers.accept?.includes('text/event-stream')) {
        jsonResponse(res, 200, {
          name: `git-blinder-mcp/${perimeterId}`,
          status: 'running',
          branch: boundBranch,
          perimeter: { id: perimeter.id, repo: perimeter.repo, read: perimeter.read, write: perimeter.write },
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
    registry,
    get perimeters() {
      return registry.toMap();
    },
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

  if (handle.registry.list().length > 0) {
    console.log(`\nPerimeters:`);
    for (const p of handle.registry.list()) {
      console.log(`  ${p.id} -> ${p.repo} (read: ${p.read.join(', ') || 'none'}, write: ${p.write.join(', ') || 'none'})`);
    }
  }

  console.log(`\ngit-blinder is running on http://127.0.0.1:${handle.port}`);

  process.on('SIGTERM', () => handle.close());
  process.on('SIGINT', () => handle.close());
}
