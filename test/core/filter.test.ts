import { describe, it, expect } from 'vitest';
import { filterTree, filterCommitFiles, filterCommits } from '../../src/core/filter.js';
import type { ResolvedPerimeter } from '../../src/config/schema.js';

function makePerimeter(read: string[] = ['infra/**']): ResolvedPerimeter {
  return {
    id: 'test', repo: 'acme/platform', owner: 'acme', repoName: 'platform',
    read, write: [], tools: null, defaultBranch: 'main', branches: ['main'],
  };
}

describe('filterTree', () => {
  const entries = [
    { path: 'infra/aws/a.tf', size: 100 },
    { path: 'infra/gcp/b.tf', size: 200 },
    { path: 'apps/landing/page.tsx', size: 300 },
    { path: 'README.md', size: 50 },
  ];

  it('returns only in-scope files', () => {
    const result = filterTree(makePerimeter(), entries);
    expect(result.files).toHaveLength(2);
    expect(result.files.map((f) => f.path)).toEqual(['infra/aws/a.tf', 'infra/gcp/b.tf']);
    expect(result.total_files).toBe(2);
  });

  it('returns nothing for non-matching perimeter', () => {
    const result = filterTree(makePerimeter(['docs/**']), entries);
    expect(result.files).toHaveLength(0);
  });

  it('returns everything for ** glob', () => {
    const result = filterTree(makePerimeter(['**']), entries);
    expect(result.files).toHaveLength(4);
  });

  it('respects exclusions', () => {
    const result = filterTree(makePerimeter(['infra/**', '!infra/gcp/**']), entries);
    expect(result.files).toHaveLength(1);
    expect(result.files[0].path).toBe('infra/aws/a.tf');
  });
});

describe('filterCommitFiles', () => {
  const files = [
    { filename: 'infra/aws/a.tf', status: 'modified', additions: 5 },
    { filename: 'apps/landing/page.tsx', status: 'modified', additions: 10 },
    { filename: 'README.md', status: 'modified', additions: 1 },
  ];

  it('returns only in-scope files with omitted count', () => {
    const result = filterCommitFiles(makePerimeter(), files);
    expect(result.files).toHaveLength(1);
    expect(result.files[0].filename).toBe('infra/aws/a.tf');
    expect(result.omitted_count).toBe(2);
  });

  it('reveals no omitted path names', () => {
    const result = filterCommitFiles(makePerimeter(), files);
    const resultStr = JSON.stringify(result);
    expect(resultStr).not.toContain('apps/landing');
    expect(resultStr).not.toContain('README.md');
  });

  it('omitted_count is 0 when all files are in scope', () => {
    const result = filterCommitFiles(makePerimeter(['**']), files);
    expect(result.omitted_count).toBe(0);
    expect(result.files).toHaveLength(3);
  });
});

describe('filterCommits', () => {
  const commits = [
    { sha: 'aaa', files: [{ filename: 'infra/aws/a.tf' }] },
    { sha: 'bbb', files: [{ filename: 'apps/landing/page.tsx' }] },
    { sha: 'ccc', files: [{ filename: 'infra/aws/b.tf' }, { filename: 'README.md' }] },
  ];

  it('removes purely out-of-scope commits', () => {
    const result = filterCommits(makePerimeter(), commits);
    expect(result.total).toBe(2);
    expect(result.commits.map((c) => c.sha)).toEqual(['aaa', 'ccc']);
  });

  it('keeps commits with at least one in-scope file', () => {
    const result = filterCommits(makePerimeter(), commits);
    expect(result.commits.find((c) => c.sha === 'ccc')).toBeDefined();
  });

  it('keeps all commits with ** glob', () => {
    const result = filterCommits(makePerimeter(['**']), commits);
    expect(result.total).toBe(3);
  });
});
