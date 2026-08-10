import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import { toNodeHandler } from '@modelcontextprotocol/node';
import type { Octokit } from '@octokit/rest';
import { createGitHubClient, type GitHubIdentity } from '../core/github.js';
import { toolSchemas, createToolHandlers } from '../core/tool-handlers.js';
import { TOOLS } from '../core/tools-table.js';

function buildMcpServer(octokit: Octokit): McpServer {
  const server = new McpServer({
    name: 'git-blinder-mcp',
    version: '0.0.1',
  });

  const handlers = createToolHandlers(octokit);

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

async function parseBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk: Buffer) => { data += chunk.toString(); });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : undefined);
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

export async function startServer(token: string, port: number): Promise<void> {
  console.log('Validating GitHub token...');

  let octokit: Octokit;
  let identity: GitHubIdentity;
  try {
    ({ octokit, identity } = await createGitHubClient(token));
  } catch (err: any) {
    const status = err.status ?? '';
    const msg = err.message ?? 'unknown error';
    console.error(`Error: GitHub token validation failed.`);
    if (status === 401) {
      console.error('The token is invalid or expired.');
    } else {
      console.error(`GitHub API error (${status}): ${msg}`);
    }
    process.exit(1);
  }

  console.log(`Authenticated as ${identity.login}${identity.name ? ` (${identity.name})` : ''}`);
  if (identity.scopes.length > 0) {
    console.log(`Token scopes: ${identity.scopes.join(', ')}`);
  }

  const mcpServer = buildMcpServer(octokit);
  const handler = createMcpHandler(() => mcpServer);
  const mcpHandler = toNodeHandler(handler);

  const httpServer = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const url = req.url ?? '/';

    if (url === '/mcp' || url === '/mcp/') {
      if (req.method === 'GET' && !req.headers.accept?.includes('text/event-stream')) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          name: 'git-blinder-mcp',
          status: 'running',
          user: identity.login,
          perimeters: [],
        }));
        return;
      }

      try {
        const body = req.method === 'POST' ? await parseBody(req) : undefined;
        await mcpHandler(req, res, body);
      } catch {
        if (!res.headersSent) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Internal server error' }));
        }
      }
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
  });

  httpServer.listen(port, '127.0.0.1', () => {
    console.log(`git-blinder is running on http://127.0.0.1:${port}`);
  });

  process.on('SIGTERM', () => httpServer.close());
  process.on('SIGINT', () => httpServer.close());
}
