import { Given, When, Then } from '@cucumber/cucumber';
import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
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

Given('branch {string} is allowed on perimeter {string}', async function (branch: string, id: string) {
  await runCli(['perimeter', 'branch', 'add', id, branch, '--url', baseUrl()]);
  assert.strictEqual(world.lastExitCode, 0, `Failed to allow branch: ${world.lastStderr}`);
});

When('the operator lists branches for perimeter {string}', async function (id: string) {
  await runCli(['perimeter', 'branch', 'list', id, '--url', baseUrl()]);
});

When('the operator adds branch {string} to perimeter {string}', async function (branch: string, id: string) {
  await runCli(['perimeter', 'branch', 'add', id, branch, '--url', baseUrl()]);
});

When('the operator removes branch {string} from perimeter {string}', async function (branch: string, id: string) {
  await runCli(['perimeter', 'branch', 'remove', id, branch, '--url', baseUrl()]);
});

Then('the perimeter branch list contains {string}', function (name: string) {
  assert.strictEqual(world.lastExitCode, 0, `branch list failed: ${world.lastStderr}`);
  const output = world.lastStdout ?? '';
  assert.ok(
    output.split('\n').some((line) => line.trim().startsWith(name)),
    `Expected branch "${name}" in:\n${output}`,
  );
});

Then('the perimeter branch list does not contain {string}', function (name: string) {
  assert.strictEqual(world.lastExitCode, 0, `branch list failed: ${world.lastStderr}`);
  const output = world.lastStdout ?? '';
  const listed = output.split('\n').some((line) => {
    const trimmed = line.trim();
    return trimmed === name || trimmed.startsWith(`${name} `) || trimmed.startsWith(`${name}(`);
  });
  assert.ok(!listed, `Expected branch "${name}" absent from:\n${output}`);
});

Then('the perimeter default branch is {string}', function (name: string) {
  assert.strictEqual(world.lastExitCode, 0, `branch list failed: ${world.lastStderr}`);
  const output = world.lastStdout ?? '';
  assert.ok(
    output.includes(`Default branch: ${name}`),
    `Expected default branch "${name}" in:\n${output}`,
  );
});

Then('the error message says the branch does not exist on GitHub', function () {
  const output = (world.lastStderr ?? '') + (world.lastStdout ?? '');
  assert.ok(/does not exist on GitHub/i.test(output), `Expected GitHub missing-branch error, got: ${output}`);
  assert.ok(/Create it on GitHub first/i.test(output), `Expected create-first hint, got: ${output}`);
});

Then('the error message says the default branch cannot be removed', function () {
  const output = (world.lastStderr ?? '') + (world.lastStdout ?? '');
  assert.ok(/cannot remove default branch/i.test(output), `Expected default-branch error, got: ${output}`);
});
