import { createServer, type Server, type IncomingMessage, type ServerResponse } from 'node:http';
import {
  BRANCHES,
  BRANCH_DIFFS,
  FIXTURE_DEFAULT_BRANCH,
  FIXTURE_OWNER,
  FIXTURE_REPO,
  FIXTURE_REPOS,
  getFixtureCommit,
  listFixtureCommits,
  resolveFile,
} from './fixture.js';

let mockServer: Server | null = null;
let mockPort = 0;
let fixtureEnabled = false;
let upstreamCalls: Array<{ method: string; pathname: string }> = [];

export function getMockGitHubUrl(): string {
  return `http://127.0.0.1:${mockPort}`;
}

export function enableStandardFixture(): void {
  fixtureEnabled = true;
}

export function disableStandardFixture(): void {
  fixtureEnabled = false;
}

export function resetUpstreamCalls(): void {
  upstreamCalls = [];
}

export function getUpstreamCalls(): Array<{ method: string; pathname: string }> {
  return [...upstreamCalls];
}

export function upstreamCallCount(): number {
  return upstreamCalls.length;
}

function send(res: ServerResponse, status: number, body: unknown, extraHeaders: Record<string, string> = {}): void {
  res.writeHead(status, { 'Content-Type': 'application/json', ...extraHeaders });
  res.end(JSON.stringify(body));
}

function parseUrl(raw: string): { pathname: string; searchParams: URLSearchParams } {
  const u = new URL(raw, 'http://127.0.0.1');
  return { pathname: u.pathname, searchParams: u.searchParams };
}

function handleFixture(pathname: string, searchParams: URLSearchParams, res: ServerResponse): boolean {
  const repoBase = `/repos/${FIXTURE_OWNER}/${FIXTURE_REPO}`;

  if (pathname === repoBase) {
    send(res, 200, {
      name: FIXTURE_REPO,
      full_name: `${FIXTURE_OWNER}/${FIXTURE_REPO}`,
      default_branch: FIXTURE_DEFAULT_BRANCH,
      owner: { login: FIXTURE_OWNER },
    });
    return true;
  }

  if (pathname === `${repoBase}/branches`) {
    send(res, 200, BRANCHES.map((b) => ({
      name: b.name,
      commit: { sha: b.sha },
      protected: false,
    })));
    return true;
  }

  const branchMatch = pathname.match(new RegExp(`^${repoBase}/branches/([^/]+)$`));
  if (branchMatch) {
    const name = decodeURIComponent(branchMatch[1]);
    const found = BRANCHES.find((b) => b.name === name);
    if (!found) {
      send(res, 404, { message: 'Branch not found' });
      return true;
    }
    send(res, 200, {
      name: found.name,
      commit: { sha: found.sha },
      protected: false,
    });
    return true;
  }

  const compareMatch = pathname.match(
    new RegExp(`^${repoBase}/compare/([^/]+)\\.\\.\\.([^/]+)$`),
  );
  if (compareMatch) {
    const head = decodeURIComponent(compareMatch[2]);
    const files = (BRANCH_DIFFS[head] ?? []).map((filename) => ({
      filename,
      status: 'modified',
      additions: 1,
      deletions: 0,
      changes: 1,
    }));
    send(res, 200, {
      status: 'ahead',
      ahead_by: files.length,
      behind_by: 0,
      total_commits: 1,
      files,
    });
    return true;
  }

  const contentsMatch = pathname.match(new RegExp(`^${repoBase}/contents/(.+)$`));
  if (contentsMatch) {
    const path = decodeURIComponent(contentsMatch[1]);
    const ref = searchParams.get('ref') ?? FIXTURE_DEFAULT_BRANCH;
    const file = resolveFile(path, ref);
    if (!file) {
      send(res, 404, { message: 'Not Found' });
      return true;
    }
    const content = Buffer.from(file.content, 'utf-8').toString('base64');
    send(res, 200, {
      type: 'file',
      path: file.path,
      name: file.path.split('/').pop(),
      sha: `sha-${file.path}`,
      size: file.content.length,
      content,
      encoding: 'base64',
    });
    return true;
  }

  if (pathname === `${repoBase}/commits`) {
    const ref = searchParams.get('sha') ?? FIXTURE_DEFAULT_BRANCH;
    const pathFilter = searchParams.get('path');
    const commits = listFixtureCommits(ref, pathFilter);
    send(res, 200, commits.map((c) => ({
      sha: c.sha,
      commit: {
        message: c.message,
        author: { name: c.author, date: c.date },
      },
      author: { login: c.author },
    })));
    return true;
  }

  const commitMatch = pathname.match(new RegExp(`^${repoBase}/commits/([^/]+)$`));
  if (commitMatch) {
    const sha = decodeURIComponent(commitMatch[1]);
    const commit = getFixtureCommit(sha);
    if (!commit) {
      send(res, 404, { message: 'Not Found' });
      return true;
    }
    send(res, 200, {
      sha: commit.sha,
      commit: {
        message: commit.message,
        author: { name: commit.author, date: commit.date },
      },
      author: { login: commit.author },
      files: commit.files.map((filename) => ({
        filename,
        status: 'modified',
        additions: 1,
        deletions: 0,
        changes: 1,
      })),
    });
    return true;
  }

  return false;
}
export async function startMockGitHub(): Promise<void> {
  if (mockServer) return;
  resetUpstreamCalls();

  mockServer = createServer((req: IncomingMessage, res: ServerResponse) => {
    const { pathname, searchParams } = parseUrl(req.url ?? '/');
    const method = req.method ?? 'GET';

    // Auth probe is not counted as a repo upstream call for spy assertions.
    if (pathname === '/user' && method === 'GET') {
      send(res, 200, {
        login: 'test-user',
        name: 'Test User',
        id: 1,
      }, { 'x-oauth-scopes': 'repo, read:org' });
      return;
    }

    upstreamCalls.push({ method, pathname });

    if (fixtureEnabled && method === 'GET' && pathname === '/user/repos') {
      send(res, 200, FIXTURE_REPOS.map((r) => ({
        name: r.name,
        full_name: r.full_name,
        private: r.private,
        default_branch: r.default_branch,
        owner: { login: r.owner },
      })));
      return;
    }

    if (fixtureEnabled && method === 'GET' && handleFixture(pathname, searchParams, res)) {
      return;
    }

    send(res, 404, { message: 'Not Found' });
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
  fixtureEnabled = false;
  resetUpstreamCalls();
}
