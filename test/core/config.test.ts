import { describe, it, expect } from 'vitest';
import { configSchema, resolvePerimeter, perimeterSchema } from '../../src/config/schema.js';

describe('configSchema', () => {
  it('parses empty config', () => {
    const result = configSchema.parse({});
    expect(result.perimeters).toEqual({});
  });

  it('parses valid perimeters', () => {
    const result = configSchema.parse({
      perimeters: {
        'infra-builder': {
          repo: 'acme/platform',
          read: ['infra/**'],
          write: ['infra/aws/**'],
        },
      },
    });
    expect(result.perimeters['infra-builder'].repo).toBe('acme/platform');
  });

  it('defaults read and write to empty arrays', () => {
    const result = perimeterSchema.parse({ repo: 'acme/platform' });
    expect(result.read).toEqual([]);
    expect(result.write).toEqual([]);
  });

  it('rejects invalid repo format', () => {
    expect(() => perimeterSchema.parse({ repo: 'noslash' })).toThrow();
  });

  it('accepts valid perimeter ID', () => {
    expect(() => configSchema.parse({
      perimeters: { 'my-perimeter': { repo: 'a/b' } },
    })).not.toThrow();
  });

  it('accepts single-char ID', () => {
    expect(() => configSchema.parse({
      perimeters: { a: { repo: 'a/b' } },
    })).not.toThrow();
  });

  it('rejects ID with uppercase', () => {
    expect(() => configSchema.parse({
      perimeters: { 'MyPerimeter': { repo: 'a/b' } },
    })).toThrow();
  });

  it('rejects ID starting with hyphen', () => {
    expect(() => configSchema.parse({
      perimeters: { '-bad': { repo: 'a/b' } },
    })).toThrow();
  });

  it('accepts tools list', () => {
    const result = perimeterSchema.parse({
      repo: 'a/b',
      tools: ['get_file', 'list_branches'],
    });
    expect(result.tools).toEqual(['get_file', 'list_branches']);
  });
});

describe('resolvePerimeter', () => {
  it('splits repo into owner and repoName', () => {
    const resolved = resolvePerimeter('test', {
      repo: 'acme/platform',
      read: ['infra/**'],
      write: ['infra/aws/**'],
    });
    expect(resolved.owner).toBe('acme');
    expect(resolved.repoName).toBe('platform');
    expect(resolved.id).toBe('test');
  });

  it('sets tools to null when not specified', () => {
    const resolved = resolvePerimeter('test', {
      repo: 'a/b',
      read: [],
      write: [],
    });
    expect(resolved.tools).toBeNull();
  });
});
