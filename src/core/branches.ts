import { parseGlobs } from './globs.js';
import type { ResolvedPerimeter } from '../config/schema.js';

/**
 * Approach C: Determine if a branch is visible for a perimeter.
 *
 * Rules:
 * - The default branch is ALWAYS visible
 * - Other branches are visible only if their diff from the merge-base
 *   touches at least one path in the perimeter's read globs
 */
export function isBranchVisible(
  perimeter: ResolvedPerimeter,
  branchName: string,
  defaultBranch: string,
  changedPaths: string[],
): boolean {
  if (branchName === defaultBranch) return true;

  const readGlobs = parseGlobs(perimeter.read);
  return changedPaths.some((path) => readGlobs.match(path));
}

/**
 * Filter a list of branches according to approach C.
 */
export function filterVisibleBranches(
  perimeter: ResolvedPerimeter,
  branches: Array<{ name: string; [key: string]: unknown }>,
  defaultBranch: string,
  branchDiffs: Map<string, string[]>,
): Array<{ name: string; [key: string]: unknown }> {
  return branches.filter((b) =>
    isBranchVisible(perimeter, b.name, defaultBranch, branchDiffs.get(b.name) ?? []),
  );
}
