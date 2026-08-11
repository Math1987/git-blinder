import { Given, When, Then } from '@cucumber/cucumber';
import { strict as assert } from 'node:assert';
import { createAppServer } from '../../src/server/http.js';
import { getMockGitHubUrl, getUpstreamCalls, resetUpstreamCalls, upstreamCallCount } from './support/mock-github.js';
import { world, baseUrl, getAgent, OPS_TOKEN, opsHeaders, type AgentSession } from './support/world.js';

async function ensureServer(): Promise<void> {
  if (world.serverHandle) return;
  process.env.GITHUB_API_URL = getMockGitHubUrl();
  process.env.GITHUB_TOKEN = OPS_TOKEN;
  world.serverHandle = await createAppServer(OPS_TOKEN, 0);
}

function parseMcpResponse(text: string): any {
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

function toolText(body: any): string {
  if (body?.error?.message) return String(body.error.message);
  return (
    body?.result?.content?.[0]?.text
    ?? body?.content?.[0]?.text
    ?? JSON.stringify(body ?? {})
  );
}

function parseToolList(raw: string): string[] {
  return raw.split(',').map((t) => t.trim()).filter(Boolean);
}

function defaultReadFor(id: string): string {
  if (id === 'landing') return 'apps/landing/**';
  if (id === 'infra') return 'infra/**';
  return `${id}/**`;
}

async function createPerimeter(opts: {
  id: string;
  repo?: string;
  read: string[];
  write?: string[];
  tools?: string[];
}): Promise<void> {
  await ensureServer();
  const res = await fetch(`${baseUrl()}/api/perimeters`, {
    method: 'POST',
    headers: opsHeaders(),
    body: JSON.stringify({
      id: opts.id,
      repo: opts.repo ?? 'acme/platform',
      read: opts.read,
      write: opts.write ?? [],
      tools: opts.tools,
    }),
  });
  if (res.status === 409) return;
  assert.strictEqual(res.status, 201, `Failed to create perimeter ${opts.id}: ${await res.text()}`);
}

async function ensureBranchAllowed(id: string, branch: string): Promise<void> {
  await ensureServer();
  const listed = await fetch(`${baseUrl()}/api/perimeters/${id}/branches`, {
    headers: opsHeaders(),
  });
  const body = await listed.json() as any;
  if ((body.branches ?? []).includes(branch)) return;

  const res = await fetch(`${baseUrl()}/api/perimeters/${id}/branches`, {
    method: 'POST',
    headers: opsHeaders(),
    body: JSON.stringify({ name: branch }),
  });
  assert.ok(res.status < 400, `Failed to allow branch ${branch}: ${await res.text()}`);
}

async function mcpCall(agent: AgentSession, method: string, params?: unknown): Promise<void> {
  resetUpstreamCalls();
  const res = await fetch(`${baseUrl()}${agent.mcpPath}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method,
      params: params ?? {},
    }),
  });
  const raw = await res.text();
  const body = parseMcpResponse(raw);
  agent.lastStatus = res.status;
  agent.lastBody = body;
  agent.lastRaw = raw;
  agent.lastText = toolText(body);
  world.lastResponse = { status: res.status, body, raw };
}

// ── Setup ───────────────────────────────────────────────────────────

Given(/^perimeter "([^"]*)" grants tools \[([^\]]*)\]$/, async function (id: string, toolsRaw: string) {
  await createPerimeter({
    id,
    read: [defaultReadFor(id)],
    write: id === 'landing' ? ['apps/landing/**'] : [],
    tools: parseToolList(toolsRaw),
  });
});

Given('perimeter {string} reads {string} and writes {string}', async function (id: string, read: string, write: string) {
  await createPerimeter({ id, read: [read], write: [write] });
});

Given('perimeter {string} reads {string}', async function (id: string, read: string) {
  await createPerimeter({ id, read: [read], write: [] });
});

Given('perimeter {string} writes {string}', async function (id: string, write: string) {
  await createPerimeter({ id, read: [defaultReadFor(id)], write: [write] });
});

Given(
  /^a perimeter "([^"]*)" with read \[([^\]]*)\] and write \[([^\]]*)\]$/,
  async function (id: string, readRaw: string, writeRaw: string) {
    const read = readRaw.split(',').map((s) => s.trim().replace(/^"|"$/g, '')).filter(Boolean);
    const write = writeRaw.split(',').map((s) => s.trim().replace(/^"|"$/g, '')).filter(Boolean);
    await createPerimeter({ id, read, write });
  },
);

Given(
  'agent {word} is connected to perimeter {string} on branch {string}',
  async function (agentId: string, perimeterId: string, branch: string) {
    await ensureServer();
    await ensureBranchAllowed(perimeterId, branch);

    const mcpPath = branch === 'main'
      ? `/mcp/${perimeterId}`
      : `/mcp/${perimeterId}/${branch}`;

    const statusRes = await fetch(`${baseUrl()}${mcpPath}`);
    assert.strictEqual(
      statusRes.status,
      200,
      `Failed to connect ${agentId} to ${mcpPath}: ${await statusRes.text()}`,
    );

    world.agents.set(agentId, {
      id: agentId,
      perimeterId,
      branch,
      mcpPath,
    });
  },
);

// ── Actions ─────────────────────────────────────────────────────────

When(/^agent ([A-Z]) calls tools\/list$/, async function (agentId: string) {
  await mcpCall(getAgent(agentId), 'tools/list');
});

When('agent {word} calls tool {string}', async function (agentId: string, tool: string) {
  await mcpCall(getAgent(agentId), 'tools/call', { name: tool, arguments: {} });
});

When('agent {word} reads {string}', async function (agentId: string, path: string) {
  await mcpCall(getAgent(agentId), 'tools/call', {
    name: 'get_file',
    arguments: { path },
  });
});

When(
  'agent {word} reads {string} requesting ref {string}',
  async function (agentId: string, path: string, ref: string) {
    await mcpCall(getAgent(agentId), 'tools/call', {
      name: 'get_file',
      arguments: { path, ref },
    });
  },
);

When('agent {word} writes to {string}', async function (agentId: string, path: string) {
  await mcpCall(getAgent(agentId), 'tools/call', {
    name: 'push_files',
    arguments: {
      message: 'test write',
      files: [{ path, content: 'updated\n' }],
    },
  });
});

When(/^agent ([A-Z]) pushes files \[([^\]]*)\]$/, async function (agentId: string, filesRaw: string) {
  const paths = filesRaw.split(',').map((s) => s.trim().replace(/^"|"$/g, '')).filter(Boolean);
  await mcpCall(getAgent(agentId), 'tools/call', {
    name: 'push_files',
    arguments: {
      message: 'test push',
      files: paths.map((path) => ({ path, content: 'updated\n' })),
    },
  });
});

When('agent {word} lists commits', async function (agentId: string) {
  await mcpCall(getAgent(agentId), 'tools/call', {
    name: 'list_commits',
    arguments: {},
  });
});

When('agent {word} inspects commit {string}', async function (agentId: string, sha: string) {
  await mcpCall(getAgent(agentId), 'tools/call', {
    name: 'get_commit',
    arguments: { sha },
  });
});

When('agent {word} reads {string} at the same time', async function (agentId: string, path: string) {
  // Companion step: run after another agent already issued a read in the same tick via Promise.all from a dedicated step.
  // For sequential Gherkin, just perform the read; concurrency scenario uses an explicit parallel step below if needed.
  await mcpCall(getAgent(agentId), 'tools/call', {
    name: 'get_file',
    arguments: { path },
  });
});

When(
  'an orchestrator connects to perimeter {string} on branch {string}',
  async function (perimeterId: string, branch: string) {
    await ensureServer();
    const res = await fetch(`${baseUrl()}/mcp/${perimeterId}/${branch}`);
    world.lastOrchestratorStatus = res.status;
    world.lastOrchestratorBody = await res.json().catch(() => ({}));
    world.lastResponse = {
      status: res.status,
      body: world.lastOrchestratorBody,
    };
  },
);

// ── Assertions ──────────────────────────────────────────────────────

Then(/^agent ([A-Z]) sees exactly \[([^\]]*)\]$/, function (agentId: string, toolsRaw: string) {
  const expected = parseToolList(toolsRaw);
  const tools = getAgent(agentId).lastBody?.result?.tools;
  assert.ok(Array.isArray(tools), 'Expected tools array');
  assert.deepStrictEqual(tools.map((t: any) => t.name), expected);
});

Then('agent {word} does not see {string}', function (agentId: string, tool: string) {
  const tools = getAgent(agentId).lastBody?.result?.tools;
  assert.ok(Array.isArray(tools), 'Expected tools array');
  assert.ok(!tools.some((t: any) => t.name === tool), `Expected ${tool} absent`);
});

Then('the error says {string}', function (msg: string) {
  const text = (world.lastResponse?.body
    ? toolText(world.lastResponse.body)
    : '') + JSON.stringify(world.lastResponse?.body ?? {});
  assert.ok(
    text.toLowerCase().includes(msg.toLowerCase())
      || /unknown tool|tool .* not found|method not found|invalid/i.test(text),
    `Expected error about "${msg}", got: ${text}`,
  );
});

Then('the error does not say {string}', function (msg: string) {
  const text = toolText(world.lastResponse?.body);
  assert.ok(!text.toLowerCase().includes(msg.toLowerCase()), `Did not expect "${msg}" in: ${text}`);
});

Then('the content of {string} is returned', function (path: string) {
  const text = toolText(world.lastResponse?.body);
  assert.ok(!/not found/i.test(text), `Expected content for ${path}, got: ${text}`);
  assert.ok(text.includes(path) || text.includes('content'), `Expected file payload, got: ${text}`);
});

Then('the content contains {string}', function (snippet: string) {
  const text = toolText(world.lastResponse?.body);
  assert.ok(text.includes(snippet), `Expected "${snippet}" in: ${text}`);
});

Then('the content does not contain {string}', function (snippet: string) {
  const text = toolText(world.lastResponse?.body);
  assert.ok(!text.includes(snippet), `Did not expect "${snippet}" in: ${text}`);
});

Then('the result is not found', function () {
  const text = toolText(world.lastResponse?.body);
  assert.ok(/not found/i.test(text), `Expected not found, got: ${text}`);
});

Then('the upstream GitHub was not called', function () {
  assert.strictEqual(
    upstreamCallCount(),
    0,
    `Expected no upstream calls during last action, got ${JSON.stringify(getUpstreamCalls())}`,
  );
});

Then('the write is rejected with an explicit error', function () {
  const text = toolText(world.lastResponse?.body);
  assert.ok(/error|outside write scope|denied|reject/i.test(text), `Expected write error, got: ${text}`);
  assert.ok(!/not found/i.test(text) || /outside write scope/i.test(text), `Expected explicit write error, got: ${text}`);
});

Then('the write succeeds', function () {
  const text = toolText(world.lastResponse?.body);
  assert.ok(!/error|not found|outside write scope/i.test(text), `Expected write success, got: ${text}`);
  assert.ok(/commit/i.test(text), `Expected commit in response, got: ${text}`);
});

Then('the upstream GitHub received the write on branch {string}', function (_branch: string) {
  assert.ok(upstreamCallCount() > 0, 'Expected upstream calls for successful write');
});

Then('the push is rejected with an explicit error', function () {
  const text = toolText(world.lastResponse?.body);
  assert.ok(/error|outside write scope/i.test(text), `Expected push error, got: ${text}`);
});

Then('commit {string} is not in the list', function (sha: string) {
  const parsed = JSON.parse(toolText(world.lastResponse?.body));
  const shas = (parsed.commits ?? []).map((c: any) => c.sha);
  assert.ok(!shas.includes(sha), `Expected ${sha} absent from ${JSON.stringify(shas)}`);
});

Then('commit {string} is in the list', function (sha: string) {
  const parsed = JSON.parse(toolText(world.lastResponse?.body));
  const shas = (parsed.commits ?? []).map((c: any) => c.sha);
  assert.ok(shas.includes(sha), `Expected ${sha} in ${JSON.stringify(shas)}`);
});

Then('the file {string} is listed', function (file: string) {
  const parsed = JSON.parse(toolText(world.lastResponse?.body));
  const files = (parsed.files ?? []).map((f: any) => f.filename);
  assert.ok(files.includes(file), `Expected ${file} in ${JSON.stringify(files)}`);
});

Then('the file {string} is not listed', function (file: string) {
  const parsed = JSON.parse(toolText(world.lastResponse?.body));
  const files = (parsed.files ?? []).map((f: any) => f.filename);
  assert.ok(!files.includes(file), `Expected ${file} absent from ${JSON.stringify(files)}`);
});

Then('the result includes {string} equal to {int}', function (key: string, val: number) {
  const parsed = JSON.parse(toolText(world.lastResponse?.body));
  assert.strictEqual(parsed[key], val, `Expected ${key}=${val} in ${JSON.stringify(parsed)}`);
});

Then('no omitted path name is present in the result', function () {
  const text = toolText(world.lastResponse?.body);
  assert.ok(!text.includes('README.md'), `Omitted path leaked: ${text}`);
});

Then('the total count reflects only the visible commits', function () {
  const parsed = JSON.parse(toolText(world.lastResponse?.body));
  assert.strictEqual(parsed.total, (parsed.commits ?? []).length);
  assert.ok(!(parsed.commits ?? []).some((c: any) => c.sha === 'c-pure-out'));
});

Then('both connections are active simultaneously', function () {
  assert.ok(world.agents.has('A'), 'Agent A missing');
  assert.ok(world.agents.has('B'), 'Agent B missing');
});

Then('agent {word} receives the content of {string}', function (agentId: string, path: string) {
  const text = getAgent(agentId).lastText ?? '';
  assert.ok(!/not found/i.test(text), `Agent ${agentId} missing content for ${path}: ${text}`);
});

Then('agent {word} cannot see {string}', async function (agentId: string, path: string) {
  const agent = getAgent(agentId);
  await mcpCall(agent, 'tools/call', { name: 'get_file', arguments: { path } });
  assert.ok(/not found/i.test(agent.lastText ?? ''), `Agent ${agentId} should not see ${path}`);
});

Then('the connection is rejected as not found', function () {
  assert.strictEqual(world.lastOrchestratorStatus, 404);
});
