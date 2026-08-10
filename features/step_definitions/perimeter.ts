import { Given, When, Then } from '@cucumber/cucumber';
import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createAppServer } from '../../src/server/http.js';
import { getMockGitHubUrl } from './support/mock-github.js';
import { world, baseUrl } from './support/world.js';

async function ensureServer(): Promise<void> {
  if (world.serverHandle) return;
  process.env.GITHUB_API_URL = getMockGitHubUrl();
  world.serverHandle = await createAppServer('fake_test_token', 0);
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

async function createViaCli(
  id: string,
  repo: string,
  read: string,
  write?: string,
): Promise<void> {
  await ensureServer();
  const args = [
    'perimeter', 'create', id,
    '--repo', repo,
    '--read', read,
    '--url', baseUrl(),
  ];
  if (write) args.push('--write', write);
  await runCli(args);
}

Given('perimeter {string} already exists on repo {string}', async function (id: string, repo: string) {
  await createViaCli(id, repo, `${id}/**`);
  assert.ok(
    world.lastExitCode === 0 || (world.lastStderr ?? '').toLowerCase().includes('already exists'),
    `Failed to seed perimeter via CLI: ${world.lastStderr}`,
  );
});

Given(
  'perimeter {string} already exists on repo {string} with read {string}',
  async function (id: string, repo: string, read: string) {
    await createViaCli(id, repo, read);
    assert.strictEqual(world.lastExitCode, 0, `Failed to seed perimeter via CLI: ${world.lastStderr}`);
  },
);

When(
  'the operator creates perimeter {string} on repo {string} with read {string} and write {string}',
  async function (id: string, repo: string, read: string, write: string) {
    await createViaCli(id, repo, read, write);
    if (world.lastExitCode !== 0) {
      world.lastCreateError = (world.lastStderr ?? '') + (world.lastStdout ?? '');
    }
  },
);

When(
  'the operator creates perimeter {string} on repo {string} with read {string}',
  async function (id: string, repo: string, read: string) {
    await createViaCli(id, repo, read);
    if (world.lastExitCode !== 0) {
      world.lastCreateError = (world.lastStderr ?? '') + (world.lastStdout ?? '');
    }
  },
);

When('the operator lists perimeters', async function () {
  await ensureServer();
  await runCli(['perimeter', 'list', '--url', baseUrl()]);
  assert.strictEqual(world.lastExitCode, 0, `list failed: ${world.lastStderr}`);
});

When('the operator shows perimeter {string}', async function (id: string) {
  await ensureServer();
  await runCli(['perimeter', 'show', id, '--url', baseUrl()]);
  assert.strictEqual(world.lastExitCode, 0, `show failed: ${world.lastStderr}`);
});

Then('the creation fails with {string}', function (snippet: string) {
  assert.notStrictEqual(world.lastExitCode, 0, 'Expected create to fail');
  const output = (world.lastCreateError ?? '') + (world.lastStderr ?? '') + (world.lastStdout ?? '');
  assert.ok(
    output.toLowerCase().includes(snippet.toLowerCase()),
    `Expected error containing "${snippet}", got: ${output}`,
  );
});

Then('the list contains {string} and {string}', function (a: string, b: string) {
  const output = world.lastStdout ?? '';
  assert.ok(output.includes(a), `Expected list to contain "${a}", got: ${output}`);
  assert.ok(output.includes(b), `Expected list to contain "${b}", got: ${output}`);
});

Then('the output includes repo {string}', function (repo: string) {
  const output = world.lastStdout ?? '';
  assert.ok(output.includes(repo), `Expected output to include repo "${repo}", got: ${output}`);
});

Then('the output includes read glob {string}', function (glob: string) {
  const output = world.lastStdout ?? '';
  assert.ok(output.includes(glob), `Expected output to include read glob "${glob}", got: ${output}`);
});

Then('the output includes write glob {string}', function (glob: string) {
  const output = world.lastStdout ?? '';
  assert.ok(output.includes(glob), `Expected output to include write glob "${glob}", got: ${output}`);
});

Then('the output shows no write glob', function () {
  const output = world.lastStdout ?? '';
  assert.ok(
    /write:\s*\(none\)/i.test(output) || /write:\s*$/m.test(output),
    `Expected empty write in CLI output, got: ${output}`,
  );
});
