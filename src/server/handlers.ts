import type { Octokit } from '@octokit/rest';
import { z } from 'zod/v4';
import type { ResolvedPerimeter } from '../config/schema.js';
import { decide } from '../core/decide.js';
import { filterTree } from '../core/filter.js';
import { normalizePath } from '../core/normalize.js';
import { toolSchemas, createToolHandlers } from '../core/tool-handlers.js';
import { CommitNotFoundError, getPerimeterCommit, listPerimeterCommits } from './commit-history.js';

type ToolResult = { content: { type: 'text'; text: string }[] };

function text(value: string): ToolResult {
  return { content: [{ type: 'text' as const, text: value }] };
}

function json(value: unknown): ToolResult {
  return text(JSON.stringify(value, null, 2));
}

/**
 * Create tool handlers scoped to a perimeter and a connection-bound branch.
 * - decide() gates every call
 * - owner/repo/ref/branch are forced from the binding
 * - list_commits / get_commit reuse server commit-history helpers
 */
export function createScopedHandlers(
  octokit: Octokit,
  perimeter: ResolvedPerimeter,
  boundBranch: string,
) {
  const rawHandlers = createToolHandlers(octokit);

  function bindRepo<T extends Record<string, unknown>>(args: T): T & {
    owner: string;
    repo: string;
    ref: string;
    branch: string;
  } {
    return {
      ...args,
      owner: perimeter.owner,
      repo: perimeter.repoName,
      ref: boundBranch,
      branch: boundBranch,
    };
  }

  return {
    async get_tree(args: z.infer<typeof toolSchemas.get_tree>) {
      const callArgs = bindRepo(args as Record<string, unknown>);
      const verdict = decide(perimeter, 'get_tree', callArgs);
      if (verdict.kind === 'invisible') return text('Not found');
      if (verdict.kind === 'deny') return text(`Error: ${verdict.reason}`);

      const result = await rawHandlers.get_tree(callArgs);

      const parsed = JSON.parse(result.content[0].text);
      const filtered = filterTree(perimeter, parsed.files);

      return json({
        ...parsed,
        files: filtered.files,
        total_files: filtered.total_files,
      });
    },

    async get_file(args: z.infer<typeof toolSchemas.get_file>) {
      const normalizedPath = normalizePath(args.path);
      const callArgs = bindRepo({
        ...(args as Record<string, unknown>),
        path: normalizedPath ?? args.path,
      });

      const verdict = decide(perimeter, 'get_file', callArgs);
      if (verdict.kind === 'invisible') return text(`Not found: ${args.path}`);
      if (verdict.kind === 'deny') return text(`Error: ${verdict.reason}`);

      return rawHandlers.get_file(callArgs as z.infer<typeof toolSchemas.get_file>);
    },

    async get_files(args: z.infer<typeof toolSchemas.get_files>) {
      const callArgs = bindRepo(args as Record<string, unknown>);
      const verdict = decide(perimeter, 'get_files', callArgs);
      if (verdict.kind === 'invisible') return text('Not found');
      if (verdict.kind === 'deny') return text(`Error: ${verdict.reason}`);

      const result = await rawHandlers.get_files(callArgs as z.infer<typeof toolSchemas.get_files>);

      const parsed = JSON.parse(result.content[0].text);
      const filtered = filterTree(perimeter, parsed.files.map((f: any) => ({ path: f.path, size: f.size })));
      const filteredPaths = new Set(filtered.files.map((f) => f.path));

      return json({
        ...parsed,
        files: parsed.files.filter((f: any) => filteredPaths.has(f.path)),
        total_files: filtered.total_files,
        total_size: parsed.files
          .filter((f: any) => filteredPaths.has(f.path))
          .reduce((sum: number, f: any) => sum + f.size, 0),
      });
    },

    async push_files(args: z.infer<typeof toolSchemas.push_files>) {
      const callArgs = bindRepo(args as Record<string, unknown>);
      const verdict = decide(perimeter, 'push_files', callArgs);
      if (verdict.kind === 'invisible') return text('Not found');
      if (verdict.kind === 'deny') return text(`Error: ${verdict.reason}`);

      return rawHandlers.push_files({
        owner: perimeter.owner,
        repo: perimeter.repoName,
        branch: boundBranch,
        message: args.message,
        files: args.files,
      });
    },

    async list_commits(args: z.infer<typeof toolSchemas.list_commits>) {
      const callArgs = bindRepo(args as Record<string, unknown>);
      const verdict = decide(perimeter, 'list_commits', callArgs);
      if (verdict.kind === 'invisible') return text('Not found');
      if (verdict.kind === 'deny') return text(`Error: ${verdict.reason}`);

      const listed = await listPerimeterCommits(octokit, perimeter, boundBranch);
      return json({
        total: listed.total,
        commits: listed.commits,
        path_filter: listed.path_filter,
      });
    },

    async get_commit(args: z.infer<typeof toolSchemas.get_commit>) {
      const callArgs = {
        owner: perimeter.owner,
        repo: perimeter.repoName,
        sha: args.sha,
      };
      const verdict = decide(perimeter, 'get_commit', callArgs as Record<string, unknown>);
      if (verdict.kind === 'invisible') return text('Not found');
      if (verdict.kind === 'deny') return text(`Error: ${verdict.reason}`);

      try {
        const details = await getPerimeterCommit(octokit, perimeter, args.sha, boundBranch);
        return json(details);
      } catch (err) {
        if (err instanceof CommitNotFoundError) {
          return text(`Not found: ${args.sha}`);
        }
        throw err;
      }
    },
  };
}
