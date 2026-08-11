import { normalizePath } from './normalize.js';
import { parseGlobs, isReadable, isWritable } from './globs.js';
import type { ResolvedPerimeter } from '../config/schema.js';
import { TOOLS } from './tools-table.js';

export type Verdict = Allow | Deny | Invisible;

interface Allow {
  kind: 'allow';
}

interface Deny {
  kind: 'deny';
  reason: string;
}

interface Invisible {
  kind: 'invisible';
}

export function allow(): Allow {
  return { kind: 'allow' };
}

export function deny(reason: string): Deny {
  return { kind: 'deny', reason };
}

export function invisible(): Invisible {
  return { kind: 'invisible' };
}

/**
 * Extract file paths from tool arguments.
 * Returns null for tools that don't operate on paths.
 */
function extractPaths(tool: string, args: Record<string, unknown>): string[] | null {
  switch (tool) {
    case 'get_file':
      return args.path ? [args.path as string] : null;
    case 'get_files':
      return (args.paths as string[] | undefined) ?? null;
    case 'push_files': {
      const files = args.files as Array<{ path: string }> | undefined;
      return files ? files.map((f) => f.path) : null;
    }
    case 'get_tree':
    case 'list_branches':
    case 'list_commits':
    case 'get_commit':
    case 'compare':
      return null;
    default:
      return null;
  }
}

function getToolVerb(tool: string): 'read' | 'write' | null {
  const def = TOOLS.find((t) => t.name === tool);
  return def?.verb ?? null;
}

/**
 * Core decision function.
 * Pure: (perimeter, tool, args) -> Verdict
 */
export function decide(
  perimeter: ResolvedPerimeter,
  tool: string,
  args: Record<string, unknown>,
): Verdict {
  // 1. Tool visibility: if perimeter restricts tools, check membership
  if (perimeter.tools !== null && !perimeter.tools.includes(tool)) {
    return invisible();
  }

  // 2. Check tool exists in our catalog
  const verb = getToolVerb(tool);
  if (verb === null) {
    return invisible();
  }

  // 3. Extract and normalize paths
  const rawPaths = extractPaths(tool, args);
  if (rawPaths === null) {
    // Tools without paths (list_branches, compare, etc.) are allowed if tool is visible
    return allow();
  }

  const readGlobs = parseGlobs(perimeter.read);
  const writeGlobs = parseGlobs(perimeter.write);

  // 4. Normalize all paths
  const normalizedPaths: string[] = [];
  for (const raw of rawPaths) {
    const normalized = normalizePath(raw);
    if (normalized === null) {
      return deny(`Invalid path: ${raw}`);
    }
    normalizedPaths.push(normalized);
  }

  // 5. Check each path against the appropriate glob set
  if (verb === 'read') {
    for (const path of normalizedPaths) {
      if (!isReadable(readGlobs, path)) {
        return invisible();
      }
    }
    return allow();
  }

  if (verb === 'write') {
    // All-or-nothing: if any path is outside write scope, reject entirely
    for (const path of normalizedPaths) {
      if (!isWritable(writeGlobs, path)) {
        return deny(`Path outside write scope: ${path}`);
      }
    }
    return allow();
  }

  return invisible();
}

/**
 * Check if a tool is visible for a given perimeter (for tools/list filtering).
 */
export function isToolVisible(perimeter: ResolvedPerimeter, tool: string): boolean {
  if (perimeter.tools !== null && !perimeter.tools.includes(tool)) {
    return false;
  }
  return TOOLS.some((t) => t.name === tool);
}
