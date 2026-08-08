import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import { toNodeHandler } from '@modelcontextprotocol/node';
import { z } from 'zod/v4';
import { TOOLS } from '../core/tools-table.js';

function buildMcpServer(): McpServer {
  const server = new McpServer({
    name: 'git-blinder-mcp',
    version: '0.0.1',
  });

  for (const tool of TOOLS) {
    server.registerTool(
      tool.name,
      { description: tool.description, inputSchema: z.object({}) },
      async () => ({
        content: [{ type: 'text' as const, text: `Tool "${tool.name}" is not wired yet.` }],
      }),
    );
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

export function startServer(port: number): void {
  const handler = createMcpHandler(buildMcpServer);
  const mcpHandler = toNodeHandler(handler);

  const httpServer = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const url = req.url ?? '/';

    if (url === '/mcp' || url === '/mcp/') {
      if (req.method === 'GET' && !req.headers.accept?.includes('text/event-stream')) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          name: 'git-blinder-mcp',
          status: 'running',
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
