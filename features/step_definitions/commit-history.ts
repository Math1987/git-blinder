import { When, Then } from '@cucumber/cucumber';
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

When(
  'the operator lists commits for perimeter {string} on branch {string}',
  async function (id: string, branch: string) {
    await runCli([
      'perimeter', 'commits', 'list', id,
      '--branch', branch,
      '--url', baseUrl(),
    ]);
  },
);

When(
  'the operator shows commit {string} for perimeter {string} on branch {string}',
  async function (sha: string, id: string, branch: string) {
    await runCli([
      'perimeter', 'commits', 'show', id, sha,
      '--branch', branch,
      '--url', baseUrl(),
    ]);
  },
);

Then('the commit list contains {string}', function (sha: string) {
  assert.strictEqual(world.lastExitCode, 0, `commits list failed: ${world.lastStderr}`);
  const output = world.lastStdout ?? '';
  assert.ok(
    output.split('\n').some((line) => line.trim().startsWith(sha)),
    `Expected commit "${sha}" in:\n${output}`,
  );
});

Then('the commit list does not contain {string}', function (sha: string) {
  assert.strictEqual(world.lastExitCode, 0, `commits list failed: ${world.lastStderr}`);
  const output = world.lastStdout ?? '';
  const listed = output.split('\n').some((line) => {
    const trimmed = line.trim();
    return trimmed === sha || trimmed.startsWith(`${sha} `);
  });
  assert.ok(!listed, `Expected commit "${sha}" absent from:\n${output}`);
});

Then('the commit file list contains {string}', function (filename: string) {
  assert.strictEqual(world.lastExitCode, 0, `commits show failed: ${world.lastStderr}`);
  const output = world.lastStdout ?? '';
  assert.ok(
    output.split('\n').some((line) => line.trim() === filename || line.trim().endsWith(filename)),
    `Expected file "${filename}" in:\n${output}`,
  );
});

Then('the commit file list does not contain {string}', function (filename: string) {
  assert.strictEqual(world.lastExitCode, 0, `commits show failed: ${world.lastStderr}`);
  const output = world.lastStdout ?? '';
  const listed = output.split('\n').some((line) => {
    const trimmed = line.trim();
    return trimmed === filename || trimmed.endsWith(` ${filename}`);
  });
  assert.ok(!listed, `Expected file "${filename}" absent from:\n${output}`);
});

Then('the output includes omitted_count equal to {int}', function (n: number) {
  assert.strictEqual(world.lastExitCode, 0, `commits show failed: ${world.lastStderr}`);
  const output = world.lastStdout ?? '';
  assert.ok(
    output.includes(`Omitted: ${n}`),
    `Expected omitted_count ${n} in:\n${output}`,
  );
});

Then('the error message says the commit was not found', function () {
  const output = (world.lastStderr ?? '') + (world.lastStdout ?? '');
  assert.ok(/not found/i.test(output), `Expected not-found error, got: ${output}`);
});
