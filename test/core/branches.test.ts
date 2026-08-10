import { describe, it, expect } from 'vitest';
import { isBranchVisible, filterVisibleBranches } from '../../src/core/branches.js';
import type { ResolvedPerimeter } from '../../src/config/schema.js';

function makePerimeter(read: string[] = ['infra/**']): ResolvedPerimeter {
  return {
    id: 'test', repo: 'acme/platform', owner: 'acme', repoName: 'platform',
    read, write: [], tools: null, defaultBranch: 'main', branches: ['main'],
  };
}

describe('isBranchVisible', () => {
  it('default branch is always visible', () => {
    expect(isBranchVisible(makePerimeter(), 'main', 'main', [])).toBe(true);
  });

  it('default branch visible even with empty read globs', () => {
    expect(isBranchVisible(makePerimeter([]), 'main', 'main', [])).toBe(true);
  });

  it('branch with in-scope changes is visible', () => {
    expect(isBranchVisible(makePerimeter(), 'feat-infra', 'main', ['infra/aws/a.tf'])).toBe(true);
  });

  it('branch with only out-of-scope changes is invisible', () => {
    expect(isBranchVisible(makePerimeter(), 'feat-landing', 'main', ['apps/landing/page.tsx'])).toBe(false);
  });

  it('mixed branch is visible if at least one path intersects', () => {
    expect(isBranchVisible(
      makePerimeter(),
      'mixed',
      'main',
      ['infra/aws/a.tf', 'apps/landing/page.tsx'],
    )).toBe(true);
  });

  it('branch with no changed files is invisible', () => {
    expect(isBranchVisible(makePerimeter(), 'empty-branch', 'main', [])).toBe(false);
  });

  it('respects exclusions in read globs', () => {
    const p = makePerimeter(['infra/**', '!infra/legacy/**']);
    expect(isBranchVisible(p, 'legacy-fix', 'main', ['infra/legacy/old.tf'])).toBe(false);
    expect(isBranchVisible(p, 'aws-fix', 'main', ['infra/aws/a.tf'])).toBe(true);
  });
});

describe('filterVisibleBranches', () => {
  const branches = [
    { name: 'main', sha: '111' },
    { name: 'infra-only', sha: '222' },
    { name: 'landing-only', sha: '333' },
    { name: 'mixed-work', sha: '444' },
  ];

  const diffs = new Map([
    ['infra-only', ['infra/aws/a.tf']],
    ['landing-only', ['apps/landing/page.tsx']],
    ['mixed-work', ['infra/aws/b.tf', 'README.md']],
  ]);

  it('filters branches correctly', () => {
    const result = filterVisibleBranches(makePerimeter(), branches, 'main', diffs);
    const names = result.map((b) => b.name);
    expect(names).toContain('main');
    expect(names).toContain('infra-only');
    expect(names).toContain('mixed-work');
    expect(names).not.toContain('landing-only');
  });

  it('always includes default branch', () => {
    const result = filterVisibleBranches(makePerimeter([]), branches, 'main', diffs);
    expect(result.map((b) => b.name)).toEqual(['main']);
  });
});
