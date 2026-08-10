import { parseGlobs } from './globs.js';
import type { ResolvedPerimeter } from '../config/schema.js';

export interface FilteredTree {
  files: Array<{ path: string; size: number }>;
  total_files: number;
}

export interface FilteredCommitFiles {
  files: Array<{ filename: string; [key: string]: unknown }>;
  omitted_count: number;
}

/**
 * Filter a file tree to only include paths matching the perimeter's read globs.
 */
export function filterTree(
  perimeter: ResolvedPerimeter,
  entries: Array<{ path: string; size: number }>,
): FilteredTree {
  const readGlobs = parseGlobs(perimeter.read);
  const filtered = entries.filter((e) => readGlobs.match(e.path));
  return { files: filtered, total_files: filtered.length };
}

/**
 * Filter commit files to only show in-scope files.
 * Returns visible files + omitted_count (without revealing omitted paths).
 */
export function filterCommitFiles(
  perimeter: ResolvedPerimeter,
  files: Array<{ filename: string; [key: string]: unknown }>,
): FilteredCommitFiles {
  const readGlobs = parseGlobs(perimeter.read);
  const visible: typeof files = [];
  let omitted = 0;

  for (const f of files) {
    if (readGlobs.match(f.filename)) {
      visible.push(f);
    } else {
      omitted++;
    }
  }

  return { files: visible, omitted_count: omitted };
}

/**
 * Filter a list of commits: remove commits where ALL changed files are out of scope.
 * A commit is visible if at least one changed file is in read scope.
 */
export function filterCommits(
  perimeter: ResolvedPerimeter,
  commits: Array<{ files?: Array<{ filename: string }> ; [key: string]: unknown }>,
): { commits: typeof commits; total: number } {
  const readGlobs = parseGlobs(perimeter.read);
  const visible = commits.filter((c) => {
    if (!c.files || c.files.length === 0) return true;
    return c.files.some((f) => readGlobs.match(f.filename));
  });
  return { commits: visible, total: visible.length };
}

/**
 * Filter a branches list: keep default branch + branches whose diff intersects read scope.
 */
export function filterBranches(
  perimeter: ResolvedPerimeter,
  branches: Array<{ name: string; [key: string]: unknown }>,
  defaultBranch: string,
  branchDiffs: Map<string, string[]>,
): { branches: typeof branches; total: number } {
  const readGlobs = parseGlobs(perimeter.read);
  const visible = branches.filter((b) => {
    if (b.name === defaultBranch) return true;
    const diff = branchDiffs.get(b.name);
    if (!diff) return false;
    return diff.some((path) => readGlobs.match(path));
  });
  return { branches: visible, total: visible.length };
}
