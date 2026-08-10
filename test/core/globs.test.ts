import { describe, it, expect } from 'vitest';
import { parseGlobs, isReadable, isWritable, intersects } from '../../src/core/globs.js';

describe('parseGlobs', () => {
  it('matches simple glob', () => {
    const g = parseGlobs(['infra/**']);
    expect(g.match('infra/aws/a.tf')).toBe(true);
    expect(g.match('apps/landing/page.tsx')).toBe(false);
  });

  it('matches multiple include patterns', () => {
    const g = parseGlobs(['infra/**', 'docs/**']);
    expect(g.match('infra/aws/a.tf')).toBe(true);
    expect(g.match('docs/readme.md')).toBe(true);
    expect(g.match('apps/landing/page.tsx')).toBe(false);
  });

  it('excludes with ! prefix', () => {
    const g = parseGlobs(['infra/**', '!infra/legacy/**']);
    expect(g.match('infra/aws/a.tf')).toBe(true);
    expect(g.match('infra/legacy/old.tf')).toBe(false);
  });

  it('exclude takes priority over include', () => {
    const g = parseGlobs(['**', '!secret/**']);
    expect(g.match('public/index.html')).toBe(true);
    expect(g.match('secret/key.pem')).toBe(false);
  });

  it('handles empty patterns', () => {
    const g = parseGlobs([]);
    expect(g.match('anything')).toBe(false);
  });

  it('matches root-level files', () => {
    const g = parseGlobs(['*.md']);
    expect(g.match('README.md')).toBe(true);
    expect(g.match('docs/readme.md')).toBe(false);
  });

  it('matches nested with **', () => {
    const g = parseGlobs(['**/*.tf']);
    expect(g.match('infra/aws/a.tf')).toBe(true);
    expect(g.match('a.tf')).toBe(true);
    expect(g.match('a.ts')).toBe(false);
  });

  it('single directory glob', () => {
    const g = parseGlobs(['src/*']);
    expect(g.match('src/index.ts')).toBe(true);
    expect(g.match('src/utils/helper.ts')).toBe(false);
  });
});

describe('isReadable', () => {
  it('returns true for matching path', () => {
    const g = parseGlobs(['infra/**']);
    expect(isReadable(g, 'infra/aws/a.tf')).toBe(true);
  });

  it('returns false for non-matching path', () => {
    const g = parseGlobs(['infra/**']);
    expect(isReadable(g, 'apps/landing/page.tsx')).toBe(false);
  });
});

describe('isWritable', () => {
  it('returns true for matching path', () => {
    const g = parseGlobs(['infra/aws/**']);
    expect(isWritable(g, 'infra/aws/a.tf')).toBe(true);
  });

  it('returns false for read-only path', () => {
    const g = parseGlobs(['infra/aws/**']);
    expect(isWritable(g, 'infra/docs/runbook.md')).toBe(false);
  });
});

describe('intersects', () => {
  it('returns true when at least one path matches', () => {
    const g = parseGlobs(['infra/**']);
    expect(intersects(g, ['infra/aws/a.tf', 'apps/landing/page.tsx'])).toBe(true);
  });

  it('returns false when no paths match', () => {
    const g = parseGlobs(['infra/**']);
    expect(intersects(g, ['apps/landing/page.tsx', 'README.md'])).toBe(false);
  });

  it('returns false for empty paths list', () => {
    const g = parseGlobs(['infra/**']);
    expect(intersects(g, [])).toBe(false);
  });
});
