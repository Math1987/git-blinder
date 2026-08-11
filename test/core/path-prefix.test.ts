import { describe, it, expect } from 'vitest';
import { pathPrefixesFromRead } from '../../src/core/path-prefix.js';

describe('pathPrefixesFromRead', () => {
  it('derives a directory prefix from ** globs', () => {
    expect(pathPrefixesFromRead(['infra/**'])).toEqual(['infra']);
  });

  it('keeps nested static segments', () => {
    expect(pathPrefixesFromRead(['infra/aws/*.tf'])).toEqual(['infra/aws']);
  });

  it('returns multiple prefixes for disjoint globs', () => {
    expect(pathPrefixesFromRead(['infra/**', 'docs/**'])).toEqual(['docs', 'infra']);
  });

  it('ignores globs with no static prefix', () => {
    expect(pathPrefixesFromRead(['**', '*.md'])).toEqual([]);
  });

  it('deduplicates identical prefixes', () => {
    expect(pathPrefixesFromRead(['infra/**', 'infra/*.tf'])).toEqual(['infra']);
  });
});
