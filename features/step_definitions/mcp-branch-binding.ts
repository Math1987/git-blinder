import { When, Then } from '@cucumber/cucumber';
import { strict as assert } from 'node:assert';
import { world, baseUrl } from './support/world.js';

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

When(/^the operator requests GET \/mcp\/([^/\s]+)\/(.+)$/, async function (id: string, branchPath: string) {
  const branch = branchPath.replace(/\/$/, '');
  const res = await fetch(`${baseUrl()}/mcp/${id}/${branch}`);
  world.lastResponse = {
    status: res.status,
    body: await res.json().catch(() => ({})),
  };
});

When(/^an MCP client calls tools\/list on \/mcp\/([^/\s]+)\/(.+)$/, async function (id: string, branchPath: string) {
  const branch = branchPath.replace(/\/$/, '');
  const res = await fetch(`${baseUrl()}/mcp/${id}/${branch}`, {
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

When(
  /^an MCP client calls get_file on \/mcp\/([^/\s]+)(?:\/([^/\s]+))? with path "([^"]*)"$/,
  async function (id: string, branch: string | undefined, path: string) {
    const url = branch
      ? `${baseUrl()}/mcp/${id}/${branch}`
      : `${baseUrl()}/mcp/${id}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: 'get_file',
          arguments: { path },
        },
      }),
    });
    const raw = await res.text();
    world.lastResponse = {
      status: res.status,
      body: parseMcpResponse(raw),
      raw,
    };
  },
);

Then('the response bound branch is {string}', function (branch: string) {
  assert.strictEqual(
    world.lastResponse?.body?.branch,
    branch,
    `Expected bound branch "${branch}", got: ${JSON.stringify(world.lastResponse?.body)}`,
  );
});

Then('the error message says the branch is not allowed on the perimeter', function () {
  const error = world.lastResponse?.body?.error ?? '';
  assert.ok(/not allowed/i.test(error), `Expected not-allowed error, got: ${error}`);
});

Then('the file content contains {string}', function (snippet: string) {
  const body = world.lastResponse?.body as any;
  const text =
    body?.result?.content?.[0]?.text
    ?? body?.content?.[0]?.text
    ?? JSON.stringify(body);
  assert.ok(
    String(text).includes(snippet),
    `Expected file content to include "${snippet}", got: ${text}`,
  );
});

Then('the file content does not contain {string}', function (snippet: string) {
  const body = world.lastResponse?.body as any;
  const text =
    body?.result?.content?.[0]?.text
    ?? body?.content?.[0]?.text
    ?? JSON.stringify(body);
  assert.ok(
    !String(text).includes(snippet),
    `Expected file content to omit "${snippet}", got: ${text}`,
  );
});
