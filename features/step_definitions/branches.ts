import { Given, When, Then } from '@cucumber/cucumber';
import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { enableStandardFixture } from './support/mock-github.js';
import { world, baseUrl } from './support/world.js';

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

Given('the repository {string} with the standard fixture', function (_repo: string) {
  enableStandardFixture();
});

When('the operator lists branches for repo {string}', async function (repo: string) {
  await runCli(['branches', 'list', '--repo', repo, '--url', baseUrl()]);
});

When('the operator lists repositories', async function () {
  await runCli(['repos', 'list', '--url', baseUrl()]);
});

Then('the branch list contains {string}', function (name: string) {
  assert.strictEqual(world.lastExitCode, 0, `branches list failed: ${world.lastStderr}`);
  const output = world.lastStdout ?? '';
  assert.ok(output.includes(name), `Expected branch "${name}" in output:\n${output}`);
});

Then('the repository list contains {string}', function (name: string) {
  assert.strictEqual(world.lastExitCode, 0, `repos list failed: ${world.lastStderr}`);
  const output = world.lastStdout ?? '';
  assert.ok(output.includes(name), `Expected repository "${name}" in output:\n${output}`);
});

Then('the default branch is {string}', function (name: string) {
  assert.strictEqual(world.lastExitCode, 0, `branches list failed: ${world.lastStderr}`);
  const output = world.lastStdout ?? '';
  assert.ok(
    output.includes(`Default branch: ${name}`),
    `Expected default branch "${name}" in output:\n${output}`,
  );
});

Then('the error message says the repository was not found', function () {
  const output = (world.lastStderr ?? '') + (world.lastStdout ?? '');
  assert.ok(
    /not found/i.test(output),
    `Expected repository-not-found error, got: ${output}`,
  );
});
