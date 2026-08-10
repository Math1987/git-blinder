import picomatch from 'picomatch';

export interface GlobSet {
  includes: string[];
  excludes: string[];
  match: (path: string) => boolean;
}

/**
 * Parse glob patterns. Patterns starting with '!' are exclusions.
 * Exclusions take priority over inclusions.
 */
export function parseGlobs(patterns: string[]): GlobSet {
  const includes: string[] = [];
  const excludes: string[] = [];

  for (const p of patterns) {
    if (p.startsWith('!')) {
      excludes.push(p.slice(1));
    } else {
      includes.push(p);
    }
  }

  const includeMatcher = includes.length > 0 ? picomatch(includes) : () => false;
  const excludeMatcher = excludes.length > 0 ? picomatch(excludes) : () => false;

  return {
    includes,
    excludes,
    match(path: string): boolean {
      if (excludeMatcher(path)) return false;
      return includeMatcher(path);
    },
  };
}

export function isReadable(readGlobs: GlobSet, path: string): boolean {
  return readGlobs.match(path);
}

export function isWritable(writeGlobs: GlobSet, path: string): boolean {
  return writeGlobs.match(path);
}

/**
 * Check if any paths in a list intersect with the glob set.
 */
export function intersects(globs: GlobSet, paths: string[]): boolean {
  return paths.some((p) => globs.match(p));
}
