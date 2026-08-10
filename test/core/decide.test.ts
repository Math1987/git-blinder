import { describe, it, expect } from 'vitest';
import { decide, isToolVisible } from '../../src/core/decide.js';
import type { ResolvedPerimeter } from '../../src/config/schema.js';

function makePerimeter(overrides: Partial<ResolvedPerimeter> = {}): ResolvedPerimeter {
  return {
    id: 'test',
    repo: 'acme/platform',
    owner: 'acme',
    repoName: 'platform',
    read: ['infra/**'],
    write: ['infra/aws/**'],
    tools: null,
    defaultBranch: 'main',
    branches: ['main'],
    ...overrides,
  };
}

describe('decide — tool visibility', () => {
  it('allows a tool when tools is null (all tools)', () => {
    const v = decide(makePerimeter(), 'get_file', { path: 'infra/aws/a.tf' });
    expect(v.kind).toBe('allow');
  });

  it('allows a tool in the whitelist', () => {
    const v = decide(makePerimeter({ tools: ['get_file', 'list_branches'] }), 'get_file', { path: 'infra/aws/a.tf' });
    expect(v.kind).toBe('allow');
  });

  it('returns invisible for a tool NOT in the whitelist', () => {
    const v = decide(makePerimeter({ tools: ['get_file'] }), 'list_commits', {});
    expect(v.kind).toBe('invisible');
  });

  it('returns invisible for an unknown tool', () => {
    const v = decide(makePerimeter(), 'nonexistent_tool', {});
    expect(v.kind).toBe('invisible');
  });
});

describe('decide — read paths', () => {
  it('allows read within scope', () => {
    const v = decide(makePerimeter(), 'get_file', { path: 'infra/aws/a.tf' });
    expect(v.kind).toBe('allow');
  });

  it('returns invisible for read outside scope', () => {
    const v = decide(makePerimeter(), 'get_file', { path: 'apps/landing/page.tsx' });
    expect(v.kind).toBe('invisible');
  });

  it('returns invisible for read of root file outside scope', () => {
    const v = decide(makePerimeter(), 'get_file', { path: 'README.md' });
    expect(v.kind).toBe('invisible');
  });

  it('handles path with ../ traversal attempt', () => {
    const v = decide(makePerimeter(), 'get_file', { path: 'infra/../etc/passwd' });
    expect(v.kind).toBe('invisible');
  });

  it('denies invalid path', () => {
    const v = decide(makePerimeter(), 'get_file', { path: '../escape' });
    expect(v.kind).toBe('deny');
  });
});

describe('decide — write paths', () => {
  it('allows write within write scope', () => {
    const v = decide(makePerimeter(), 'push_files', {
      files: [{ path: 'infra/aws/a.tf', content: 'x' }],
    });
    expect(v.kind).toBe('allow');
  });

  it('denies write outside write scope', () => {
    const v = decide(makePerimeter(), 'push_files', {
      files: [{ path: 'infra/docs/runbook.md', content: 'x' }],
    });
    expect(v.kind).toBe('deny');
  });

  it('denies write to totally out-of-scope path', () => {
    const v = decide(makePerimeter(), 'push_files', {
      files: [{ path: 'apps/landing/page.tsx', content: 'x' }],
    });
    expect(v.kind).toBe('deny');
  });

  it('all-or-nothing: rejects if ANY path is out of write scope', () => {
    const v = decide(makePerimeter(), 'push_files', {
      files: [
        { path: 'infra/aws/a.tf', content: 'x' },
        { path: 'README.md', content: 'y' },
      ],
    });
    expect(v.kind).toBe('deny');
  });

  it('allows multi-file write if all paths are in scope', () => {
    const v = decide(makePerimeter(), 'push_files', {
      files: [
        { path: 'infra/aws/a.tf', content: 'x' },
        { path: 'infra/aws/b.tf', content: 'y' },
      ],
    });
    expect(v.kind).toBe('allow');
  });
});

describe('decide — no-path tools', () => {
  it('allows list_branches (no path extraction)', () => {
    const v = decide(makePerimeter(), 'list_branches', { owner: 'acme', repo: 'platform' });
    expect(v.kind).toBe('allow');
  });

  it('allows compare (no path extraction)', () => {
    const v = decide(makePerimeter(), 'compare', { base: 'main', head: 'feature' });
    expect(v.kind).toBe('allow');
  });

  it('allows get_tree (no path extraction)', () => {
    const v = decide(makePerimeter(), 'get_tree', {});
    expect(v.kind).toBe('allow');
  });

  it('allows list_commits (no path extraction)', () => {
    const v = decide(makePerimeter(), 'list_commits', {});
    expect(v.kind).toBe('allow');
  });
});

describe('decide — write does not imply read', () => {
  it('invisible for read on write-only perimeter', () => {
    const p = makePerimeter({ read: [], write: ['infra/aws/**'] });
    const v = decide(p, 'get_file', { path: 'infra/aws/a.tf' });
    expect(v.kind).toBe('invisible');
  });
});

describe('decide — exclusions', () => {
  it('respects exclusion pattern in read', () => {
    const p = makePerimeter({ read: ['infra/**', '!infra/legacy/**'] });
    expect(decide(p, 'get_file', { path: 'infra/aws/a.tf' }).kind).toBe('allow');
    expect(decide(p, 'get_file', { path: 'infra/legacy/old.tf' }).kind).toBe('invisible');
  });

  it('respects exclusion pattern in write', () => {
    const p = makePerimeter({ write: ['infra/aws/**', '!infra/aws/locked/**'] });
    expect(decide(p, 'push_files', { files: [{ path: 'infra/aws/a.tf', content: 'x' }] }).kind).toBe('allow');
    expect(decide(p, 'push_files', { files: [{ path: 'infra/aws/locked/main.tf', content: 'x' }] }).kind).toBe('deny');
  });
});

describe('isToolVisible', () => {
  it('returns true when tools is null', () => {
    expect(isToolVisible(makePerimeter(), 'get_file')).toBe(true);
  });

  it('returns true for tool in whitelist', () => {
    expect(isToolVisible(makePerimeter({ tools: ['get_file'] }), 'get_file')).toBe(true);
  });

  it('returns false for tool not in whitelist', () => {
    expect(isToolVisible(makePerimeter({ tools: ['get_file'] }), 'list_commits')).toBe(false);
  });

  it('returns false for nonexistent tool', () => {
    expect(isToolVisible(makePerimeter(), 'fake_tool')).toBe(false);
  });
});
