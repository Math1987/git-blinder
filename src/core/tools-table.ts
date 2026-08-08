import type { ToolDef } from './types.js';

export const TOOLS: readonly ToolDef[] = [
  {
    name: 'get_file',
    verb: 'read',
    description: 'Get the contents of a file in a repository.',
  },
  {
    name: 'put_file',
    verb: 'write',
    description: 'Create or update a file in a repository.',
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
    name: 'compare',
    verb: 'read',
    description: 'Compare two branches and list changed files.',
  },
] as const;
