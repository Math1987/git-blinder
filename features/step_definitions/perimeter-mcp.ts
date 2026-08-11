import { Given, When, Then } from '@cucumber/cucumber';
import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createAppServer } from '../../src/server/http.js';
import { getMockGitHubUrl } from './support/mock-github.js';
import { world, baseUrl, OPS_TOKEN } from './support/world.js';

async function ensureServer(): Promise<void> {
  if (world.serverHandle) return;
  process.env.GITHUB_API_URL = getMockGitHubUrl();
  process.env.GITHUB_TOKEN = OPS_TOKEN;
  world.serverHandle = await createAppServer(OPS_TOKEN, 0);
}

function parseToolList(raw: string): string[] {
  return raw.split(',').map((t) => t.trim()).filter(Boolean);
}

function parseMcpResponse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    /* SSE */
  }
  for (const line of text.split('\n')) {
    if (line.startsWith('data: ')) {
      return JSON.parse(line.slice(6));
    }
  }
  throw new Error(`No MCP payload in response: ${text}`);
}

async function runCli(args: string[]): Promise<void> {
  const proc = spawn('npx', ['tsx', 'src/cli/index.ts', ...args], {
    cwd: process.cwd(),
    stdio: 'pipe',
  });

  let stdout = '';
  let stderr = '';
  proc.stdout?.on('data', (chunk: Buffer) => { stdout += chunk.toString(); });
  proc.stderr?.on('data', (chunk: Buffer) => { stderr += chunk.toString(); });

  const [code] = await once(proc, 'exit');
  world.lastExitCode = code as number;
  world.lastStdout = stdout;
  world.lastStderr = stderr;
}

Given(
  /^perimeter "([^"]*)" already exists on repo "([^"]*)" granting tools \[([^\]]*)\]$/,
  async function (id: string, repo: string, toolsRaw: string) {
    await ensureServer();
    const tools = parseToolList(toolsRaw);
    await runCli([
      'perimeter', 'create', id,
      '--repo', repo,
      '--read', `${id}/**`,
      '--tools', tools.join(','),
      '--url', baseUrl(),
    ]);
    assert.strictEqual(world.lastExitCode, 0, `Failed to seed perimeter with tools: ${world.lastStderr}`);
  },
);

When(/^the operator requests GET \/mcp\/([^/\s]+)$/, async function (id: string) {
  await ensureServer();
  const res = await fetch(`${baseUrl()}/mcp/${id}`);
  world.lastResponse = {
    status: res.status,
    body: await res.json().catch(() => ({})),
  };
});

When(/^an MCP client calls tools\/list on \/mcp\/([^/\s]+)$/, async function (id: string) {
  await ensureServer();
  const res = await fetch(`${baseUrl()}/mcp/${id}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
  });
  const raw = await res.text();
  world.lastResponse = {
    status: res.status,
    body: parseMcpResponse(raw),
    raw,
  };
});

Then('the response perimeter id is {string}', function (id: string) {
  assert.strictEqual(world.lastResponse?.body?.perimeter?.id, id);
});

Then('the response perimeter repo is {string}', function (repo: string) {
  assert.strictEqual(world.lastResponse?.body?.perimeter?.repo, repo);
});

Then('the response status is {int}', function (status: number) {
  assert.strictEqual(world.lastResponse?.status, status);
});

Then('the perimeters list contains {string} and {string}', function (a: string, b: string) {
  const list = world.lastResponse?.body?.perimeters;
  assert.ok(Array.isArray(list), `Expected perimeters array, got ${JSON.stringify(world.lastResponse?.body)}`);
  assert.ok(list.includes(a), `Expected "${a}" in ${JSON.stringify(list)}`);
  assert.ok(list.includes(b), `Expected "${b}" in ${JSON.stringify(list)}`);
});

Then(/^the tool list is exactly \[([^\]]*)\]$/, function (toolsRaw: string) {
  const expected = parseToolList(toolsRaw);
  const tools = world.lastResponse?.body?.result?.tools;
  assert.ok(Array.isArray(tools), 'Expected tools array in MCP response');
  const names = tools.map((t: any) => t.name);
  assert.deepStrictEqual(names, expected);
});

Then('the tool list does not contain {string}', function (name: string) {
  const tools = world.lastResponse?.body?.result?.tools;
  assert.ok(Array.isArray(tools), 'Expected tools array');
  const names = tools.map((t: any) => t.name);
  assert.ok(!names.includes(name), `Expected "${name}" absent, got ${JSON.stringify(names)}`);
});

Then('the tool list contains {string}', function (name: string) {
  const tools = world.lastResponse?.body?.result?.tools;
  assert.ok(Array.isArray(tools), 'Expected tools array');
  const names = tools.map((t: any) => t.name);
  assert.ok(names.includes(name), `Expected "${name}" present, got ${JSON.stringify(names)}`);
});

Then('no perimeter tool filtering is applied', function () {
  const tools = world.lastResponse?.body?.result?.tools;
  assert.ok(Array.isArray(tools), 'Expected tools array');
  assert.strictEqual(tools.length, 8, `Expected 8 tools (no tool subset), got ${tools.length}`);
});

Then('branch discovery tools are hidden from the perimeter', function () {
  const tools = world.lastResponse?.body?.result?.tools;
  assert.ok(Array.isArray(tools), 'Expected tools array');
  const names = tools.map((t: any) => t.name);
  assert.ok(!names.includes('list_branches'), `Expected list_branches hidden, got ${JSON.stringify(names)}`);
  assert.ok(!names.includes('compare'), `Expected compare hidden, got ${JSON.stringify(names)}`);
  assert.strictEqual(tools.length, 6, `Expected 6 perimeter agent tools, got ${tools.length}`);
});

When('the operator deletes perimeter {string}', async function (id: string) {
  await ensureServer();
  await runCli(['perimeter', 'delete', id, '--url', baseUrl()]);
  if (world.lastExitCode !== 0) {
    world.lastCreateError = (world.lastStderr ?? '') + (world.lastStdout ?? '');
  }
});

Then('the deletion fails with {string}', function (snippet: string) {
  assert.notStrictEqual(world.lastExitCode, 0, 'Expected delete to fail');
  const output = (world.lastCreateError ?? '') + (world.lastStderr ?? '') + (world.lastStdout ?? '');
  assert.ok(
    output.toLowerCase().includes(snippet.toLowerCase()),
    `Expected error containing "${snippet}", got: ${output}`,
  );
});

Then('the perimeters list does not contain {string}', function (id: string) {
  const list = world.lastResponse?.body?.perimeters;
  assert.ok(Array.isArray(list), `Expected perimeters array, got ${JSON.stringify(world.lastResponse?.body)}`);
  assert.ok(!list.includes(id), `Expected "${id}" absent from ${JSON.stringify(list)}`);
});

Then('the perimeters list contains {string}', function (id: string) {
  const list = world.lastResponse?.body?.perimeters;
  assert.ok(Array.isArray(list), `Expected perimeters array, got ${JSON.stringify(world.lastResponse?.body)}`);
  assert.ok(list.includes(id), `Expected "${id}" in ${JSON.stringify(list)}`);
});
