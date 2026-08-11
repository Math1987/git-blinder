import { describe, it, expect } from 'vitest';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

describe('git-blinder serve — token validation', () => {
  it('exits with error when no token is provided', async () => {
    const proc = spawn(
      'npx', ['tsx', 'src/cli/index.ts', 'serve'],
      { cwd: process.cwd(), stdio: 'pipe' },
    );

    let stderr = '';
    proc.stderr?.on('data', (chunk: Buffer) => { stderr += chunk.toString(); });

    const [code] = await once(proc, 'exit');
    expect(code).not.toBe(0);
    expect(stderr.toLowerCase()).toContain('token');
  });

  it('exits with error when an invalid token is provided', async () => {
    const proc = spawn(
      'npx', ['tsx', 'src/cli/index.ts', 'serve', '--token', 'ghp_invalid_fake_token_12345'],
      { cwd: process.cwd(), stdio: 'pipe' },
    );

    let stderr = '';
    proc.stderr?.on('data', (chunk: Buffer) => { stderr += chunk.toString(); });

    const [code] = await once(proc, 'exit');
    expect(code).not.toBe(0);
    expect(stderr.toLowerCase()).toContain('token');
    expect(stderr.toLowerCase()).toMatch(/invalid|expired|failed/);
  });
});

describe('git-blinder tools', () => {
  it('lists all available tools', async () => {
    const proc = spawn(
      'npx', ['tsx', 'src/cli/index.ts', 'tools'],
      { cwd: process.cwd(), stdio: 'pipe' },
    );

    let stdout = '';
    proc.stdout?.on('data', (chunk: Buffer) => { stdout += chunk.toString(); });

    const [code] = await once(proc, 'exit');
    expect(code).toBe(0);
    expect(stdout).toContain('get_tree');
    expect(stdout).toContain('get_file');
    expect(stdout).toContain('get_files');
    expect(stdout).toContain('push_files');
    expect(stdout).toContain('list_branches');
    expect(stdout).toContain('list_commits');
    expect(stdout).toContain('get_commit');
    expect(stdout).toContain('compare');
    expect(stdout).toContain('8 tools total');
  });
});
