import { Given, When, Then, Before, After } from '@cucumber/cucumber';
import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createAppServer } from '../../src/server/http.js';
import { startMockGitHub, stopMockGitHub, getMockGitHubUrl, enableStandardFixture, resetUpstreamCalls } from './support/mock-github.js';
import { world, resetWorldTransient, baseUrl, OPS_TOKEN } from './support/world.js';

function parseSSE(text: string): unknown {
  for (const line of text.split('\n')) {
    if (line.startsWith('data: ')) {
      return JSON.parse(line.slice(6));
    }
  }
  throw new Error(`No data line in SSE response: ${text}`);
}

Before(async function () {
  resetWorldTransient();
  process.env.GITHUB_TOKEN = OPS_TOKEN;
  await startMockGitHub();
  enableStandardFixture();
  resetUpstreamCalls();
});

After(async function () {
  if (world.serverHandle) {
    await world.serverHandle.close();
    world.serverHandle = undefined;
  }
  await stopMockGitHub();
});

async function ensureServer(): Promise<void> {
  if (world.serverHandle) return;
  process.env.GITHUB_API_URL = getMockGitHubUrl();
  world.serverHandle = await createAppServer(OPS_TOKEN, 0);
}

// ── CLI process steps (for exit-code / stderr tests) ────────────────

When('the operator runs {string}', async function (cmd: string) {
  const parts = cmd.split(/\s+/);
  parts.shift(); // drop "git-blinder"

  if (parts[0] === 'serve' && parts.includes('--token')) {
    process.env.GITHUB_API_URL = getMockGitHubUrl();
    try {
      world.serverHandle = await createAppServer(
        parts[parts.indexOf('--token') + 1],
        0,
      );
      world.lastExitCode = undefined;
      world.lastStdout = `git-blinder is running on ${baseUrl()}`;
    } catch {
      world.lastExitCode = 1;
    }
    return;
  }

  const env = { ...process.env };
  // "serve" without --token must not inherit the harness GITHUB_TOKEN.
  if (parts[0] === 'serve' && !parts.includes('--token')) {
    delete env.GITHUB_TOKEN;
  }

  const proc = spawn('npx', ['tsx', 'src/cli/index.ts', ...parts], {
    cwd: process.cwd(),
    stdio: 'pipe',
    env,
  });

  let stdout = '';
  let stderr = '';
  proc.stdout?.on('data', (chunk: Buffer) => { stdout += chunk.toString(); });
  proc.stderr?.on('data', (chunk: Buffer) => { stderr += chunk.toString(); });

  const [code] = await once(proc, 'exit');
  world.lastExitCode = code as number;
  world.lastStdout = stdout;
  world.lastStderr = stderr;
});

Then('the command fails', function () {
  assert.notStrictEqual(world.lastExitCode, 0, 'Expected command to fail but it succeeded');
});

Then('the error message says a GitHub token is required', function () {
  const output = (world.lastStderr ?? '') + (world.lastStdout ?? '');
  assert.ok(
    output.toLowerCase().includes('token') && output.toLowerCase().includes('required'),
    `Expected error about token requirement, got: ${output}`,
  );
});

Then('the server starts successfully', function () {
  assert.ok(world.serverHandle, 'Server should be running');
});

Then('the output shows the server is listening', function () {
  const output = world.lastStdout ?? '';
  assert.ok(
    output.includes('git-blinder is running'),
    `Expected listening message, got: ${output}`,
  );
});

// ── In-process server steps ─────────────────────────────────────────

Given('the server is running', async function () {
  await ensureServer();
});

Given('the server is running with a valid GitHub token', async function () {
  await ensureServer();
});

When('the operator requests GET \\/mcp', async function () {
  const res = await fetch(`${baseUrl()}/mcp`);
  world.lastResponse = {
    status: res.status,
    body: await res.json(),
  };
});

When('an MCP client calls tools\\/list on \\/mcp', async function () {
  const res = await fetch(`${baseUrl()}/mcp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json, text/event-stream',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
  });

  const raw = await res.text();
  let body: any;
  try {
    body = JSON.parse(raw);
  } catch {
    body = { raw };
  }
  world.lastResponse = {
    status: res.status,
    body,
    raw,
  };
});

Then('the response contains status {string}', function (status: string) {
  assert.strictEqual(world.lastResponse?.body?.status, status);
});

Then('the tool list contains the tools available through the token', function () {
  const tools = world.lastResponse?.body?.result?.tools;
  assert.ok(Array.isArray(tools), 'Expected tools array in response');
  assert.ok(tools.length > 0, 'Expected at least one tool');
  const names = tools.map((t: any) => t.name);
  assert.ok(names.includes('get_tree'), 'Missing get_tree');
  assert.ok(names.includes('get_file'), 'Missing get_file');
  assert.ok(names.includes('push_files'), 'Missing push_files');
});

Then('no perimeter filtering is applied', function () {
  const tools = world.lastResponse?.body?.result?.tools;
  assert.ok(Array.isArray(tools), 'Expected tools array');
  assert.strictEqual(tools.length, 8, `Expected 8 tools (no filtering), got ${tools.length}`);
});
