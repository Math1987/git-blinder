import { Given, When, Then } from '@cucumber/cucumber';
import { strict as assert } from 'node:assert';
import { createAppServer } from '../../../src/server/http.js';
import { getMockGitHubUrl } from './mock-github.js';
import { world, baseUrl, OPS_TOKEN, opsHeaders } from './world.js';

async function ensureServer(): Promise<void> {
  if (world.serverHandle) return;
  process.env.GITHUB_API_URL = getMockGitHubUrl();
  process.env.GITHUB_TOKEN = OPS_TOKEN;
  world.serverHandle = await createAppServer(OPS_TOKEN, 0);
}

export async function postPerimeter(body: {
  id: string;
  repo: string;
  read?: string[];
  write?: string[];
  tools?: string[];
}): Promise<{ status: number; body: any }> {
  await ensureServer();
  const res = await fetch(`${baseUrl()}/api/perimeters`, {
    method: 'POST',
    headers: opsHeaders(),
    body: JSON.stringify({
      id: body.id,
      repo: body.repo,
      read: body.read ?? [],
      write: body.write ?? [],
      ...(body.tools ? { tools: body.tools } : {}),
    }),
  });
  return { status: res.status, body: await res.json() };
}

export async function getPerimeter(id: string): Promise<{ status: number; body: any }> {
  await ensureServer();
  const res = await fetch(`${baseUrl()}/api/perimeters/${id}`, {
    headers: opsHeaders(),
  });
  return { status: res.status, body: await res.json() };
}

export async function listPerimeters(): Promise<{ status: number; body: any }> {
  await ensureServer();
  const res = await fetch(`${baseUrl()}/api/perimeters`, {
    headers: opsHeaders(),
  });
  return { status: res.status, body: await res.json() };
}

Given(
  'the API already has perimeter {string} on repo {string} with read {string}',
  async function (id: string, repo: string, read: string) {
    const { status, body } = await postPerimeter({ id, repo, read: [read] });
    assert.ok(status === 201 || status === 409, `Failed to seed via API: ${JSON.stringify(body)}`);
  },
);

When(
  'the operator POSTs perimeter {string} on repo {string} with read {string} and write {string}',
  async function (id: string, repo: string, read: string, write: string) {
    world.lastResponse = await postPerimeter({ id, repo, read: [read], write: [write] });
  },
);

When(
  'the operator POSTs perimeter {string} on repo {string} with read {string}',
  async function (id: string, repo: string, read: string) {
    world.lastResponse = await postPerimeter({ id, repo, read: [read] });
  },
);

When('the operator GETs perimeter {string}', async function (id: string) {
  world.lastResponse = await getPerimeter(id);
});

When('the operator GETs \\/api\\/perimeters', async function () {
  world.lastResponse = await listPerimeters();
});

When('the operator GETs \\/api\\/perimeters without a token', async function () {
  await ensureServer();
  const res = await fetch(`${baseUrl()}/api/perimeters`);
  world.lastResponse = { status: res.status, body: await res.json() };
});

Then('the API responds with status {int}', function (status: number) {
  assert.strictEqual(world.lastResponse?.status, status);
});

Then('the API body has id {string}', function (id: string) {
  assert.strictEqual(world.lastResponse?.body?.id, id);
});

Then('the API body has read glob {string}', function (glob: string) {
  assert.ok(
    world.lastResponse?.body?.read?.includes(glob),
    `Expected read ${glob}, got ${JSON.stringify(world.lastResponse?.body?.read)}`,
  );
});

Then('the API body has write glob {string}', function (glob: string) {
  assert.ok(
    world.lastResponse?.body?.write?.includes(glob),
    `Expected write ${glob}, got ${JSON.stringify(world.lastResponse?.body?.write)}`,
  );
});

Then('the API body has no write globs', function () {
  const write = world.lastResponse?.body?.write;
  assert.ok(Array.isArray(write) && write.length === 0, `Expected empty write, got ${JSON.stringify(write)}`);
});

Then('the API error contains {string}', function (snippet: string) {
  const error = String(world.lastResponse?.body?.error ?? '');
  assert.ok(error.toLowerCase().includes(snippet.toLowerCase()), `Expected error containing "${snippet}", got: ${error}`);
});

Then('the API perimeters list contains {string} and {string}', function (a: string, b: string) {
  const ids = (world.lastResponse?.body?.perimeters ?? []).map((p: any) => p.id);
  assert.ok(ids.includes(a), `Expected ${a} in ${JSON.stringify(ids)}`);
  assert.ok(ids.includes(b), `Expected ${b} in ${JSON.stringify(ids)}`);
});
