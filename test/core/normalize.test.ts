import { describe, it, expect } from 'vitest';
import { normalizePath } from '../../src/core/normalize.js';

describe('normalizePath', () => {
  // Basic paths
  it('passes through a simple path', () => {
    expect(normalizePath('infra/aws/a.tf')).toBe('infra/aws/a.tf');
  });

  it('strips leading slash', () => {
    expect(normalizePath('/infra/aws/a.tf')).toBe('infra/aws/a.tf');
  });

  it('strips trailing slash', () => {
    expect(normalizePath('infra/aws/')).toBe('infra/aws');
  });

  it('strips both leading and trailing slashes', () => {
    expect(normalizePath('/infra/aws/')).toBe('infra/aws');
  });

  // Dot resolution
  it('resolves single dots', () => {
    expect(normalizePath('infra/./aws/./a.tf')).toBe('infra/aws/a.tf');
  });

  it('resolves parent dots', () => {
    expect(normalizePath('infra/aws/../gcp/main.tf')).toBe('infra/gcp/main.tf');
  });

  it('resolves complex relative path', () => {
    expect(normalizePath('a/b/c/../../d')).toBe('a/d');
  });

  // Escape attempts
  it('rejects path escaping root with ..', () => {
    expect(normalizePath('../etc/passwd')).toBeNull();
  });

  it('rejects path that goes above root after resolution', () => {
    expect(normalizePath('infra/../../etc/passwd')).toBeNull();
  });

  it('rejects bare ..', () => {
    expect(normalizePath('..')).toBeNull();
  });

  it('rejects ../../..', () => {
    expect(normalizePath('../../..')).toBeNull();
  });

  // Backslashes
  it('converts backslashes to forward slashes', () => {
    expect(normalizePath('infra\\aws\\a.tf')).toBe('infra/aws/a.tf');
  });

  it('handles mixed slashes', () => {
    expect(normalizePath('infra/aws\\a.tf')).toBe('infra/aws/a.tf');
  });

  // Multiple slashes
  it('collapses multiple slashes', () => {
    expect(normalizePath('infra///aws//a.tf')).toBe('infra/aws/a.tf');
  });

  // Percent encoding
  it('decodes percent-encoded characters', () => {
    expect(normalizePath('infra/%61ws/a.tf')).toBe('infra/aws/a.tf');
  });

  it('decodes space as %20', () => {
    expect(normalizePath('my%20folder/file.txt')).toBe('my folder/file.txt');
  });

  it('rejects invalid percent encoding', () => {
    expect(normalizePath('infra/%ZZ/a.tf')).toBeNull();
  });

  it('handles double-encoded ..', () => {
    expect(normalizePath('%2e%2e/etc/passwd')).toBeNull();
  });

  // Edge cases
  it('rejects empty string', () => {
    expect(normalizePath('')).toBeNull();
  });

  it('rejects single dot', () => {
    expect(normalizePath('.')).toBeNull();
  });

  it('handles single segment', () => {
    expect(normalizePath('README.md')).toBe('README.md');
  });

  it('rejects bare slash', () => {
    expect(normalizePath('/')).toBeNull();
  });

  // Unicode
  it('preserves unicode characters', () => {
    expect(normalizePath('docs/日本語.md')).toBe('docs/日本語.md');
  });

  it('preserves accented characters', () => {
    expect(normalizePath('docs/résumé.md')).toBe('docs/résumé.md');
  });

  // Case sensitivity
  it('preserves case', () => {
    expect(normalizePath('Infra/AWS/Main.tf')).toBe('Infra/AWS/Main.tf');
  });
});
