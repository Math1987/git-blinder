import { createServer, type Server, type IncomingMessage, type ServerResponse } from 'node:http';

let mockServer: Server | null = null;
let mockPort = 0;

export function getMockGitHubUrl(): string {
  return `http://127.0.0.1:${mockPort}`;
}

export async function startMockGitHub(): Promise<void> {
  if (mockServer) return;

  mockServer = createServer((req: IncomingMessage, res: ServerResponse) => {
    res.setHeader('Content-Type', 'application/json');

    if (req.url === '/user' && req.method === 'GET') {
      res.setHeader('x-oauth-scopes', 'repo, read:org');
      res.writeHead(200);
      res.end(JSON.stringify({
        login: 'test-user',
        name: 'Test User',
        id: 1,
      }));
      return;
    }

    res.writeHead(404);
    res.end(JSON.stringify({ message: 'Not Found' }));
  });

  await new Promise<void>((resolve) => {
    mockServer!.listen(0, '127.0.0.1', () => {
      const addr = mockServer!.address();
      mockPort = typeof addr === 'object' && addr ? addr.port : 0;
      resolve();
    });
  });
}

export async function stopMockGitHub(): Promise<void> {
  if (!mockServer) return;
  await new Promise<void>((resolve) => mockServer!.close(() => resolve()));
  mockServer = null;
  mockPort = 0;
}
