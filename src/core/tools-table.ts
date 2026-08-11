import type { ToolDef } from './types.js';

export const TOOLS: readonly ToolDef[] = [
  {
    name: 'get_tree',
    verb: 'read',
    description: 'List the file tree of a repository (recursive). Returns paths, types, and sizes.',
  },
  {
    name: 'get_file',
    verb: 'read',
    description: 'Get the contents of a single file in a repository.',
  },
  {
    name: 'get_files',
    verb: 'read',
    description: 'Download file contents via tarball. Without paths: downloads the entire repo. With paths: only the listed files.',
  },
  {
    name: 'push_files',
    verb: 'write',
    description: 'Create an atomic commit with one or more file changes on a branch.',
  },
  {
    name: 'list_branches',
    verb: 'read',
    description: 'List branches of a repository.',
  },
  {
    name: 'list_commits',
    verb: 'read',
    description: 'List commits on a branch.',
  },
  {
    name: 'get_commit',
    verb: 'read',
    description: 'Get details and changed files for a single commit.',
  },
  {
    name: 'compare',
    verb: 'read',
    description: 'Compare two branches and list changed files.',
  },
] as const;

/** Tools that talk about refs/branches — hidden from perimeter MCP agents. */
export const PERIMETER_EXCLUDED_TOOLS = new Set(['list_branches', 'compare']);

export function isPerimeterAgentTool(name: string): boolean {
  return TOOLS.some((t) => t.name === name) && !PERIMETER_EXCLUDED_TOOLS.has(name);
}
